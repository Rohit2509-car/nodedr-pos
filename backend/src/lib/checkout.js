const crypto = require('crypto');
const prisma = require('./prisma');
const { computeSale, netOfSale, allocateTender, round2 } = require('./pricing');
const { verifyTerminalPaid } = require('./terminal');
const { appendVerifactuRecordInTx } = require('./verifactu');
const { emitStockWebhooks } = require('./webhooks');
const { parsePermissions } = require('./auth');

function makeInvoiceNumber() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `INV-${y}${m}${d}-${rand}`;
}

async function loadSaleLines(tx, items) {
  if (!Array.isArray(items) || items.length === 0) {
    const err = new Error('Cart items cannot be empty');
    err.status = 400;
    throw err;
  }

  const lines = [];
  for (const raw of items) {
    const qty = Number(raw.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      const err = new Error('Item quantity must be positive');
      err.status = 400;
      throw err;
    }

    let product = null;
    if (raw.productId) {
      product = await tx.product.findUnique({ where: { id: raw.productId } });
    } else if (raw.sku) {
      product = await tx.product.findUnique({ where: { sku: raw.sku } });
    } else if (raw.barcode) {
      product = await tx.product.findUnique({ where: { barcode: raw.barcode } });
    }

    if (!product || !product.active) {
      const err = new Error(`Product not found: ${raw.productId || raw.sku || raw.barcode}`);
      err.status = 404;
      throw err;
    }

    if (product.stock < qty) {
      const err = new Error(`Insufficient stock for ${product.name} (available: ${product.stock}, requested: ${qty})`);
      err.status = 400;
      throw err;
    }

    lines.push({
      product,
      productId: product.id,
      name: product.name,
      barcode: product.barcode,
      sku: product.sku,
      unit: product.unit,
      quantity: qty,
      purchasePrice: product.purchasePrice,
      unitPrice: raw.unitPrice !== undefined ? Number(raw.unitPrice) : product.sellingPrice,
      taxRate: product.taxRate,
      discountType: raw.discountType || product.discountType || 'NONE',
      discountValue: raw.discountValue !== undefined ? Number(raw.discountValue) : product.discountValue || 0,
      hsnCode: product.hsnCode || '',
      serials: Array.isArray(raw.serials) ? raw.serials.map(String).filter(Boolean) : [],
    });
  }
  return lines;
}

async function planSerials(tx, lines, shop) {
  if (!shop?.serialTracking) return;
  for (const line of lines) {
    if (!line.product.trackSerial) continue;
    const expectedCount = Math.round(line.quantity);
    if (!Number.isInteger(line.quantity) || line.serials.length !== expectedCount) {
      const err = new Error(`Product "${line.name}" requires ${expectedCount} serial/IMEI number(s)`);
      err.status = 400;
      throw err;
    }
    const unique = new Set(line.serials);
    if (unique.size !== line.serials.length) {
      const err = new Error(`Duplicate serial number in cart for "${line.name}"`);
      err.status = 400;
      throw err;
    }
    const existing = await tx.serialUnit.findMany({
      where: { serial: { in: line.serials }, status: 'SOLD' },
    });
    if (existing.length > 0) {
      const err = new Error(`Serial number already sold: ${existing.map((s) => s.serial).join(', ')}`);
      err.status = 400;
      throw err;
    }
  }
}

async function collectReturns(tx, returnItemsInput) {
  if (!Array.isArray(returnItemsInput) || returnItemsInput.length === 0) {
    return { returnTotal: 0, plannedReturnsByInvoice: new Map() };
  }

  let returnTotal = 0;
  const plannedReturnsByInvoice = new Map();

  for (const ret of returnItemsInput) {
    const qty = Number(ret.quantity);
    if (!Number.isFinite(qty) || qty <= 0) continue;

    const invItem = await tx.invoiceItem.findUnique({
      where: { id: ret.invoiceItemId },
      include: { invoice: true, returnItems: true, product: true },
    });
    if (!invItem) {
      const err = new Error(`Original invoice item not found: ${ret.invoiceItemId}`);
      err.status = 404;
      throw err;
    }

    const alreadyReturned = invItem.returnItems.reduce((sum, r) => sum + r.quantity, 0);
    const remaining = round2(invItem.quantity - alreadyReturned);
    if (qty > remaining) {
      const err = new Error(`Cannot return ${qty} of ${invItem.name}; only ${remaining} remaining`);
      err.status = 400;
      throw err;
    }

    const perUnitTotal = invItem.quantity > 0 ? invItem.lineTotal / invItem.quantity : 0;
    const perUnitTax = invItem.quantity > 0 ? invItem.taxAmount / invItem.quantity : 0;
    const lineRefund = round2(perUnitTotal * qty);
    const taxRefund = round2(perUnitTax * qty);
    returnTotal = round2(returnTotal + lineRefund);

    const serials = Array.isArray(ret.serials) ? ret.serials.map(String).filter(Boolean) : [];
    if (invItem.product?.trackSerial && serials.length > 0) {
      const soldUnits = await tx.serialUnit.findMany({
        where: { serial: { in: serials }, invoiceId: invItem.invoiceId, status: 'SOLD' },
      });
      if (soldUnits.length !== serials.length) {
        const err = new Error(`Invalid or un-sold serial(s) for return of ${invItem.name}`);
        err.status = 400;
        throw err;
      }
    }

    if (!plannedReturnsByInvoice.has(invItem.invoiceId)) {
      plannedReturnsByInvoice.set(invItem.invoiceId, {
        invoiceId: invItem.invoiceId,
        totalRefund: 0,
        items: [],
      });
    }
    const group = plannedReturnsByInvoice.get(invItem.invoiceId);
    group.totalRefund = round2(group.totalRefund + lineRefund);
    group.items.push({
      invoiceItemId: invItem.id,
      productId: invItem.productId,
      quantity: qty,
      unitPrice: invItem.unitPrice,
      taxAmount: taxRefund,
      lineTotal: lineRefund,
      restock: ret.restock !== false,
      serials,
    });
  }

  return { returnTotal, plannedReturnsByInvoice };
}

/**
 * Authoritative checkout pipeline shared by POS, External API, and MCP.
 */
async function performCheckout(body, ctx = {}) {
  const apiKeyId = ctx.apiKeyId || null;
  const externalRef = body.externalRef ? String(body.externalRef) : null;

  // 1. Check idempotency
  if (apiKeyId && externalRef) {
    const existing = await prisma.invoice.findFirst({
      where: { apiKeyId, externalRef },
      include: { items: true, customer: true, verifactuRecord: true },
    });
    if (existing) return { invoice: existing, idempotent: true };
  }

  // 2. Verify terminal payment outside DB transaction lock
  if (body.terminalPaymentId) {
    verifyTerminalPaid(body.terminalPaymentId);
  }

  const touchedProducts = [];

  const invoice = await prisma.$transaction(async (tx) => {
    const shop = (await tx.shopSettings.findUnique({ where: { id: 1 } })) || {
      id: 1,
      taxMode: 'GST',
      taxInclusive: true,
      loyaltyEnabled: true,
      loyaltyEarnPerAmount: 100,
      loyaltyPointsPerUnit: 1,
      loyaltyRedeemValue: 1,
      currency: 'INR',
      serialTracking: false,
    };

    // 3. Load & validate stock
    const lines = await loadSaleLines(tx, body.items);

    // 4. Validate serials
    await planSerials(tx, lines, shop);

    // 5. Resolve or create customer
    let customer = null;
    if (body.customerId) {
      customer = await tx.customer.findUnique({ where: { id: body.customerId } });
    } else if (body.customerPhone) {
      const phone = String(body.customerPhone).trim();
      if (phone) {
        customer = await tx.customer.findUnique({ where: { phone } });
        if (!customer) {
          customer = await tx.customer.create({
            data: {
              name: String(body.customerName || 'Walk-in Customer').trim() || 'Walk-in Customer',
              phone,
              email: String(body.customerEmail || ''),
            },
          });
        }
      }
    }

    // Cap loyalty points to available balance
    const requestedLoyalty = Math.max(0, Number(body.loyaltyPointsUsed) || 0);
    const usableLoyalty = customer
      ? Math.min(requestedLoyalty, Math.max(0, customer.loyaltyPoints))
      : 0;

    // 6. Compute sale prices, tax, discounts
    const discountType = body.discountType || 'NONE';
    const discountValue = Number(body.discountValue) || 0;
    const sale = computeSale({
      lines,
      shop,
      discountType,
      discountValue,
      loyaltyPointsUsed: usableLoyalty,
    });

    // 7. Enforce user discount permission & maxDiscountPercent
    if (ctx.user && ctx.user.role !== 'admin') {
      const perms = parsePermissions(ctx.user.permissions);
      const hasDiscount = sale.discountAmount > 0 || sale.lineDiscountTotal > 0;
      if (hasDiscount) {
        if (!perms.discounts) {
          const err = new Error('User does not have permission to apply discounts');
          err.status = 403;
          throw err;
        }
        const cap = Number(ctx.user.maxDiscountPercent ?? 0);
        if (sale.effectiveDiscountPercent > cap) {
          const err = new Error(`Discount ${sale.effectiveDiscountPercent}% exceeds user cap (${cap}%)`);
          err.status = 403;
          throw err;
        }
      }
    }

    // 8. Validate returns netted on this bill
    const { returnTotal, plannedReturnsByInvoice } = await collectReturns(tx, body.returnItems);

    // 9. Net returns + credit + dueCleared + tender
    const dueCleared = customer ? Math.min(Math.max(0, Number(body.duePaid) || 0), customer.totalDue) : 0;
    const netting = netOfSale({
      saleTotal: sale.total,
      returnTotal,
      creditAvailable: customer?.creditBalance || 0,
      useCredit: Boolean(body.useCredit),
      dueCleared,
    });

    const paidInput = body.paidAmount !== undefined ? Number(body.paidAmount) : Math.max(0, netting.netPayable);
    const tender = allocateTender({
      netPayable: netting.netPayable,
      paidAmount: paidInput,
      hasCustomer: Boolean(customer),
    });

    // Determine active shift for user
    let shiftId = body.shiftId || null;
    if (!shiftId && ctx.user?.id) {
      const openShift = await tx.shift.findFirst({
        where: { userId: ctx.user.id, status: 'OPEN' },
        orderBy: { openedAt: 'desc' },
      });
      if (openShift) shiftId = openShift.id;
    }

    // Calculate loyalty earned
    let loyaltyEarned = 0;
    if (customer && shop.loyaltyEnabled && shop.loyaltyEarnPerAmount > 0 && sale.total > 0) {
      loyaltyEarned = round2(
        Math.floor(sale.total / shop.loyaltyEarnPerAmount) * (shop.loyaltyPointsPerUnit || 1)
      );
    }

    const invoiceNumber = makeInvoiceNumber();
    const createdInvoice = await tx.invoice.create({
      data: {
        invoiceNumber,
        customerId: customer?.id || null,
        userId: ctx.user?.id || null,
        shiftId,
        subtotal: sale.subtotal,
        discountType,
        discountValue,
        discountAmount: round2(sale.discountAmount + sale.lineDiscountTotal),
        taxAmount: sale.taxAmount,
        total: sale.total,
        returnNetAmount: returnTotal,
        loyaltyUsed: sale.loyaltyUsed,
        loyaltyDiscount: sale.loyaltyDiscount,
        loyaltyEarned,
        creditUsed: netting.creditUsed,
        dueCleared,
        netPayable: netting.netPayable,
        paidAmount: tender.paidAmount,
        dueAmount: tender.dueAmount,
        changeAmount: tender.changeAmount,
        paymentMethod: body.paymentMethod || 'CASH',
        terminalPaymentId: body.terminalPaymentId || null,
        status: tender.status,
        currency: shop.currency || 'INR',
        fxRate: 1,
        externalRef,
        apiKeyId,
        notes: String(body.notes || ''),
      },
    });

    // Create InvoiceItems, decrement stock, record SerialUnits & SerialEvents
    for (const line of sale.lines) {
      const invItem = await tx.invoiceItem.create({
        data: {
          invoiceId: createdInvoice.id,
          productId: line.productId,
          name: line.name,
          barcode: line.barcode,
          sku: line.sku,
          unit: line.unit,
          quantity: line.quantity,
          purchasePrice: line.purchasePrice,
          unitPrice: line.unitPrice,
          discountType: line.discountType,
          discountValue: line.discountValue,
          discountAmount: line.discountAmount,
          taxRate: line.taxRate,
          taxAmount: line.taxAmount,
          lineTotal: line.lineTotal,
          hsnCode: line.hsnCode,
          serials: JSON.stringify(line.serials || []),
        },
      });

      const updatedProduct = await tx.product.update({
        where: { id: line.productId },
        data: { stock: { decrement: line.quantity } },
      });
      touchedProducts.push(updatedProduct);

      if (shop.serialTracking && line.product.trackSerial && line.serials.length > 0) {
        const warrantyMonths = line.product.warrantyMonths || 0;
        const expires = warrantyMonths > 0
          ? new Date(Date.now() + warrantyMonths * 30 * 24 * 60 * 60 * 1000)
          : null;

        for (const s of line.serials) {
          const unit = await tx.serialUnit.upsert({
            where: { serial: s },
            create: {
              serial: s,
              productId: line.productId,
              invoiceId: createdInvoice.id,
              invoiceItemId: invItem.id,
              customerId: customer?.id || null,
              status: 'SOLD',
              warrantyMonths,
              warrantyExpiresAt: expires,
            },
            update: {
              invoiceId: createdInvoice.id,
              invoiceItemId: invItem.id,
              customerId: customer?.id || null,
              status: 'SOLD',
              soldAt: new Date(),
              warrantyMonths,
              warrantyExpiresAt: expires,
            },
          });

          await tx.serialEvent.create({
            data: {
              serialUnitId: unit.id,
              type: 'SOLD',
              notes: `Sold on ${invoiceNumber}`,
              createdBy: ctx.user?.name || 'System',
            },
          });
        }
      }
    }

    // Record netted Returns & restock
    for (const [, group] of plannedReturnsByInvoice) {
      const retRecord = await tx.return.create({
        data: {
          invoiceId: group.invoiceId,
          userId: ctx.user?.id || null,
          totalRefund: group.totalRefund,
          refundMethod: 'NETTED',
          nettedInvoiceId: createdInvoice.id,
          reason: 'Netted against new purchase',
        },
      });
      for (const rItem of group.items) {
        await tx.returnItem.create({
          data: {
            returnId: retRecord.id,
            invoiceItemId: rItem.invoiceItemId,
            productId: rItem.productId,
            quantity: rItem.quantity,
            unitPrice: rItem.unitPrice,
            taxAmount: rItem.taxAmount,
            lineTotal: rItem.lineTotal,
            restock: rItem.restock,
            serials: JSON.stringify(rItem.serials),
          },
        });
        if (rItem.restock) {
          const restocked = await tx.product.update({
            where: { id: rItem.productId },
            data: { stock: { increment: rItem.quantity } },
          });
          touchedProducts.push(restocked);
        }
        for (const s of rItem.serials) {
          const unit = await tx.serialUnit.findUnique({ where: { serial: s } });
          if (unit) {
            await tx.serialUnit.update({
              where: { id: unit.id },
              data: { status: 'RETURNED' },
            });
            await tx.serialEvent.create({
              data: {
                serialUnitId: unit.id,
                type: 'RETURNED',
                notes: `Returned & netted on ${invoiceNumber}`,
                createdBy: ctx.user?.name || 'System',
              },
            });
          }
        }
      }
    }

    // Update customer balances
    if (customer) {
      const nextPoints = round2(Math.max(0, customer.loyaltyPoints - sale.loyaltyUsed + loyaltyEarned));
      const nextDue = round2(Math.max(0, customer.totalDue - dueCleared + tender.dueAmount));
      const nextCredit = round2(Math.max(0, customer.creditBalance - netting.creditUsed));
      await tx.customer.update({
        where: { id: customer.id },
        data: {
          loyaltyPoints: nextPoints,
          totalSpent: { increment: sale.total },
          totalDue: nextDue,
          creditBalance: nextCredit,
        },
      });

      if (dueCleared > 0) {
        await tx.customerDuePayment.create({
          data: {
            customerId: customer.id,
            amount: dueCleared,
            method: body.paymentMethod || 'CASH',
            invoiceId: createdInvoice.id,
            note: `Cleared at checkout (${invoiceNumber})`,
            recordedBy: ctx.user?.name || 'System',
          },
        });
      }
    }

    // Append VERI*FACTU record if enabled
    await appendVerifactuRecordInTx(tx, { invoice: createdInvoice, shop });

    return tx.invoice.findUnique({
      where: { id: createdInvoice.id },
      include: { items: true, customer: true, verifactuRecord: true },
    });
  });

  // Fire-and-forget stock webhooks for SKU-linked items
  emitStockWebhooks(touchedProducts);

  return { invoice, idempotent: false };
}

module.exports = {
  performCheckout,
  makeInvoiceNumber,
};

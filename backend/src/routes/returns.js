const express = require('express');
const prisma = require('../lib/prisma');
const { requireAuth, requireStaff, verifyPassword } = require('../lib/auth');
const { round2 } = require('../lib/pricing');
const { emitStockWebhooks } = require('../lib/webhooks');

const router = express.Router();

router.get('/by-invoice/:invoiceId', requireAuth, async (req, res, next) => {
  try {
    const returns = await prisma.return.findMany({
      where: { invoiceId: req.params.invoiceId },
      include: { items: true, user: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ returns });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireStaff, async (req, res, next) => {
  try {
    const { invoiceId, items, refundMethod = 'CASH', reason = '', password } = req.body || {};
    if (!password) {
      return res.status(400).json({ error: 'Password confirmation is required for returns' });
    }
    const pwOk = await verifyPassword(password, req.user.passwordHash);
    if (!pwOk) {
      return res.status(403).json({ error: 'Invalid confirmation password' });
    }
    if (!invoiceId || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'invoiceId and return items are required' });
    }

    const touchedProducts = [];
    const created = await prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findUnique({
        where: { id: invoiceId },
        include: { items: { include: { returnItems: true } }, customer: true },
      });
      if (!invoice) {
        const err = new Error('Invoice not found');
        err.status = 404;
        throw err;
      }

      let totalRefund = 0;
      const linePlans = [];

      for (const reqItem of items) {
        const qty = Number(reqItem.quantity);
        if (!Number.isFinite(qty) || qty <= 0) continue;

        const invItem = invoice.items.find((i) => i.id === reqItem.invoiceItemId);
        if (!invItem) {
          const err = new Error(`Invoice item ${reqItem.invoiceItemId} not on invoice`);
          err.status = 400;
          throw err;
        }
        const alreadyReturned = invItem.returnItems.reduce((s, r) => s + r.quantity, 0);
        const remaining = round2(invItem.quantity - alreadyReturned);
        if (qty > remaining) {
          const err = new Error(`Cannot return ${qty} of ${invItem.name}; only ${remaining} left`);
          err.status = 400;
          throw err;
        }

        const unitTotal = invItem.quantity > 0 ? invItem.lineTotal / invItem.quantity : 0;
        const unitTax = invItem.quantity > 0 ? invItem.taxAmount / invItem.quantity : 0;
        const lineTotal = round2(unitTotal * qty);
        const taxAmount = round2(unitTax * qty);
        totalRefund = round2(totalRefund + lineTotal);

        linePlans.push({
          invoiceItemId: invItem.id,
          productId: invItem.productId,
          quantity: qty,
          unitPrice: invItem.unitPrice,
          taxAmount,
          lineTotal,
          restock: reqItem.restock !== false,
          serials: Array.isArray(reqItem.serials) ? reqItem.serials : [],
        });
      }

      if (linePlans.length === 0) {
        const err = new Error('No valid items to return');
        err.status = 400;
        throw err;
      }

      const creditIssued = refundMethod === 'CREDIT' && invoice.customerId ? totalRefund : 0;
      const ret = await tx.return.create({
        data: {
          invoiceId: invoice.id,
          userId: req.user.id,
          totalRefund,
          refundMethod: creditIssued > 0 ? 'CREDIT' : 'CASH',
          creditIssued,
          reason: String(reason || ''),
        },
      });

      for (const lp of linePlans) {
        await tx.returnItem.create({
          data: {
            returnId: ret.id,
            invoiceItemId: lp.invoiceItemId,
            productId: lp.productId,
            quantity: lp.quantity,
            unitPrice: lp.unitPrice,
            taxAmount: lp.taxAmount,
            lineTotal: lp.lineTotal,
            restock: lp.restock,
            serials: JSON.stringify(lp.serials),
          },
        });
        if (lp.restock) {
          const prod = await tx.product.update({
            where: { id: lp.productId },
            data: { stock: { increment: lp.quantity } },
          });
          touchedProducts.push(prod);
        }
        for (const s of lp.serials) {
          const unit = await tx.serialUnit.findUnique({ where: { serial: String(s) } });
          if (unit) {
            await tx.serialUnit.update({ where: { id: unit.id }, data: { status: 'RETURNED' } });
            await tx.serialEvent.create({
              data: {
                serialUnitId: unit.id,
                type: 'RETURNED',
                notes: reason || `Returned from ${invoice.invoiceNumber}`,
                createdBy: req.user.name,
              },
            });
          }
        }
      }

      if (creditIssued > 0 && invoice.customerId) {
        await tx.customer.update({
          where: { id: invoice.customerId },
          data: { creditBalance: { increment: creditIssued } },
        });
      }

      return tx.return.findUnique({
        where: { id: ret.id },
        include: { items: true },
      });
    });

    emitStockWebhooks(touchedProducts);
    res.status(201).json({ returnRecord: created });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

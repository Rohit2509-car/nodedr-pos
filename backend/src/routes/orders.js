const express = require('express');
const crypto = require('crypto');
const prisma = require('../lib/prisma');
const { requireAuth, requirePerm } = require('../lib/auth');
const { performCheckout } = require('../lib/checkout');
const { computeSale, round2 } = require('../lib/pricing');

const router = express.Router();

const ORDER_STATUSES = ['NEW', 'PACKING', 'READY', 'COLLECTED', 'CANCELLED'];

router.post('/', requireAuth, requirePerm('orders'), async (req, res, next) => {
  try {
    const b = req.body || {};
    const itemsInput = Array.isArray(b.items) ? b.items : [];
    if (itemsInput.length === 0) {
      return res.status(400).json({ error: 'At least one order item is required' });
    }

    const customerPhone = String(b.customerPhone || '').trim();
    const customerName = String(b.customerName || 'Pickup Customer').trim() || 'Pickup Customer';
    const customerEmail = String(b.customerEmail || '').trim();

    let customer = null;
    if (b.customerId) {
      customer = await prisma.customer.findUnique({ where: { id: b.customerId } });
    } else if (customerPhone) {
      customer = await prisma.customer.findUnique({ where: { phone: customerPhone } });
      if (!customer) {
        customer = await prisma.customer.create({
          data: { name: customerName, phone: customerPhone, email: customerEmail },
        });
      }
    }

    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    const saleLines = [];

    for (const it of itemsInput) {
      const prod = it.productId
        ? await prisma.product.findUnique({ where: { id: it.productId } })
        : null;
      const qty = Math.max(0.01, Number(it.quantity) || 1);
      const unitPrice = Number(it.unitPrice ?? prod?.sellingPrice ?? 0);
      saleLines.push({
        productId: prod?.id || null,
        name: String(it.name || prod?.name || 'Item'),
        sku: prod?.sku || null,
        barcode: prod?.barcode || '',
        quantity: qty,
        unitPrice,
        taxRate: prod?.taxRate || 0,
        discountType: 'NONE',
        discountValue: 0,
      });
    }

    const computed = computeSale({ lines: saleLines, shop });
    const orderItems = computed.lines.map((l) => ({
      productId: l.productId,
      name: l.name,
      sku: l.sku,
      barcode: l.barcode,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      taxRate: l.taxRate,
      lineTotal: round2(l.lineTotal),
    }));

    const requestedStatus = String(b.status || 'NEW').toUpperCase();
    const initialStatus = ['NEW', 'PACKING', 'READY'].includes(requestedStatus)
      ? requestedStatus
      : 'NEW';

    const orderNumber = `ORD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const pickupCode = crypto.randomBytes(3).toString('hex').toUpperCase();

    const order = await prisma.order.create({
      data: {
        orderNumber,
        pickupCode,
        source: String(b.source || 'ONLINE').toUpperCase(),
        status: initialStatus,
        customerId: customer?.id || null,
        customerName: customer?.name || customerName,
        customerPhone: customer?.phone || customerPhone,
        customerEmail: customerEmail || customer?.email || '',
        subtotal: computed.subtotal,
        taxAmount: computed.taxAmount,
        total: computed.total,
        paid: Boolean(b.paid),
        notes: String(b.notes || ''),
        items: { create: orderItems },
      },
      include: { items: { include: { product: true } }, customer: true, invoice: true },
    });

    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

router.get('/', requireAuth, requirePerm('orders'), async (req, res, next) => {
  try {
    const status = String(req.query.status || '').trim();
    const where = status ? { status } : {};
    const orders = await prisma.order.findMany({
      where,
      include: { items: { include: { product: true } }, customer: true, invoice: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

router.get('/by-code/:code', requireAuth, requirePerm('orders'), async (req, res, next) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    const order = await prisma.order.findFirst({
      where: { OR: [{ pickupCode: code }, { orderNumber: code }] },
      include: { items: { include: { product: true } }, customer: true, invoice: true },
    });
    if (!order) return res.status(404).json({ error: 'Order not found for code' });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/status', requireAuth, requirePerm('orders'), async (req, res, next) => {
  try {
    const status = String(req.body?.status || '').toUpperCase();
    if (!ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid order status' });
    }
    const order = await prisma.order.update({
      where: { id: req.params.id },
      data: { status },
      include: { items: { include: { product: true } }, customer: true, invoice: true },
    });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/collect', requireAuth, requirePerm('orders'), async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: { items: { include: { product: true } } },
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.status === 'COLLECTED' || order.status === 'CANCELLED') {
      return res.status(400).json({ error: `Order is already ${order.status}` });
    }

    const serialsByProductId = req.body?.serialsByProductId || {};
    let invoice = null;
    if (!order.invoiceId) {
      const checkoutItems = order.items
        .filter((it) => it.productId)
        .map((it) => ({
          productId: it.productId,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          serials: Array.isArray(serialsByProductId[it.productId])
            ? serialsByProductId[it.productId]
            : undefined,
        }));
      if (checkoutItems.length > 0) {
        const resCheckout = await performCheckout(
          {
            items: checkoutItems,
            customerId: order.customerId || undefined,
            customerPhone: order.customerPhone || undefined,
            customerName: order.customerName,
            paymentMethod: req.body?.paymentMethod || 'CASH',
            paidAmount: order.total,
            notes: `Order ${order.orderNumber} (${order.pickupCode})`,
          },
          { user: req.user }
        );
        invoice = resCheckout.invoice;
      }
    }

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        status: 'COLLECTED',
        paid: true,
        invoiceId: invoice?.id || order.invoiceId,
        customerId: invoice?.customerId || order.customerId,
      },
      include: { items: { include: { product: true } }, customer: true, invoice: true },
    });
    res.json({ order: updated, invoice });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

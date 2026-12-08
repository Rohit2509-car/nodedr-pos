const express = require('express');
const crypto = require('crypto');
const prisma = require('../lib/prisma');
const { requireApiKey } = require('../lib/auth');
const { performCheckout } = require('../lib/checkout');
const { buildInvoicePdfBuffer } = require('../lib/pdf');
const { emitStockWebhooks } = require('../lib/webhooks');

const router = express.Router();

router.get('/products', requireApiKey('products:read'), async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const products = await prisma.product.findMany({
      where: {
        active: true,
        ...(q
          ? {
              OR: [
                { name: { contains: q } },
                { sku: { contains: q } },
                { barcode: { contains: q } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
      take: 200,
    });
    res.json({ products });
  } catch (err) {
    next(err);
  }
});

router.get('/products/:sku', requireApiKey('products:read'), async (req, res, next) => {
  try {
    const product = await prisma.product.findFirst({
      where: {
        active: true,
        OR: [{ sku: req.params.sku }, { barcode: req.params.sku }],
      },
    });
    if (!product) return res.status(404).json({ error: 'Product not found' });
    res.json({ product });
  } catch (err) {
    next(err);
  }
});

router.patch('/products/:sku/stock', requireApiKey('stock:write'), async (req, res, next) => {
  try {
    const product = await prisma.product.findFirst({
      where: { OR: [{ sku: req.params.sku }, { barcode: req.params.sku }] },
    });
    if (!product) return res.status(404).json({ error: 'Product not found' });

    let nextStock = product.stock;
    if (req.body?.stock !== undefined) {
      nextStock = Math.max(0, Number(req.body.stock));
    } else if (req.body?.delta !== undefined) {
      nextStock = Math.max(0, product.stock + Number(req.body.delta));
    } else {
      return res.status(400).json({ error: 'stock or delta required' });
    }

    const updated = await prisma.product.update({
      where: { id: product.id },
      data: { stock: nextStock },
    });
    emitStockWebhooks([updated]);
    res.json({ product: updated });
  } catch (err) {
    next(err);
  }
});

router.post('/bills', requireApiKey('bills:write'), async (req, res, next) => {
  try {
    const { invoice, idempotent } = await performCheckout(req.body, {
      apiKeyId: req.apiKey.id,
    });
    res.status(idempotent ? 200 : 201).json({ invoice, idempotent });
  } catch (err) {
    next(err);
  }
});

router.get('/bills/:ref', requireApiKey('bills:read'), async (req, res, next) => {
  try {
    const ref = req.params.ref;
    const invoice = await prisma.invoice.findFirst({
      where: {
        OR: [{ id: ref }, { invoiceNumber: ref }, { externalRef: ref }],
      },
      include: { items: true, customer: true },
    });
    if (!invoice) return res.status(404).json({ error: 'Bill not found' });
    res.json({ invoice });
  } catch (err) {
    next(err);
  }
});

router.get('/bills/:ref/pdf', requireApiKey('bills:read'), async (req, res, next) => {
  try {
    const ref = req.params.ref;
    const invoice = await prisma.invoice.findFirst({
      where: {
        OR: [{ id: ref }, { invoiceNumber: ref }, { externalRef: ref }],
      },
      include: { items: true, customer: true },
    });
    if (!invoice) return res.status(404).json({ error: 'Bill not found' });
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    const buf = await buildInvoicePdfBuffer(invoice, shop);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${invoice.invoiceNumber}.pdf"`);
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

router.get('/warranty/:serial', requireApiKey('warranty:read'), async (req, res, next) => {
  try {
    const unit = await prisma.serialUnit.findUnique({
      where: { serial: req.params.serial },
      include: { product: true, customer: true, events: true },
    });
    if (!unit) return res.status(404).json({ error: 'Serial not found' });
    const inWarranty = unit.warrantyExpiresAt ? new Date(unit.warrantyExpiresAt) >= new Date() : false;
    res.json({ unit, inWarranty });
  } catch (err) {
    next(err);
  }
});

router.post('/orders', requireApiKey('orders:write'), async (req, res, next) => {
  try {
    const b = req.body || {};
    if (b.externalRef) {
      const existing = await prisma.order.findFirst({
        where: { apiKeyId: req.apiKey.id, externalRef: String(b.externalRef) },
        include: { items: true },
      });
      if (existing) return res.status(200).json({ order: existing, idempotent: true });
    }

    const itemsInput = Array.isArray(b.items) ? b.items : [];
    if (itemsInput.length === 0) return res.status(400).json({ error: 'Order items required' });

    const orderItems = [];
    let subtotal = 0;
    for (const it of itemsInput) {
      const prod = await prisma.product.findFirst({
        where: {
          active: true,
          OR: [
            it.productId ? { id: it.productId } : undefined,
            it.sku ? { sku: it.sku } : undefined,
            it.barcode ? { barcode: it.barcode } : undefined,
          ].filter(Boolean),
        },
      });
      const qty = Number(it.quantity) || 1;
      const price = Number(it.unitPrice ?? prod?.sellingPrice ?? 0);
      const lineTotal = qty * price;
      subtotal += lineTotal;
      orderItems.push({
        productId: prod?.id || null,
        name: String(it.name || prod?.name || 'Item'),
        sku: it.sku || prod?.sku || null,
        barcode: it.barcode || prod?.barcode || '',
        quantity: qty,
        unitPrice: price,
        taxRate: prod?.taxRate || 0,
        lineTotal,
      });
    }

    const orderNumber = `ORD-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const pickupCode = crypto.randomBytes(3).toString('hex').toUpperCase();
    const order = await prisma.order.create({
      data: {
        orderNumber,
        pickupCode,
        source: 'API',
        externalRef: b.externalRef ? String(b.externalRef) : null,
        apiKeyId: req.apiKey.id,
        status: 'NEW',
        customerName: String(b.customerName || 'API Customer'),
        customerPhone: String(b.customerPhone || ''),
        customerEmail: String(b.customerEmail || ''),
        subtotal,
        total: subtotal,
        paid: Boolean(b.paid),
        notes: String(b.notes || ''),
        items: { create: orderItems },
      },
      include: { items: true },
    });
    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

router.get('/orders', requireApiKey('orders:write'), async (req, res, next) => {
  try {
    const orders = await prisma.order.findMany({
      where: { apiKeyId: req.apiKey.id },
      include: { items: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

router.get('/orders/:ref', requireApiKey('orders:write'), async (req, res, next) => {
  try {
    const ref = req.params.ref;
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: ref }, { orderNumber: ref }, { pickupCode: ref }, { externalRef: ref }] },
      include: { items: true },
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

router.post('/orders/:ref/cancel', requireApiKey('orders:write'), async (req, res, next) => {
  try {
    const ref = req.params.ref;
    const order = await prisma.order.findFirst({
      where: { OR: [{ id: ref }, { orderNumber: ref }, { externalRef: ref }] },
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { status: 'CANCELLED' },
      include: { items: true },
    });
    res.json({ order: updated });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

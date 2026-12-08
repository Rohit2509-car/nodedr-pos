const express = require('express');
const crypto = require('crypto');
const prisma = require('../lib/prisma');
const { requireAuth, requirePerm } = require('../lib/auth');
const { round2 } = require('../lib/pricing');
const { buildPurchaseOrderPdfBuffer } = require('../lib/pdf');
const { emitStockWebhooks } = require('../lib/webhooks');

const router = express.Router();

// Suppliers
router.get('/suppliers', requireAuth, requirePerm('purchasing'), async (req, res, next) => {
  try {
    const suppliers = await prisma.supplier.findMany({ orderBy: { name: 'asc' } });
    res.json({ suppliers });
  } catch (err) {
    next(err);
  }
});

router.post('/suppliers', requireAuth, requirePerm('purchasing'), async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.name) return res.status(400).json({ error: 'Supplier name required' });
    const supplier = await prisma.supplier.create({
      data: {
        name: String(b.name).trim(),
        contactName: String(b.contactName || ''),
        phone: String(b.phone || ''),
        email: String(b.email || ''),
        gstin: String(b.gstin || ''),
        address: String(b.address || ''),
        paymentTerms: String(b.paymentTerms || ''),
        notes: String(b.notes || ''),
      },
    });
    res.status(201).json({ supplier });
  } catch (err) {
    next(err);
  }
});

router.put('/suppliers/:id', requireAuth, requirePerm('purchasing'), async (req, res, next) => {
  try {
    const b = req.body || {};
    const data = {};
    for (const f of ['name', 'contactName', 'phone', 'email', 'gstin', 'address', 'paymentTerms', 'notes']) {
      if (b[f] !== undefined) data[f] = String(b[f]);
    }
    const supplier = await prisma.supplier.update({ where: { id: req.params.id }, data });
    res.json({ supplier });
  } catch (err) {
    next(err);
  }
});

router.delete('/suppliers/:id', requireAuth, requirePerm('purchasing'), async (req, res, next) => {
  try {
    await prisma.supplier.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

// Reorder suggestions
router.get('/reorder', requireAuth, requirePerm('purchasing'), async (req, res, next) => {
  try {
    const products = await prisma.product.findMany({ where: { active: true }, orderBy: { stock: 'asc' } });
    const suggestions = products
      .filter((p) => p.stock <= p.reorderPoint)
      .map((p) => ({
        ...p,
        suggestedQty: Math.max(10, Math.ceil(p.reorderPoint * 3 - p.stock)),
      }));
    res.json({ suggestions });
  } catch (err) {
    next(err);
  }
});

// Purchase Orders
router.get('/orders', requireAuth, requirePerm('purchasing'), async (req, res, next) => {
  try {
    const orders = await prisma.purchaseOrder.findMany({
      include: { supplier: true, items: { include: { product: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ orders });
  } catch (err) {
    next(err);
  }
});

router.post('/orders', requireAuth, requirePerm('purchasing'), async (req, res, next) => {
  try {
    const { supplierId, items, notes = '', expectedAt } = req.body || {};
    if (!supplierId || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'supplierId and items are required' });
    }

    let subtotal = 0;
    let taxAmount = 0;
    const itemRows = items.map((it) => {
      const qty = Number(it.quantity) || 1;
      const unitCost = Number(it.unitCost) || 0;
      const taxRate = Number(it.taxRate) || 0;
      const net = round2(qty * unitCost);
      const tax = round2((net * taxRate) / 100);
      subtotal = round2(subtotal + net);
      taxAmount = round2(taxAmount + tax);
      return {
        productId: it.productId,
        quantity: qty,
        unitCost,
        taxRate,
        lineTotal: round2(net + tax),
      };
    });

    const poNumber = `PO-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    const order = await prisma.purchaseOrder.create({
      data: {
        poNumber,
        supplierId,
        userId: req.user.id,
        status: 'DRAFT',
        subtotal,
        taxAmount,
        total: round2(subtotal + taxAmount),
        expectedAt: expectedAt ? new Date(expectedAt) : null,
        notes: String(notes),
        items: { create: itemRows },
      },
      include: { supplier: true, items: { include: { product: true } } },
    });
    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

router.get('/orders/:id', requireAuth, requirePerm('purchasing'), async (req, res, next) => {
  try {
    const order = await prisma.purchaseOrder.findUnique({
      where: { id: req.params.id },
      include: { supplier: true, items: { include: { product: true } } },
    });
    if (!order) return res.status(404).json({ error: 'Purchase order not found' });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

router.get('/orders/:id/pdf', requireAuth, requirePerm('purchasing'), async (req, res, next) => {
  try {
    const order = await prisma.purchaseOrder.findUnique({
      where: { id: req.params.id },
      include: { supplier: true, items: { include: { product: true } } },
    });
    if (!order) return res.status(404).json({ error: 'Purchase order not found' });
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    const buf = await buildPurchaseOrderPdfBuffer(order, shop);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${order.poNumber}.pdf"`);
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

router.patch('/orders/:id/status', requireAuth, requirePerm('purchasing'), async (req, res, next) => {
  try {
    const status = String(req.body?.status || '').toUpperCase();
    if (!['DRAFT', 'SENT', 'RECEIVED', 'CANCELLED'].includes(status)) {
      return res.status(400).json({ error: 'Invalid PO status' });
    }
    const order = await prisma.purchaseOrder.update({
      where: { id: req.params.id },
      data: { status },
      include: { supplier: true, items: { include: { product: true } } },
    });
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

router.post('/orders/:id/receive', requireAuth, requirePerm('purchasing'), async (req, res, next) => {
  try {
    const touchedProducts = [];
    const order = await prisma.$transaction(async (tx) => {
      const existing = await tx.purchaseOrder.findUnique({
        where: { id: req.params.id },
        include: { items: true },
      });
      if (!existing) {
        const err = new Error('Purchase order not found');
        err.status = 404;
        throw err;
      }
      if (existing.status === 'RECEIVED') {
        const err = new Error('Purchase order already received');
        err.status = 400;
        throw err;
      }

      for (const item of existing.items) {
        await tx.purchaseOrderItem.update({
          where: { id: item.id },
          data: { receivedQty: item.quantity },
        });
        const prod = await tx.product.update({
          where: { id: item.productId },
          data: {
            stock: { increment: item.quantity },
            purchasePrice: item.unitCost > 0 ? item.unitCost : undefined,
          },
        });
        touchedProducts.push(prod);
      }

      return tx.purchaseOrder.update({
        where: { id: existing.id },
        data: { status: 'RECEIVED', receivedAt: new Date() },
        include: { supplier: true, items: { include: { product: true } } },
      });
    });

    emitStockWebhooks(touchedProducts);
    res.json({ order });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

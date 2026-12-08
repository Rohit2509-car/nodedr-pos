const express = require('express');
const prisma = require('../lib/prisma');
const { requireAuth, requireStaff } = require('../lib/auth');
const { round2 } = require('../lib/pricing');

const router = express.Router();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const where = q
      ? {
          OR: [
            { name: { contains: q } },
            { phone: { contains: q } },
            { email: { contains: q } },
            { cardUid: { contains: q } },
          ],
        }
      : {};
    const customers = await prisma.customer.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
    });
    res.json({ customers });
  } catch (err) {
    next(err);
  }
});

router.get('/top-loyalty', requireAuth, async (req, res, next) => {
  try {
    const customers = await prisma.customer.findMany({
      where: { loyaltyPoints: { gt: 0 } },
      orderBy: { loyaltyPoints: 'desc' },
      take: 10,
    });
    res.json({ customers });
  } catch (err) {
    next(err);
  }
});

router.get('/due-summary', requireAuth, async (req, res, next) => {
  try {
    const agg = await prisma.customer.aggregate({
      _sum: { totalDue: true, creditBalance: true },
      _count: { id: true },
    });
    const dueCount = await prisma.customer.count({ where: { totalDue: { gt: 0 } } });
    res.json({
      totalDue: round2(agg._sum.totalDue || 0),
      totalCredit: round2(agg._sum.creditBalance || 0),
      dueCustomerCount: dueCount,
      totalCustomers: agg._count.id,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/top-due', requireAuth, async (req, res, next) => {
  try {
    const customers = await prisma.customer.findMany({
      where: { totalDue: { gt: 0 } },
      orderBy: { totalDue: 'desc' },
      take: 10,
    });
    res.json({ customers });
  } catch (err) {
    next(err);
  }
});

router.get('/phone/:phone', requireAuth, async (req, res, next) => {
  try {
    const customer = await prisma.customer.findUnique({
      where: { phone: req.params.phone },
      include: {
        invoices: { orderBy: { createdAt: 'desc' }, take: 10 },
      },
    });
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    res.json({ customer });
  } catch (err) {
    next(err);
  }
});

router.get('/by-card/:uid', requireAuth, async (req, res, next) => {
  try {
    const customer = await prisma.customer.findUnique({
      where: { cardUid: req.params.uid },
    });
    if (!customer) return res.status(404).json({ error: 'No customer bound to this card UID' });
    res.json({ customer });
  } catch (err) {
    next(err);
  }
});

router.put('/:id/card', requireAuth, requireStaff, async (req, res, next) => {
  try {
    const cardUid = req.body?.cardUid ? String(req.body.cardUid).trim() : null;
    const customer = await prisma.customer.update({
      where: { id: req.params.id },
      data: { cardUid },
    });
    res.json({ customer });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Card UID already assigned to another customer' });
    }
    next(err);
  }
});

router.get('/:id/portal-link', requireAuth, async (req, res, next) => {
  try {
    const customer = await prisma.customer.findUnique({ where: { id: req.params.id } });
    if (!customer) return res.status(404).json({ error: 'Customer not found' });
    res.json({
      token: customer.portalToken,
      path: `/me/${customer.portalToken}`,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireStaff, async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.name || !b.phone) {
      return res.status(400).json({ error: 'name and phone are required' });
    }
    const customer = await prisma.customer.create({
      data: {
        name: String(b.name).trim(),
        phone: String(b.phone).trim(),
        email: String(b.email || '').trim(),
        address: String(b.address || '').trim(),
        gstin: String(b.gstin || '').trim(),
        cardUid: b.cardUid ? String(b.cardUid).trim() : null,
        notes: String(b.notes || ''),
      },
    });
    res.status(201).json({ customer });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Phone number or card UID already exists' });
    }
    next(err);
  }
});

router.post('/:id/settle-due', requireAuth, requireStaff, async (req, res, next) => {
  try {
    const amount = round2(Number(req.body?.amount) || 0);
    if (amount <= 0) return res.status(400).json({ error: 'Positive settlement amount required' });

    const result = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.findUnique({ where: { id: req.params.id } });
      if (!customer) {
        const err = new Error('Customer not found');
        err.status = 404;
        throw err;
      }
      const applied = round2(Math.min(amount, customer.totalDue));
      if (applied <= 0) {
        const err = new Error('Customer has no outstanding due');
        err.status = 400;
        throw err;
      }

      const updated = await tx.customer.update({
        where: { id: customer.id },
        data: { totalDue: round2(customer.totalDue - applied) },
      });
      const payment = await tx.customerDuePayment.create({
        data: {
          customerId: customer.id,
          amount: applied,
          method: req.body?.method || 'CASH',
          note: String(req.body?.note || 'Due settlement'),
          recordedBy: req.user?.name || 'Staff',
        },
      });
      return { customer: updated, payment };
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:id/due-payments', requireAuth, async (req, res, next) => {
  try {
    const payments = await prisma.customerDuePayment.findMany({
      where: { customerId: req.params.id },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ payments });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAuth, requireStaff, async (req, res, next) => {
  try {
    const b = req.body || {};
    const data = {};
    for (const f of ['name', 'phone', 'email', 'address', 'gstin', 'notes']) {
      if (b[f] !== undefined) data[f] = String(b[f]).trim();
    }
    if (b.cardUid !== undefined) data.cardUid = b.cardUid ? String(b.cardUid).trim() : null;
    const customer = await prisma.customer.update({
      where: { id: req.params.id },
      data,
    });
    res.json({ customer });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

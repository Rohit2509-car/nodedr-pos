const express = require('express');
const prisma = require('../lib/prisma');
const { requireAuth, requireStaff } = require('../lib/auth');
const { round2 } = require('../lib/pricing');

const router = express.Router();

router.get('/current', requireAuth, async (req, res, next) => {
  try {
    const shift = await prisma.shift.findFirst({
      where: { userId: req.user.id, status: 'OPEN' },
      include: { movements: { orderBy: { createdAt: 'desc' } }, invoices: true },
      orderBy: { openedAt: 'desc' },
    });
    res.json({ shift });
  } catch (err) {
    next(err);
  }
});

router.post('/open', requireAuth, requireStaff, async (req, res, next) => {
  try {
    const existing = await prisma.shift.findFirst({
      where: { userId: req.user.id, status: 'OPEN' },
    });
    if (existing) return res.status(409).json({ error: 'You already have an open shift', shift: existing });

    const openingFloat = round2(Math.max(0, Number(req.body?.openingFloat) || 0));
    const shift = await prisma.shift.create({
      data: {
        userId: req.user.id,
        openingFloat,
        status: 'OPEN',
        notes: String(req.body?.notes || ''),
      },
      include: { movements: true },
    });
    res.status(201).json({ shift });
  } catch (err) {
    next(err);
  }
});

router.post('/movement', requireAuth, requireStaff, async (req, res, next) => {
  try {
    const shift = await prisma.shift.findFirst({
      where: { userId: req.user.id, status: 'OPEN' },
      orderBy: { openedAt: 'desc' },
    });
    if (!shift) return res.status(400).json({ error: 'No open shift found' });

    const type = req.body?.type === 'OUT' ? 'OUT' : 'IN';
    const amount = round2(Number(req.body?.amount) || 0);
    if (amount <= 0) return res.status(400).json({ error: 'Positive movement amount required' });

    const movement = await prisma.shiftMovement.create({
      data: {
        shiftId: shift.id,
        userId: req.user.id,
        type,
        amount,
        reason: String(req.body?.reason || ''),
      },
    });
    res.status(201).json({ movement });
  } catch (err) {
    next(err);
  }
});

router.post('/close', requireAuth, requireStaff, async (req, res, next) => {
  try {
    const shift = await prisma.shift.findFirst({
      where: { userId: req.user.id, status: 'OPEN' },
      include: { movements: true, invoices: true },
      orderBy: { openedAt: 'desc' },
    });
    if (!shift) return res.status(400).json({ error: 'No open shift to close' });

    const cashSales = shift.invoices
      .filter((i) => i.paymentMethod === 'CASH')
      .reduce((s, i) => s + Math.max(0, i.paidAmount - i.changeAmount), 0);
    const cashMovements = shift.movements.reduce(
      (s, m) => s + (m.type === 'IN' ? m.amount : -m.amount),
      0
    );
    const expectedCash = round2(shift.openingFloat + cashSales + cashMovements);
    const closingFloat = round2(Number(req.body?.closingFloat ?? expectedCash));
    const variance = round2(closingFloat - expectedCash);

    const updated = await prisma.shift.update({
      where: { id: shift.id },
      data: {
        closingFloat,
        expectedCash,
        variance,
        status: 'CLOSED',
        closedAt: new Date(),
        notes: req.body?.notes !== undefined ? String(req.body.notes) : shift.notes,
      },
      include: { movements: true },
    });
    res.json({ shift: updated });
  } catch (err) {
    next(err);
  }
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const shifts = await prisma.shift.findMany({
      include: { user: { select: { id: true, name: true } }, movements: true },
      orderBy: { openedAt: 'desc' },
      take: 50,
    });
    res.json({ shifts });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

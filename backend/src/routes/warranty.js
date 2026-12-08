const express = require('express');
const prisma = require('../lib/prisma');
const { requireAuth, requireStaff } = require('../lib/auth');

const router = express.Router();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const where = q
      ? {
          OR: [
            { serial: { contains: q } },
            { product: { name: { contains: q } } },
            { customer: { phone: { contains: q } } },
          ],
        }
      : {};
    const units = await prisma.serialUnit.findMany({
      where,
      include: {
        product: true,
        customer: true,
        invoice: { select: { id: true, invoiceNumber: true, createdAt: true } },
        events: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
    });
    res.json({ units });
  } catch (err) {
    next(err);
  }
});

router.get('/:serial', requireAuth, async (req, res, next) => {
  try {
    const unit = await prisma.serialUnit.findUnique({
      where: { serial: req.params.serial },
      include: {
        product: true,
        customer: true,
        invoice: true,
        events: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!unit) return res.status(404).json({ error: 'Serial number not found' });
    const inWarranty = unit.warrantyExpiresAt ? new Date(unit.warrantyExpiresAt) >= new Date() : false;
    res.json({ unit, inWarranty });
  } catch (err) {
    next(err);
  }
});

router.post('/:serial/claim', requireAuth, requireStaff, async (req, res, next) => {
  try {
    const unit = await prisma.serialUnit.findUnique({ where: { serial: req.params.serial } });
    if (!unit) return res.status(404).json({ error: 'Serial number not found' });

    const type = req.body?.type === 'NOTE' ? 'NOTE' : 'CLAIM';
    const notes = String(req.body?.notes || '').trim();
    if (!notes) return res.status(400).json({ error: 'Claim/note description required' });

    const event = await prisma.serialEvent.create({
      data: {
        serialUnitId: unit.id,
        type,
        notes,
        createdBy: req.user.name,
      },
    });
    res.status(201).json({ event });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

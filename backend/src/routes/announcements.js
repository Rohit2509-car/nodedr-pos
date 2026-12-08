const express = require('express');
const prisma = require('../lib/prisma');
const { requireAuth, requireAdmin } = require('../lib/auth');

const router = express.Router();

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const announcements = await prisma.announcement.findMany({
      orderBy: { createdAt: 'desc' },
    });
    res.json({ announcements });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { title, body, active = true, startsAt, endsAt } = req.body || {};
    if (!title || !body) return res.status(400).json({ error: 'title and body required' });
    const announcement = await prisma.announcement.create({
      data: {
        title: String(title).trim(),
        body: String(body).trim(),
        active: Boolean(active),
        startsAt: startsAt ? new Date(startsAt) : null,
        endsAt: endsAt ? new Date(endsAt) : null,
      },
    });
    res.status(201).json({ announcement });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const b = req.body || {};
    const data = {};
    if (b.title !== undefined) data.title = String(b.title);
    if (b.body !== undefined) data.body = String(b.body);
    if (b.active !== undefined) data.active = Boolean(b.active);
    const announcement = await prisma.announcement.update({
      where: { id: req.params.id },
      data,
    });
    res.json({ announcement });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    await prisma.announcement.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

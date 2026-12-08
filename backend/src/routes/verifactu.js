const express = require('express');
const prisma = require('../lib/prisma');
const { requireAuth, requireAdmin } = require('../lib/auth');
const { processVerifactuQueue } = require('../lib/verifactu');

const router = express.Router();

router.get('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const records = await prisma.verifactuRecord.findMany({
      orderBy: { sequence: 'desc' },
      take: 100,
    });
    res.json({ records });
  } catch (err) {
    next(err);
  }
});

router.post('/flush', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    await processVerifactuQueue();
    const records = await prisma.verifactuRecord.findMany({
      orderBy: { sequence: 'desc' },
      take: 50,
    });
    res.json({ records });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

const express = require('express');
const prisma = require('../lib/prisma');
const { requireAuth, requireStaff } = require('../lib/auth');

const router = express.Router();

let displayState = {
  items: [],
  subtotal: 0,
  discount: 0,
  tax: 0,
  total: 0,
  currencySymbol: '₹',
  shopName: 'NodeDR POS',
  customerName: '',
  upiQrDataUrl: '',
  status: 'IDLE', // IDLE | ACTIVE | PAID
  updatedAt: new Date().toISOString(),
};

router.get('/state', (req, res) => {
  res.json({ state: displayState });
});

router.post('/state', requireAuth, requireStaff, async (req, res) => {
  const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } }).catch(() => null);
  displayState = {
    ...displayState,
    ...(req.body || {}),
    shopName: req.body?.shopName || shop?.shopName || displayState.shopName,
    currencySymbol: req.body?.currencySymbol || shop?.currencySymbol || displayState.currencySymbol,
    updatedAt: new Date().toISOString(),
  };
  res.json({ state: displayState });
});

router.get('/link', requireAuth, (req, res) => {
  res.json({ path: '/display' });
});

module.exports = router;

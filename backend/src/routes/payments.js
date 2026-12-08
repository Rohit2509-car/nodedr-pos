const express = require('express');
const QRCode = require('qrcode');
const prisma = require('../lib/prisma');
const { requireAuth, requireAdmin, requireStaff } = require('../lib/auth');
const {
  createTerminalCharge,
  getTerminalCharge,
  cancelTerminalCharge,
} = require('../lib/terminal');

const router = express.Router();

router.get('/upi', requireAuth, async (req, res, next) => {
  try {
    const amount = Number(req.query.amount) || 0;
    const note = String(req.query.note || 'POS Payment');
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    const upiId = shop?.upiId || 'shop@upi';
    const upiName = shop?.upiName || shop?.shopName || 'NodeDR POS';
    const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(
      upiName
    )}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;

    const qrDataUrl = await QRCode.toDataURL(upiUri, { margin: 1, width: 240 });
    res.json({ upiId, upiName, upiUri, qrDataUrl });
  } catch (err) {
    next(err);
  }
});

router.get('/fx', requireAuth, async (req, res, next) => {
  try {
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    let fxRates = {};
    try { fxRates = JSON.parse(shop?.fxRates || '{}'); } catch {}
    res.json({
      baseCurrency: shop?.currency || 'INR',
      displayCurrency: shop?.displayCurrency || '',
      fxRates,
      fxUpdatedAt: shop?.fxUpdatedAt || null,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/fx', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { displayCurrency, fxRates } = req.body || {};
    const data = { fxUpdatedAt: new Date() };
    if (displayCurrency !== undefined) data.displayCurrency = String(displayCurrency);
    if (fxRates !== undefined) data.fxRates = JSON.stringify(fxRates);
    const shop = await prisma.shopSettings.update({ where: { id: 1 }, data });
    res.json({
      displayCurrency: shop.displayCurrency,
      fxRates: JSON.parse(shop.fxRates || '{}'),
      fxUpdatedAt: shop.fxUpdatedAt,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/fx/refresh', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    const base = shop?.currency || 'INR';
    let rates = { INR: 1, USD: 0.012, EUR: 0.011, GBP: 0.0095, AED: 0.044 };
    try {
      const resp = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`, {
        signal: AbortSignal.timeout(5000),
      });
      if (resp.ok) {
        const json = await resp.json();
        if (json?.rates) rates = json.rates;
      }
    } catch {
      // keep fallback rates when offline
    }
    const updated = await prisma.shopSettings.update({
      where: { id: 1 },
      data: { fxRates: JSON.stringify(rates), fxUpdatedAt: new Date() },
    });
    res.json({ fxRates: rates, fxUpdatedAt: updated.fxUpdatedAt });
  } catch (err) {
    next(err);
  }
});

router.get('/terminal-config', requireAuth, async (req, res, next) => {
  try {
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    let config = {};
    try { config = JSON.parse(shop?.terminalConfig || '{}'); } catch {}
    res.json({
      provider: shop?.terminalProvider || 'none',
      config,
    });
  } catch (err) {
    next(err);
  }
});

router.put('/terminal-config', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { provider = 'none', config = {} } = req.body || {};
    const shop = await prisma.shopSettings.update({
      where: { id: 1 },
      data: {
        terminalProvider: String(provider),
        terminalConfig: JSON.stringify(config),
      },
    });
    res.json({ provider: shop.terminalProvider, config });
  } catch (err) {
    next(err);
  }
});

router.post('/terminal/charge', requireAuth, requireStaff, async (req, res, next) => {
  try {
    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Positive charge amount required' });
    }
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    let config = {};
    try { config = JSON.parse(shop?.terminalConfig || '{}'); } catch {}
    const session = createTerminalCharge({
      amount,
      currency: shop?.currency || 'INR',
      provider: shop?.terminalProvider || 'none',
      config,
    });
    res.status(201).json({ charge: session });
  } catch (err) {
    next(err);
  }
});

router.get('/terminal/status/:id', requireAuth, (req, res) => {
  const charge = getTerminalCharge(req.params.id);
  if (!charge) return res.status(404).json({ error: 'Terminal charge not found' });
  res.json({ charge });
});

router.post('/terminal/cancel/:id', requireAuth, requireStaff, (req, res) => {
  const charge = cancelTerminalCharge(req.params.id);
  if (!charge) return res.status(404).json({ error: 'Terminal charge not found' });
  res.json({ charge });
});

router.get('/share/:invoiceId', requireAuth, async (req, res, next) => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id: req.params.invoiceId },
      include: { customer: true },
    });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    const sym = shop?.currencySymbol || '₹';
    const receiptPath = `/api/public/receipt/${invoice.publicToken}`;
    const text = `Receipt ${invoice.invoiceNumber} from ${shop?.shopName || 'NodeDR POS'}: Total ${sym}${invoice.total.toFixed(2)}.`;
    res.json({
      invoiceNumber: invoice.invoiceNumber,
      publicToken: invoice.publicToken,
      receiptPath,
      whatsappText: text,
      phone: invoice.customer?.phone || '',
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

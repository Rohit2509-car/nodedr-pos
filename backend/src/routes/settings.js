const express = require('express');
const fs = require('fs');
const path = require('path');
const prisma = require('../lib/prisma');
const { requireAuth, requireAdmin } = require('../lib/auth');
const { encryptSecret } = require('../lib/secretBox');

const router = express.Router();

const CURRENCIES = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee' },
  { code: 'USD', symbol: '$', name: 'US Dollar' },
  { code: 'EUR', symbol: '€', name: 'Euro' },
  { code: 'GBP', symbol: '£', name: 'British Pound' },
  { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham' },
  { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen' },
];

const SIGNATURE_DIR = path.resolve(__dirname, '../../data/signatures');
const SIGNATURE_FILE = path.join(SIGNATURE_DIR, 'shop-signature.png');

function sanitizeSettings(shop) {
  if (!shop) return null;
  const { smtpPassEncrypted, hubTokenEncrypted, ...rest } = shop;
  let fxRates = {};
  let terminalConfig = {};
  try { fxRates = JSON.parse(shop.fxRates || '{}'); } catch {}
  try { terminalConfig = JSON.parse(shop.terminalConfig || '{}'); } catch {}
  return {
    ...rest,
    fxRates,
    terminalConfig,
    hasSmtpPass: Boolean(smtpPassEncrypted),
    hasHubToken: Boolean(hubTokenEncrypted),
  };
}

router.get('/currencies', (req, res) => {
  res.json({ currencies: CURRENCIES });
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const shop = await prisma.shopSettings.upsert({
      where: { id: 1 },
      create: { id: 1 },
      update: {},
    });
    res.json({ settings: sanitizeSettings(shop) });
  } catch (err) {
    next(err);
  }
});

async function saveSettings(req, res, next) {
  try {
    const body = req.body || {};
    const currencyMatch = CURRENCIES.find((c) => c.code === body.currency);

    const data = {};
    const scalarFields = [
      'shopName', 'tagline', 'phone', 'email', 'address', 'city', 'state', 'pincode',
      'country', 'gstin', 'taxId', 'taxMode', 'taxInclusive', 'currency', 'currencySymbol',
      'displayCurrency', 'loyaltyEnabled', 'loyaltyEarnPerAmount', 'loyaltyPointsPerUnit',
      'loyaltyRedeemValue', 'serialTracking', 'lowStockDefault', 'paymentSound', 'upiId',
      'upiName', 'receiptHeader', 'receiptFooter', 'receiptWidthMm', 'usbPrinterVendorId',
      'usbPrinterProductId', 'terminalProvider', 'smtpHost', 'smtpPort', 'smtpSecure',
      'smtpUser', 'smtpFrom', 'reportEmailTo', 'reportSchedule', 'syncRole', 'branchCode',
      'branchName', 'hubUrl', 'verifactuEnabled', 'verifactuEnv', 'verifactuNif',
      'verifactuSoftwareName', 'verifactuSoftwareId', 'verifactuVersion', 'verifactuEndpoint',
      'onboarded',
    ];

    for (const key of scalarFields) {
      if (body[key] !== undefined) data[key] = body[key];
    }

    if (body.currency && !body.currencySymbol && currencyMatch) {
      data.currencySymbol = currencyMatch.symbol;
    }
    if (body.fxRates !== undefined) {
      data.fxRates = typeof body.fxRates === 'string' ? body.fxRates : JSON.stringify(body.fxRates);
    }
    if (body.terminalConfig !== undefined) {
      data.terminalConfig =
        typeof body.terminalConfig === 'string'
          ? body.terminalConfig
          : JSON.stringify(body.terminalConfig);
    }
    if (body.smtpPass) {
      data.smtpPassEncrypted = encryptSecret(body.smtpPass);
    }
    if (body.hubToken) {
      data.hubTokenEncrypted = encryptSecret(body.hubToken);
    }
    if (req.method === 'POST' && body.onboarded === undefined) {
      data.onboarded = true;
    }

    const shop = await prisma.shopSettings.upsert({
      where: { id: 1 },
      create: { id: 1, ...data },
      update: data,
    });
    res.json({ settings: sanitizeSettings(shop) });
  } catch (err) {
    next(err);
  }
}

router.post('/', requireAuth, requireAdmin, saveSettings);
router.put('/', requireAuth, requireAdmin, saveSettings);

router.put('/signature', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { dataUrl } = req.body || {};
    if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
      return res.status(400).json({ error: 'Valid base64 image dataUrl required' });
    }
    const base64 = dataUrl.split(',')[1];
    fs.mkdirSync(SIGNATURE_DIR, { recursive: true });
    fs.writeFileSync(SIGNATURE_FILE, Buffer.from(base64, 'base64'));
    const shop = await prisma.shopSettings.update({
      where: { id: 1 },
      data: { signaturePath: '/api/signatures/shop' },
    });
    res.json({ settings: sanitizeSettings(shop) });
  } catch (err) {
    next(err);
  }
});

router.delete('/signature', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    if (fs.existsSync(SIGNATURE_FILE)) fs.unlinkSync(SIGNATURE_FILE);
    const shop = await prisma.shopSettings.update({
      where: { id: 1 },
      data: { signaturePath: '' },
    });
    res.json({ settings: sanitizeSettings(shop) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

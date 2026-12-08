const express = require('express');
const XLSX = require('xlsx');
const prisma = require('../lib/prisma');
const { requireAuth, requireAdmin } = require('../lib/auth');

const router = express.Router();

router.get('/summary', requireAuth, async (req, res, next) => {
  try {
    const [taxCodes, pinCodes, ifscCodes] = await Promise.all([
      prisma.taxCode.count(),
      prisma.pinCode.count(),
      prisma.ifscCode.count(),
    ]);
    res.json({ taxCodes, pinCodes, ifscCodes });
  } catch (err) {
    next(err);
  }
});

function parseSpreadsheetOrJson(req) {
  if (Buffer.isBuffer(req.body) && req.body.length > 0) {
    const wb = XLSX.read(req.body, { type: 'buffer' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    return XLSX.utils.sheet_to_json(sheet, { defval: '' });
  }
  if (Array.isArray(req.body?.rows)) return req.body.rows;
  return [];
}

router.post(
  '/tax-codes/import',
  requireAuth,
  requireAdmin,
  express.raw({ type: '*/*', limit: '10mb' }),
  async (req, res, next) => {
    try {
      const rows = parseSpreadsheetOrJson(req);
      let imported = 0;
      for (const r of rows) {
        const code = String(r.code || r.HSN || r.SAC || '').trim();
        if (!code) continue;
        await prisma.taxCode.upsert({
          where: { code },
          create: {
            code,
            type: String(r.type || 'HSN').toUpperCase(),
            description: String(r.description || ''),
            gstRate: Number(r.gstRate ?? r.rate ?? 0) || 0,
          },
          update: {
            type: String(r.type || 'HSN').toUpperCase(),
            description: String(r.description || ''),
            gstRate: Number(r.gstRate ?? r.rate ?? 0) || 0,
          },
        });
        imported++;
      }
      res.json({ imported });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/tax-codes/search', requireAuth, async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const codes = await prisma.taxCode.findMany({
      where: q
        ? { OR: [{ code: { contains: q } }, { description: { contains: q } }] }
        : {},
      take: 30,
      orderBy: { code: 'asc' },
    });
    res.json({ codes });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/pincodes/import',
  requireAuth,
  requireAdmin,
  express.raw({ type: '*/*', limit: '10mb' }),
  async (req, res, next) => {
    try {
      const rows = parseSpreadsheetOrJson(req);
      let imported = 0;
      for (const r of rows) {
        const pincode = String(r.pincode || r.Pincode || '').trim();
        if (!pincode) continue;
        await prisma.pinCode.upsert({
          where: { pincode },
          create: {
            pincode,
            city: String(r.city || ''),
            district: String(r.district || ''),
            state: String(r.state || ''),
            country: String(r.country || 'IN'),
          },
          update: {
            city: String(r.city || ''),
            district: String(r.district || ''),
            state: String(r.state || ''),
          },
        });
        imported++;
      }
      res.json({ imported });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/pincodes/:pincode', requireAuth, async (req, res, next) => {
  try {
    const entry = await prisma.pinCode.findUnique({ where: { pincode: req.params.pincode } });
    if (!entry) return res.status(404).json({ error: 'Pincode not found' });
    res.json({ pincode: entry });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/ifsc/import',
  requireAuth,
  requireAdmin,
  express.raw({ type: '*/*', limit: '10mb' }),
  async (req, res, next) => {
    try {
      const rows = parseSpreadsheetOrJson(req);
      let imported = 0;
      for (const r of rows) {
        const ifsc = String(r.ifsc || r.IFSC || '').trim().toUpperCase();
        if (!ifsc) continue;
        await prisma.ifscCode.upsert({
          where: { ifsc },
          create: {
            ifsc,
            bank: String(r.bank || ''),
            branch: String(r.branch || ''),
            city: String(r.city || ''),
            state: String(r.state || ''),
          },
          update: {
            bank: String(r.bank || ''),
            branch: String(r.branch || ''),
            city: String(r.city || ''),
            state: String(r.state || ''),
          },
        });
        imported++;
      }
      res.json({ imported });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/ifsc/:code', requireAuth, async (req, res, next) => {
  try {
    const entry = await prisma.ifscCode.findUnique({
      where: { ifsc: req.params.code.toUpperCase() },
    });
    if (!entry) return res.status(404).json({ error: 'IFSC code not found' });
    res.json({ ifsc: entry });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

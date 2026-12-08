const express = require('express');
const fs = require('fs');
const path = require('path');
const bwipjs = require('bwip-js');
const XLSX = require('xlsx');
const prisma = require('../lib/prisma');
const { requireAuth, requireStaff } = require('../lib/auth');
const { emitStockWebhooks } = require('../lib/webhooks');

const router = express.Router();
const IMAGES_DIR = path.resolve(__dirname, '../../data/product-images');

const IMPORT_COLUMNS = [
  { key: 'name', label: 'Product Name', required: true },
  { key: 'barcode', label: 'Barcode', required: true },
  { key: 'sku', label: 'SKU', required: false },
  { key: 'category', label: 'Category', required: false },
  { key: 'unit', label: 'Unit (UQC)', required: false },
  { key: 'purchasePrice', label: 'Purchase Price', required: false },
  { key: 'sellingPrice', label: 'Selling Price', required: true },
  { key: 'taxRate', label: 'Tax Rate (%)', required: false },
  { key: 'stock', label: 'Stock', required: false },
  { key: 'reorderPoint', label: 'Reorder Point', required: false },
  { key: 'hsnCode', label: 'HSN/SAC Code', required: false },
  { key: 'trackSerial', label: 'Track Serial (true/false)', required: false },
  { key: 'warrantyMonths', label: 'Warranty Months', required: false },
];

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const category = String(req.query.category || '').trim();
    const includeInactive = req.query.includeInactive === 'true';

    const where = {};
    if (!includeInactive) where.active = true;
    if (category) where.category = category;
    if (q) {
      where.OR = [
        { name: { contains: q } },
        { barcode: { contains: q } },
        { sku: { contains: q } },
        { category: { contains: q } },
      ];
    }

    const products = await prisma.product.findMany({
      where,
      orderBy: { name: 'asc' },
    });
    res.json({ products });
  } catch (err) {
    next(err);
  }
});

router.get('/low-stock', requireAuth, async (req, res, next) => {
  try {
    const products = await prisma.product.findMany({
      where: { active: true },
      orderBy: { stock: 'asc' },
    });
    const lowStock = products.filter((p) => p.stock <= p.reorderPoint);
    res.json({ products: lowStock, count: lowStock.length });
  } catch (err) {
    next(err);
  }
});

router.get('/lookup', requireAuth, async (req, res, next) => {
  try {
    const code = String(req.query.code || req.query.barcode || req.query.q || '').trim();
    if (!code) return res.status(400).json({ error: 'code query parameter required' });

    const product = await prisma.product.findFirst({
      where: {
        active: true,
        OR: [{ barcode: code }, { sku: code }],
      },
    });
    if (!product) {
      return res.json({ found: false, product: null, suggestion: null });
    }
    res.json({ found: true, product });
  } catch (err) {
    next(err);
  }
});

router.get('/image/:name', (req, res) => {
  const safeName = path.basename(req.params.name);
  const filePath = path.join(IMAGES_DIR, safeName);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Image not found' });
  }
  res.sendFile(filePath);
});

router.get('/barcode/:barcode', async (req, res, next) => {
  try {
    const text = String(req.params.barcode || '').trim();
    if (!text) return res.status(400).send('Barcode required');
    const png = await bwipjs.toBuffer({
      bcid: 'code128',
      text,
      scale: 3,
      height: 12,
      includetext: true,
      textxalign: 'center',
    });
    res.setHeader('Content-Type', 'image/png');
    res.send(png);
  } catch (err) {
    next(err);
  }
});

router.get('/scan/:code', requireAuth, async (req, res, next) => {
  try {
    const code = String(req.params.code || '').trim();
    const product = await prisma.product.findFirst({
      where: {
        active: true,
        OR: [{ barcode: code }, { sku: code }],
      },
    });
    if (product) {
      return res.json({ kind: 'product', product });
    }

    const serialUnit = await prisma.serialUnit.findUnique({
      where: { serial: code },
      include: { product: true, invoice: true, customer: true },
    });
    if (serialUnit) {
      return res.json({ kind: 'serial', serialUnit });
    }

    const customer = await prisma.customer.findUnique({ where: { cardUid: code } });
    if (customer) {
      return res.json({ kind: 'customer', customer });
    }

    return res.status(404).json({ error: 'No product, serial, or customer card matches code' });
  } catch (err) {
    next(err);
  }
});

router.get('/import/columns', requireAuth, (req, res) => {
  res.json({ columns: IMPORT_COLUMNS });
});

router.get('/import/sample.csv', requireAuth, (req, res) => {
  const header = IMPORT_COLUMNS.map((c) => c.key).join(',');
  const sample1 = 'Organic Green Tea 100g,8901234500011,TEA-100,Beverages,PCS,120,199,5,40,10,0902,false,0';
  const sample2 = 'Wireless Barcode Scanner,8901234500028,SCN-PRO,Electronics,PCS,1800,2999,18,12,3,8471,true,12';
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="nodedr-products-sample.csv"');
  res.send([header, sample1, sample2].join('\n'));
});

router.post(
  '/import',
  requireAuth,
  requireStaff,
  express.raw({ type: '*/*', limit: '10mb' }),
  async (req, res, next) => {
    try {
      let rows = [];
      if (Buffer.isBuffer(req.body) && req.body.length > 0) {
        const wb = XLSX.read(req.body, { type: 'buffer' });
        const firstSheet = wb.Sheets[wb.SheetNames[0]];
        rows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });
      } else if (Array.isArray(req.body?.rows)) {
        rows = req.body.rows;
      } else {
        return res.status(400).json({ error: 'Empty CSV/XLSX payload' });
      }

      let imported = 0;
      let updated = 0;
      const errors = [];

      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const name = String(r.name || r['Product Name'] || '').trim();
        const barcode = String(r.barcode || r.Barcode || '').trim();
        const sellingPrice = Number(r.sellingPrice ?? r['Selling Price'] ?? 0);
        if (!name || !barcode || !Number.isFinite(sellingPrice) || sellingPrice < 0) {
          errors.push({ row: i + 2, error: 'Missing name, barcode, or valid sellingPrice' });
          continue;
        }

        const sku = String(r.sku || r.SKU || '').trim() || null;
        const data = {
          name,
          barcode,
          sku,
          category: String(r.category || r.Category || 'General').trim() || 'General',
          unit: String(r.unit || r.Unit || 'PCS').trim() || 'PCS',
          purchasePrice: Number(r.purchasePrice ?? r['Purchase Price'] ?? 0) || 0,
          sellingPrice,
          taxRate: Number(r.taxRate ?? r['Tax Rate'] ?? 0) || 0,
          stock: Number(r.stock ?? r.Stock ?? 0) || 0,
          reorderPoint: Number(r.reorderPoint ?? r['Reorder Point'] ?? 5) || 5,
          hsnCode: String(r.hsnCode || r['HSN/SAC Code'] || '').trim(),
          trackSerial: String(r.trackSerial || '').toLowerCase() === 'true',
          warrantyMonths: Number(r.warrantyMonths ?? 0) || 0,
          active: true,
        };

        const existing = await prisma.product.findUnique({ where: { barcode } });
        if (existing) {
          await prisma.product.update({ where: { id: existing.id }, data });
          updated++;
        } else {
          await prisma.product.create({ data });
          imported++;
        }
      }

      res.json({ imported, updated, errors, totalRows: rows.length });
    } catch (err) {
      next(err);
    }
  }
);

function saveBase64ProductImage(imageDataUrl, barcode) {
  if (!imageDataUrl || !String(imageDataUrl).startsWith('data:image/')) return null;
  const base64 = String(imageDataUrl).split(',')[1];
  if (!base64) return null;
  fs.mkdirSync(IMAGES_DIR, { recursive: true });
  const filename = `${barcode.replace(/[^a-zA-Z0-9_-]/g, '_')}-${Date.now()}.png`;
  fs.writeFileSync(path.join(IMAGES_DIR, filename), Buffer.from(base64, 'base64'));
  return `/api/products/image/${filename}`;
}

router.post('/', requireAuth, requireStaff, async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.name || !b.barcode || b.sellingPrice === undefined) {
      return res.status(400).json({ error: 'name, barcode, and sellingPrice are required' });
    }
    const imagePath = b.imageDataUrl ? saveBase64ProductImage(b.imageDataUrl, b.barcode) : b.imagePath || '';
    const product = await prisma.product.create({
      data: {
        name: String(b.name).trim(),
        barcode: String(b.barcode).trim(),
        sku: b.sku ? String(b.sku).trim() : null,
        category: String(b.category || 'General').trim(),
        unit: String(b.unit || 'PCS').trim(),
        purchasePrice: Number(b.purchasePrice) || 0,
        sellingPrice: Number(b.sellingPrice),
        taxRate: Number(b.taxRate) || 0,
        discountType: b.discountType || 'NONE',
        discountValue: Number(b.discountValue) || 0,
        stock: Number(b.stock) || 0,
        reorderPoint: Number(b.reorderPoint ?? 5),
        trackSerial: Boolean(b.trackSerial),
        warrantyMonths: Number(b.warrantyMonths) || 0,
        hsnCode: String(b.hsnCode || ''),
        imagePath: imagePath || '',
      },
    });
    res.status(201).json({ product });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Barcode or SKU already exists' });
    }
    next(err);
  }
});

router.put('/:id', requireAuth, requireStaff, async (req, res, next) => {
  try {
    const b = req.body || {};
    const existing = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'Product not found' });

    const data = {};
    const fields = [
      'name', 'barcode', 'category', 'unit', 'purchasePrice', 'sellingPrice',
      'taxRate', 'discountType', 'discountValue', 'stock', 'reorderPoint',
      'trackSerial', 'warrantyMonths', 'hsnCode', 'active',
    ];
    for (const f of fields) {
      if (b[f] !== undefined) data[f] = b[f];
    }
    if (b.sku !== undefined) data.sku = b.sku ? String(b.sku).trim() : null;
    if (b.stockDelta !== undefined) {
      data.stock = Math.max(0, existing.stock + Number(b.stockDelta));
    }
    if (b.imageDataUrl) {
      const saved = saveBase64ProductImage(b.imageDataUrl, b.barcode || existing.barcode);
      if (saved) data.imagePath = saved;
    } else if (b.imagePath !== undefined) {
      data.imagePath = b.imagePath;
    }

    const product = await prisma.product.update({
      where: { id: req.params.id },
      data,
    });
    if (data.stock !== undefined && data.stock !== existing.stock) {
      emitStockWebhooks([product]);
    }
    res.json({ product });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Barcode or SKU already exists' });
    }
    next(err);
  }
});

router.delete('/:id', requireAuth, requireStaff, async (req, res, next) => {
  try {
    await prisma.product.update({
      where: { id: req.params.id },
      data: { active: false },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

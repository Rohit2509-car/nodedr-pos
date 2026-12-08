const express = require('express');
const bwipjs = require('bwip-js');
const prisma = require('../lib/prisma');
const { requireAuth, requireStaff } = require('../lib/auth');
const { buildInvoicePdfBuffer, buildEscPosReceipt } = require('../lib/pdf');

const router = express.Router();

router.get('/diagnostics', requireAuth, async (req, res, next) => {
  try {
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    res.json({
      receiptWidthMm: shop?.receiptWidthMm || 80,
      usbPrinterVendorId: shop?.usbPrinterVendorId || '',
      usbPrinterProductId: shop?.usbPrinterProductId || '',
      usbConfigured: Boolean(shop?.usbPrinterVendorId && shop?.usbPrinterProductId),
      browserPrintReady: true,
      pdfEngine: 'pdfkit',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/test', requireAuth, (req, res) => {
  res.json({
    ok: true,
    message: 'Test receipt formatted (ESC/POS 80mm / browser print ready)',
    sampleBytes: Buffer.from('\x1B\x40NodeDR POS Test Print\n\n\n\x1D\x56\x00').toString('base64'),
  });
});

router.post('/drawer', requireAuth, (req, res) => {
  // Standard ESC/POS cash drawer kick pulse: ESC p m t1 t2
  const kickCommand = Buffer.from([0x1b, 0x70, 0x00, 0x19, 0xfa]).toString('base64');
  res.json({ ok: true, kickCommandBase64: kickCommand });
});

router.get('/label/:productId', requireAuth, async (req, res, next) => {
  try {
    const product = await prisma.product.findUnique({ where: { id: req.params.productId } });
    if (!product) return res.status(404).json({ error: 'Product not found' });
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    const png = await bwipjs.toBuffer({
      bcid: 'code128',
      text: product.barcode,
      scale: 2,
      height: 10,
      includetext: true,
      textxalign: 'center',
    });
    res.json({
      product: {
        id: product.id,
        name: product.name,
        barcode: product.barcode,
        sku: product.sku,
        sellingPrice: product.sellingPrice,
      },
      currencySymbol: shop?.currencySymbol || '₹',
      barcodeDataUrl: `data:image/png;base64,${png.toString('base64')}`,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/label', requireAuth, async (req, res, next) => {
  try {
    const { productIds = [], copies = 1 } = req.body || {};
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
    });
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    const labels = [];
    for (const p of products) {
      const png = await bwipjs.toBuffer({
        bcid: 'code128',
        text: p.barcode,
        scale: 2,
        height: 10,
        includetext: true,
        textxalign: 'center',
      });
      const dataUrl = `data:image/png;base64,${png.toString('base64')}`;
      for (let i = 0; i < Math.min(100, Math.max(1, Number(copies) || 1)); i++) {
        labels.push({
          name: p.name,
          barcode: p.barcode,
          sellingPrice: p.sellingPrice,
          currencySymbol: shop?.currencySymbol || '₹',
          barcodeDataUrl: dataUrl,
        });
      }
    }
    res.json({ labels });
  } catch (err) {
    next(err);
  }
});

router.get('/:invoiceId/receipt', requireAuth, async (req, res, next) => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id: req.params.invoiceId },
      include: { items: true, customer: true, user: { select: { name: true } }, verifactuRecord: true },
    });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    res.json({ invoice, shop });
  } catch (err) {
    next(err);
  }
});

router.get('/:invoiceId/pdf', requireAuth, async (req, res, next) => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id: req.params.invoiceId },
      include: { items: true, customer: true },
    });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    const buf = await buildInvoicePdfBuffer(invoice, shop);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${invoice.invoiceNumber}.pdf"`);
    res.send(buf);
  } catch (err) {
    next(err);
  }
});

router.post('/:invoiceId/usb', requireAuth, requireStaff, async (req, res, next) => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id: req.params.invoiceId },
      include: { items: true, customer: true },
    });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    const escpos = buildEscPosReceipt(invoice, shop);
    res.json({
      ok: true,
      escposBase64: escpos.toString('base64'),
      usbPrinterVendorId: shop?.usbPrinterVendorId || '',
      usbPrinterProductId: shop?.usbPrinterProductId || '',
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

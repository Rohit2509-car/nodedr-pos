const PDFDocument = require('pdfkit');

function buildInvoicePdfBuffer(invoice, shop) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const sym = shop?.currencySymbol || '₹';

    doc.fontSize(18).text(shop?.shopName || 'NodeDR POS', { align: 'left' });
    if (shop?.tagline) doc.fontSize(10).fillColor('#555').text(shop.tagline);
    doc.fontSize(9).fillColor('#555');
    if (shop?.address) doc.text(`${shop.address} ${shop.city || ''} ${shop.state || ''} ${shop.pincode || ''}`);
    if (shop?.phone || shop?.gstin) {
      doc.text(`Phone: ${shop?.phone || '-'}   ${shop?.gstin ? `GSTIN: ${shop.gstin}` : ''}`);
    }

    doc.moveDown();
    doc.fillColor('#111').fontSize(12).text(`Invoice: ${invoice.invoiceNumber}`);
    doc.fontSize(9).text(`Date: ${new Date(invoice.createdAt).toLocaleString()}`);
    if (invoice.customer) {
      doc.text(`Customer: ${invoice.customer.name} (${invoice.customer.phone})`);
    }
    doc.text(`Payment: ${invoice.paymentMethod} | Status: ${invoice.status}`);
    doc.moveDown();

    // Table header
    doc.fontSize(9).font('Helvetica-Bold');
    const y0 = doc.y;
    doc.text('Item', 40, y0, { width: 220 });
    doc.text('Qty', 265, y0, { width: 50, align: 'right' });
    doc.text('Price', 320, y0, { width: 70, align: 'right' });
    doc.text('Tax', 395, y0, { width: 60, align: 'right' });
    doc.text('Total', 460, y0, { width: 90, align: 'right' });
    doc.moveDown(0.5);
    doc.moveTo(40, doc.y).lineTo(550, doc.y).stroke('#ccc');
    doc.moveDown(0.4);
    doc.font('Helvetica');

    for (const item of invoice.items || []) {
      const y = doc.y;
      doc.text(item.name, 40, y, { width: 220 });
      doc.text(`${item.quantity} ${item.unit || ''}`, 265, y, { width: 50, align: 'right' });
      doc.text(`${sym}${Number(item.unitPrice).toFixed(2)}`, 320, y, { width: 70, align: 'right' });
      doc.text(`${sym}${Number(item.taxAmount).toFixed(2)}`, 395, y, { width: 60, align: 'right' });
      doc.text(`${sym}${Number(item.lineTotal).toFixed(2)}`, 460, y, { width: 90, align: 'right' });
      doc.moveDown(0.6);
    }

    doc.moveDown(0.5);
    doc.moveTo(40, doc.y).lineTo(550, doc.y).stroke('#ccc');
    doc.moveDown(0.6);

    const summaryX = 360;
    doc.fontSize(10);
    doc.text(`Subtotal: ${sym}${Number(invoice.subtotal).toFixed(2)}`, summaryX, doc.y, { align: 'right' });
    if (invoice.discountAmount > 0) {
      doc.text(`Discount: -${sym}${Number(invoice.discountAmount).toFixed(2)}`, summaryX, doc.y, { align: 'right' });
    }
    if (invoice.taxAmount > 0) {
      doc.text(`Tax: ${sym}${Number(invoice.taxAmount).toFixed(2)}`, summaryX, doc.y, { align: 'right' });
    }
    doc.font('Helvetica-Bold').fontSize(12);
    doc.text(`Total: ${sym}${Number(invoice.total).toFixed(2)}`, summaryX, doc.y, { align: 'right' });
    doc.font('Helvetica').fontSize(10);
    doc.text(`Paid: ${sym}${Number(invoice.paidAmount).toFixed(2)}`, summaryX, doc.y, { align: 'right' });
    if (invoice.dueAmount > 0) {
      doc.text(`Due: ${sym}${Number(invoice.dueAmount).toFixed(2)}`, summaryX, doc.y, { align: 'right' });
    }
    if (invoice.changeAmount > 0) {
      doc.text(`Change: ${sym}${Number(invoice.changeAmount).toFixed(2)}`, summaryX, doc.y, { align: 'right' });
    }

    doc.moveDown(2);
    doc.fontSize(9).fillColor('#555').text(shop?.receiptFooter || 'Thank you for shopping with us!', { align: 'center' });
    doc.end();
  });
}

function buildPurchaseOrderPdfBuffer(po, shop) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const sym = shop?.currencySymbol || '₹';
    doc.fontSize(18).text(shop?.shopName || 'NodeDR POS');
    doc.fontSize(13).text(`Purchase Order: ${po.poNumber}`);
    doc.fontSize(10).text(`Status: ${po.status} | Date: ${new Date(po.createdAt).toLocaleDateString()}`);
    if (po.supplier) {
      doc.text(`Supplier: ${po.supplier.name} (${po.supplier.phone || ''})`);
    }
    doc.moveDown();

    for (const item of po.items || []) {
      doc.text(
        `${item.product?.name || item.productId} — Qty: ${item.quantity} @ ${sym}${Number(item.unitCost).toFixed(2)} = ${sym}${Number(item.lineTotal).toFixed(2)}`
      );
    }
    doc.moveDown();
    doc.font('Helvetica-Bold').text(`Total: ${sym}${Number(po.total).toFixed(2)}`);
    doc.end();
  });
}

function buildEscPosReceipt(invoice, shop) {
  const sym = shop?.currencySymbol || '';
  const lines = [];
  lines.push('\x1B\x40'); // ESC @ initialize
  lines.push('\x1B\x61\x01'); // Center align
  lines.push(`${shop?.shopName || 'NodeDR POS'}\n`);
  if (shop?.phone) lines.push(`Tel: ${shop.phone}\n`);
  lines.push(`INV: ${invoice.invoiceNumber}\n`);
  lines.push('--------------------------------\n');
  lines.push('\x1B\x61\x00'); // Left align
  for (const item of invoice.items || []) {
    lines.push(`${item.name}\n`);
    lines.push(`  ${item.quantity} x ${Number(item.unitPrice).toFixed(2)} = ${sym}${Number(item.lineTotal).toFixed(2)}\n`);
  }
  lines.push('--------------------------------\n');
  lines.push(`TOTAL: ${sym}${Number(invoice.total).toFixed(2)}\n`);
  lines.push(`PAID:  ${sym}${Number(invoice.paidAmount).toFixed(2)}\n`);
  lines.push('\n\n\n\x1D\x56\x00'); // Cut
  return Buffer.from(lines.join(''), 'utf8');
}

module.exports = {
  buildInvoicePdfBuffer,
  buildPurchaseOrderPdfBuffer,
  buildEscPosReceipt,
};

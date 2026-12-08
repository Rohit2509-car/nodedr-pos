const express = require('express');
const prisma = require('../lib/prisma');
const { requireAuth, requirePerm } = require('../lib/auth');
const { round2 } = require('../lib/pricing');

const router = express.Router();

function parseRange(query) {
  const to = query.to ? new Date(query.to) : new Date();
  to.setHours(23, 59, 59, 999);
  const from = query.from ? new Date(query.from) : new Date(to.getTime() - 29 * 86400000);
  from.setHours(0, 0, 0, 0);
  return { from, to };
}

async function computePeriodMetrics(from, to) {
  const invoices = await prisma.invoice.findMany({
    where: { createdAt: { gte: from, lte: to } },
    include: { items: true, customer: true },
  });
  const returns = await prisma.return.findMany({
    where: { createdAt: { gte: from, lte: to } },
  });

  const revenue = round2(invoices.reduce((s, i) => s + i.total, 0));
  const tax = round2(invoices.reduce((s, i) => s + i.taxAmount, 0));
  const discounts = round2(invoices.reduce((s, i) => s + i.discountAmount, 0));
  const refunds = round2(returns.reduce((s, r) => s + r.totalRefund, 0));
  const cogs = round2(
    invoices.reduce((s, i) => s + i.items.reduce((c, it) => c + it.purchasePrice * it.quantity, 0), 0)
  );
  const grossProfit = round2(revenue - tax - cogs);

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    invoiceCount: invoices.length,
    revenue,
    tax,
    discounts,
    refunds,
    cogs,
    grossProfit,
    avgOrderValue: invoices.length > 0 ? round2(revenue / invoices.length) : 0,
    invoices,
  };
}

router.get('/overview', requireAuth, requirePerm('reports'), async (req, res, next) => {
  try {
    const { from, to } = parseRange(req.query);
    const metrics = await computePeriodMetrics(from, to);

    const dailyMap = new Map();
    const categoryMap = new Map();
    for (const inv of metrics.invoices) {
      const key = inv.createdAt.toISOString().slice(0, 10);
      const cur = dailyMap.get(key) || { date: key, revenue: 0, tax: 0, count: 0 };
      cur.revenue = round2(cur.revenue + inv.total);
      cur.tax = round2(cur.tax + inv.taxAmount);
      cur.count += 1;
      dailyMap.set(key, cur);

      for (const it of inv.items) {
        const cat = it.taxRate ? `${it.taxRate}% Tax` : 'Zero Tax';
        categoryMap.set(cat, round2((categoryMap.get(cat) || 0) + it.lineTotal));
      }
    }

    const { invoices, ...summary } = metrics;
    res.json({
      summary,
      daily: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
      taxBuckets: Array.from(categoryMap.entries()).map(([label, total]) => ({ label, total })),
    });
  } catch (err) {
    next(err);
  }
});

router.get('/compare', requireAuth, requirePerm('reports'), async (req, res, next) => {
  try {
    const { from, to } = parseRange(req.query);
    const duration = Math.max(86400000, to.getTime() - from.getTime());
    const prevTo = new Date(from.getTime() - 1);
    const prevFrom = new Date(prevTo.getTime() - duration);

    const [current, previous] = await Promise.all([
      computePeriodMetrics(from, to),
      computePeriodMetrics(prevFrom, prevTo),
    ]);

    const pct = (curr, prev) => (prev > 0 ? round2(((curr - prev) / prev) * 100) : curr > 0 ? 100 : 0);

    const { invoices: _c, ...curSum } = current;
    const { invoices: _p, ...prevSum } = previous;

    res.json({
      current: curSum,
      previous: prevSum,
      deltas: {
        revenuePct: pct(curSum.revenue, prevSum.revenue),
        profitPct: pct(curSum.grossProfit, prevSum.grossProfit),
        ordersPct: pct(curSum.invoiceCount, prevSum.invoiceCount),
      },
    });
  } catch (err) {
    next(err);
  }
});

async function buildGstr1Rows(from, to) {
  const invoices = await prisma.invoice.findMany({
    where: { createdAt: { gte: from, lte: to } },
    include: { items: true, customer: true },
    orderBy: { createdAt: 'asc' },
  });

  const rows = [];
  for (const inv of invoices) {
    const gstType = inv.customer?.gstin ? 'B2B' : 'B2C';
    for (const it of inv.items) {
      const taxableValue = round2(it.lineTotal - it.taxAmount);
      const halfTax = round2(it.taxAmount / 2);
      rows.push({
        invoiceNumber: inv.invoiceNumber,
        date: inv.createdAt.toISOString().slice(0, 10),
        gstType,
        customerGstin: inv.customer?.gstin || '',
        customerName: inv.customer?.name || 'Walk-in',
        hsnCode: it.hsnCode || '',
        itemName: it.name,
        quantity: it.quantity,
        unit: it.unit,
        taxRate: it.taxRate,
        taxableValue,
        cgst: halfTax,
        sgst: halfTax,
        totalTax: it.taxAmount,
        invoiceValue: it.lineTotal,
      });
    }
  }
  return rows;
}

router.get('/gstr1', requireAuth, requirePerm('reports'), async (req, res, next) => {
  try {
    const { from, to } = parseRange(req.query);
    const rows = await buildGstr1Rows(from, to);
    res.json({ rows });
  } catch (err) {
    next(err);
  }
});

router.get('/gstr1.csv', requireAuth, requirePerm('reports'), async (req, res, next) => {
  try {
    const { from, to } = parseRange(req.query);
    const rows = await buildGstr1Rows(from, to);
    const header = 'InvoiceNumber,Date,Type,CustomerGSTIN,CustomerName,HSN,Item,Qty,Unit,TaxRate,TaxableValue,CGST,SGST,TotalTax,InvoiceValue';
    const csvLines = rows.map((r) =>
      [
        r.invoiceNumber, r.date, r.gstType, r.customerGstin,
        `"${r.customerName.replace(/"/g, '""')}"`, r.hsnCode,
        `"${r.itemName.replace(/"/g, '""')}"`, r.quantity, r.unit,
        r.taxRate, r.taxableValue, r.cgst, r.sgst, r.totalTax, r.invoiceValue,
      ].join(',')
    );
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="gstr1-report.csv"');
    res.send([header, ...csvLines].join('\n'));
  } catch (err) {
    next(err);
  }
});

router.get('/tax-summary.csv', requireAuth, requirePerm('reports'), async (req, res, next) => {
  try {
    const { from, to } = parseRange(req.query);
    const rows = await buildGstr1Rows(from, to);
    const byRate = new Map();
    for (const r of rows) {
      const cur = byRate.get(r.taxRate) || { taxRate: r.taxRate, taxable: 0, cgst: 0, sgst: 0, totalTax: 0, total: 0 };
      cur.taxable = round2(cur.taxable + r.taxableValue);
      cur.cgst = round2(cur.cgst + r.cgst);
      cur.sgst = round2(cur.sgst + r.sgst);
      cur.totalTax = round2(cur.totalTax + r.totalTax);
      cur.total = round2(cur.total + r.invoiceValue);
      byRate.set(r.taxRate, cur);
    }
    const header = 'TaxRate,TaxableValue,CGST,SGST,TotalTax,TotalValue';
    const lines = Array.from(byRate.values()).map((x) =>
      [x.taxRate, x.taxable, x.cgst, x.sgst, x.totalTax, x.total].join(',')
    );
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="tax-summary.csv"');
    res.send([header, ...lines].join('\n'));
  } catch (err) {
    next(err);
  }
});

module.exports = router;

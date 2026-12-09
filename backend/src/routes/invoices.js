const express = require('express');
const prisma = require('../lib/prisma');
const { requireAuth, requireStaff } = require('../lib/auth');
const { performCheckout } = require('../lib/checkout');
const { round2 } = require('../lib/pricing');

const router = express.Router();

router.post('/', requireAuth, requireStaff, async (req, res, next) => {
  try {
    const { invoice } = await performCheckout(req.body, { user: req.user });
    res.status(201).json({ invoice });
  } catch (err) {
    next(err);
  }
});

router.get('/summary', requireAuth, async (req, res, next) => {
  try {
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [todayInvoices, monthInvoices, allAgg, lowStockAll] = await Promise.all([
      prisma.invoice.findMany({ where: { createdAt: { gte: startToday } }, include: { items: true } }),
      prisma.invoice.findMany({ where: { createdAt: { gte: startMonth } } }),
      prisma.invoice.aggregate({ _sum: { total: true, dueAmount: true }, _count: { id: true } }),
      prisma.product.findMany({ where: { active: true } }),
    ]);

    const todayRevenue = round2(todayInvoices.reduce((s, i) => s + i.total, 0));
    const todayProfit = round2(
      todayInvoices.reduce((sum, inv) => {
        const cost = inv.items.reduce((c, it) => c + it.purchasePrice * it.quantity, 0);
        return sum + (inv.total - inv.taxAmount - cost);
      }, 0)
    );
    const monthRevenue = round2(monthInvoices.reduce((s, i) => s + i.total, 0));
    const lowStockCount = lowStockAll.filter((p) => p.stock <= p.reorderPoint).length;

    res.json({
      todayRevenue,
      todayOrders: todayInvoices.length,
      todayProfit,
      monthRevenue,
      monthOrders: monthInvoices.length,
      totalRevenue: round2(allAgg._sum.total || 0),
      totalDue: round2(allAgg._sum.dueAmount || 0),
      totalInvoices: allAgg._count.id,
      lowStockCount,
    });
  } catch (err) {
    next(err);
  }
});

function localDateKey(date) {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

router.get('/analytics', requireAuth, async (req, res, next) => {
  try {
    const days = Math.min(90, Math.max(7, Number(req.query.days) || 14));
    const since = new Date();
    since.setDate(since.getDate() - days + 1);
    since.setHours(0, 0, 0, 0);

    const invoices = await prisma.invoice.findMany({
      where: { createdAt: { gte: since } },
      include: { items: true },
      orderBy: { createdAt: 'asc' },
    });

    const dailyMap = new Map();
    for (let i = 0; i < days; i++) {
      const d = new Date(since);
      d.setDate(since.getDate() + i);
      const key = localDateKey(d);
      dailyMap.set(key, { date: key, revenue: 0, tax: 0, count: 0 });
    }

    const byPayment = {};
    const productStats = new Map();

    for (const inv of invoices) {
      const key = localDateKey(inv.createdAt);
      if (dailyMap.has(key)) {
        const bucket = dailyMap.get(key);
        bucket.revenue = round2(bucket.revenue + inv.total);
        bucket.tax = round2(bucket.tax + inv.taxAmount);
        bucket.count += 1;
      }
      byPayment[inv.paymentMethod] = round2((byPayment[inv.paymentMethod] || 0) + inv.total);
      for (const item of inv.items) {
        const prev = productStats.get(item.name) || { name: item.name, qty: 0, revenue: 0 };
        prev.qty = round2(prev.qty + item.quantity);
        prev.revenue = round2(prev.revenue + item.lineTotal);
        productStats.set(item.name, prev);
      }
    }

    const topProducts = Array.from(productStats.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);

    res.json({
      daily: Array.from(dailyMap.values()),
      paymentMix: Object.entries(byPayment).map(([method, total]) => ({ method, total })),
      topProducts,
    });
  } catch (err) {
    next(err);
  }
});

router.get('/export.csv', requireAuth, async (req, res, next) => {
  try {
    const invoices = await prisma.invoice.findMany({
      include: { customer: true, user: true },
      orderBy: { createdAt: 'desc' },
      take: 5000,
    });

    const header = 'InvoiceNumber,Date,Customer,Phone,Cashier,PaymentMethod,Status,Subtotal,Discount,Tax,Total,Paid,Due';
    const lines = invoices.map((i) =>
      [
        i.invoiceNumber,
        i.createdAt.toISOString(),
        `"${(i.customer?.name || 'Walk-in').replace(/"/g, '""')}"`,
        i.customer?.phone || '',
        `"${(i.user?.name || '').replace(/"/g, '""')}"`,
        i.paymentMethod,
        i.status,
        i.subtotal.toFixed(2),
        i.discountAmount.toFixed(2),
        i.taxAmount.toFixed(2),
        i.total.toFixed(2),
        i.paidAmount.toFixed(2),
        i.dueAmount.toFixed(2),
      ].join(',')
    );

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="nodedr-invoices.csv"');
    res.send([header, ...lines].join('\n'));
  } catch (err) {
    next(err);
  }
});

router.get('/', requireAuth, async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    const status = String(req.query.status || '').trim();
    const where = {};
    if (status) where.status = status;
    if (q) {
      where.OR = [
        { invoiceNumber: { contains: q } },
        { customer: { name: { contains: q } } },
        { customer: { phone: { contains: q } } },
      ];
    }

    const invoices = await prisma.invoice.findMany({
      where,
      include: { customer: true, user: { select: { id: true, name: true } }, items: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json({ invoices });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id: req.params.id },
      include: {
        items: { include: { returnItems: true } },
        customer: true,
        user: { select: { id: true, name: true, email: true } },
        returns: { include: { items: true } },
        verifactuRecord: true,
      },
    });
    if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
    res.json({ invoice });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

const express = require('express');
const prisma = require('../lib/prisma');

const router = express.Router();

router.get('/receipt/:token', async (req, res, next) => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { publicToken: req.params.token },
      include: { items: true, customer: { select: { name: true, phone: true } }, verifactuRecord: true },
    });
    if (!invoice) return res.status(404).json({ error: 'Receipt not found' });
    const shop = await prisma.shopSettings.findUnique({
      where: { id: 1 },
      select: {
        shopName: true,
        tagline: true,
        phone: true,
        address: true,
        city: true,
        state: true,
        gstin: true,
        currencySymbol: true,
        receiptFooter: true,
        signaturePath: true,
      },
    });
    res.json({ invoice, shop });
  } catch (err) {
    next(err);
  }
});

router.get('/customer/:token', async (req, res, next) => {
  try {
    const customer = await prisma.customer.findUnique({
      where: { portalToken: req.params.token },
      include: {
        invoices: {
          include: { items: true },
          orderBy: { createdAt: 'desc' },
          take: 25,
        },
        duePayments: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
    if (!customer) return res.status(404).json({ error: 'Customer portal not found' });

    const now = new Date();
    const announcements = await prisma.announcement.findMany({
      where: {
        active: true,
        OR: [{ startsAt: null }, { startsAt: { lte: now } }],
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    const shop = await prisma.shopSettings.findUnique({
      where: { id: 1 },
      select: { shopName: true, tagline: true, phone: true, currencySymbol: true },
    });

    res.json({
      customer: {
        id: customer.id,
        name: customer.name,
        phone: customer.phone,
        loyaltyPoints: customer.loyaltyPoints,
        totalSpent: customer.totalSpent,
        totalDue: customer.totalDue,
        creditBalance: customer.creditBalance,
      },
      invoices: customer.invoices,
      duePayments: customer.duePayments,
      announcements: announcements.filter((a) => !a.endsAt || a.endsAt >= now),
      shop,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

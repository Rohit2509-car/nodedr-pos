const express = require('express');
const crypto = require('crypto');
const prisma = require('../lib/prisma');
const { requireAuth, requireRole } = require('../lib/auth');
const { hashToken } = require('../lib/secretBox');
const { runBranchSyncOnce } = require('../lib/sync');

const hubRouter = express.Router();
const syncRouter = express.Router();

function requireHubAccess(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (!['admin', 'franchisor'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Admin or franchisor access required' });
  }
  return next();
}

hubRouter.get('/overview', requireAuth, requireHubAccess, async (req, res, next) => {
  try {
    const branches = await prisma.branch.findMany({
      include: {
        stocks: true,
        days: { orderBy: { date: 'desc' }, take: 14 },
      },
      orderBy: { name: 'asc' },
    });
    const transfers = await prisma.transfer.findMany({
      include: { fromBranch: true, toBranch: true, items: true },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ branches, transfers });
  } catch (err) {
    next(err);
  }
});

hubRouter.post('/branches', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { code, name, location = '' } = req.body || {};
    if (!code || !name) return res.status(400).json({ error: 'code and name required' });
    const rawToken = `br_${crypto.randomBytes(20).toString('hex')}`;
    const branch = await prisma.branch.create({
      data: {
        code: String(code).trim().toUpperCase(),
        name: String(name).trim(),
        location: String(location).trim(),
        syncTokenHash: hashToken(rawToken),
      },
    });
    res.status(201).json({ branch, syncToken: rawToken });
  } catch (err) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'Branch code already exists' });
    next(err);
  }
});

hubRouter.post('/transfers', requireAuth, requireHubAccess, async (req, res, next) => {
  try {
    const { fromBranchId, toBranchId, items = [], notes = '' } = req.body || {};
    if (!fromBranchId || !toBranchId || fromBranchId === toBranchId || items.length === 0) {
      return res.status(400).json({ error: 'Valid fromBranchId, toBranchId, and items required' });
    }
    const transferNumber = `TRF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const transfer = await prisma.transfer.create({
      data: {
        transferNumber,
        fromBranchId,
        toBranchId,
        status: 'IN_TRANSIT',
        notes: String(notes),
        createdBy: req.user.name,
        items: {
          create: items.map((it) => ({
            barcode: String(it.barcode),
            sku: it.sku ? String(it.sku) : null,
            name: String(it.name || it.barcode),
            quantity: Number(it.quantity) || 1,
          })),
        },
      },
      include: { fromBranch: true, toBranch: true, items: true },
    });
    res.status(201).json({ transfer });
  } catch (err) {
    next(err);
  }
});

hubRouter.patch('/transfers/:id/status', requireAuth, requireHubAccess, async (req, res, next) => {
  try {
    const status = String(req.body?.status || '').toUpperCase();
    if (!['PENDING', 'IN_TRANSIT', 'COMPLETED', 'CANCELLED'].includes(status)) {
      return res.status(400).json({ error: 'Invalid transfer status' });
    }
    const transfer = await prisma.transfer.update({
      where: { id: req.params.id },
      data: { status },
      include: { fromBranch: true, toBranch: true, items: true },
    });
    res.json({ transfer });
  } catch (err) {
    next(err);
  }
});

// Branch -> Hub sync endpoint (authenticated by branch sync token)
syncRouter.post('/push', async (req, res, next) => {
  try {
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!token) return res.status(401).json({ error: 'Branch sync token required' });

    const branch = await prisma.branch.findFirst({
      where: { syncTokenHash: hashToken(token), active: true },
    });
    if (!branch) return res.status(401).json({ error: 'Invalid branch sync token' });

    const { stocks = [], day } = req.body || {};

    await prisma.$transaction(async (tx) => {
      await tx.branch.update({ where: { id: branch.id }, data: { lastSeenAt: new Date() } });

      for (const s of stocks) {
        await tx.branchStock.upsert({
          where: { branchId_barcode: { branchId: branch.id, barcode: String(s.barcode) } },
          create: {
            branchId: branch.id,
            barcode: String(s.barcode),
            sku: s.sku ? String(s.sku) : null,
            name: String(s.name || s.barcode),
            stock: Number(s.stock) || 0,
          },
          update: {
            sku: s.sku ? String(s.sku) : null,
            name: String(s.name || s.barcode),
            stock: Number(s.stock) || 0,
          },
        });
      }

      if (day?.date) {
        await tx.branchDay.upsert({
          where: { branchId_date: { branchId: branch.id, date: String(day.date) } },
          create: {
            branchId: branch.id,
            date: String(day.date),
            revenue: Number(day.revenue) || 0,
            invoiceCount: Number(day.invoiceCount) || 0,
            taxTotal: Number(day.taxTotal) || 0,
          },
          update: {
            revenue: Number(day.revenue) || 0,
            invoiceCount: Number(day.invoiceCount) || 0,
            taxTotal: Number(day.taxTotal) || 0,
          },
        });
      }
    });

    // Gather unapplied transfers involving this branch
    const applied = await prisma.appliedTransfer.findMany({ where: { branchId: branch.id } });
    const appliedSet = new Set(applied.map((a) => a.transferId));
    const transfers = await prisma.transfer.findMany({
      where: {
        status: 'IN_TRANSIT',
        OR: [{ fromBranchId: branch.id }, { toBranchId: branch.id }],
      },
      include: { items: true },
    });

    const pendingTransfers = [];
    for (const tr of transfers) {
      if (appliedSet.has(tr.id)) continue;
      pendingTransfers.push({
        id: tr.id,
        direction: tr.toBranchId === branch.id ? 'IN' : 'OUT',
        items: tr.items,
      });
      await prisma.appliedTransfer.create({
        data: { transferId: tr.id, branchId: branch.id },
      });
    }

    res.json({ ok: true, pendingTransfers });
  } catch (err) {
    next(err);
  }
});

syncRouter.post('/trigger', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const result = await runBranchSyncOnce();
    res.json(result);
  } catch (err) {
    next(err);
  }
});

syncRouter.get('/status', requireAuth, async (req, res, next) => {
  try {
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    res.json({
      syncRole: shop?.syncRole || 'standalone',
      branchCode: shop?.branchCode || '',
      branchName: shop?.branchName || '',
      lastSyncAt: shop?.lastSyncAt || null,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = { hubRouter, syncRouter };

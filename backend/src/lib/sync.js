const prisma = require('./prisma');
const { decryptSecret } = require('./secretBox');

let syncTimer = null;

async function runBranchSyncOnce() {
  try {
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    if (!shop || shop.syncRole !== 'branch' || !shop.hubUrl || !shop.branchCode) {
      return { synced: false, reason: 'Not configured as sync branch' };
    }

    const token = decryptSecret(shop.hubTokenEncrypted);
    const products = await prisma.product.findMany({
      where: { active: true },
      select: { barcode: true, sku: true, name: true, stock: true },
    });

    const today = new Date().toISOString().slice(0, 10);
    const startOfDay = new Date(`${today}T00:00:00.000Z`);
    const todayInvoices = await prisma.invoice.findMany({
      where: { createdAt: { gte: startOfDay } },
      select: { total: true, taxAmount: true },
    });

    const payload = {
      branchCode: shop.branchCode,
      branchName: shop.branchName || shop.shopName,
      stocks: products,
      day: {
        date: today,
        revenue: todayInvoices.reduce((s, i) => s + i.total, 0),
        invoiceCount: todayInvoices.length,
        taxTotal: todayInvoices.reduce((s, i) => s + i.taxAmount, 0),
      },
    };

    const res = await fetch(`${shop.hubUrl.replace(/\/$/, '')}/api/sync/push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    });

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.pendingTransfers)) {
        for (const tr of data.pendingTransfers) {
          for (const item of tr.items || []) {
            const delta = tr.direction === 'IN' ? item.quantity : -item.quantity;
            await prisma.product.updateMany({
              where: { barcode: item.barcode },
              data: { stock: { increment: delta } },
            });
          }
        }
      }
      await prisma.shopSettings.update({
        where: { id: 1 },
        data: { lastSyncAt: new Date() },
      });
      return { synced: true };
    }
    return { synced: false, status: res.status };
  } catch (err) {
    return { synced: false, error: err.message };
  }
}

function startSync() {
  if (syncTimer) return;
  syncTimer = setInterval(() => {
    runBranchSyncOnce().catch(() => {});
  }, 5 * 60 * 1000);
  syncTimer.unref?.();
}

module.exports = {
  runBranchSyncOnce,
  startSync,
};

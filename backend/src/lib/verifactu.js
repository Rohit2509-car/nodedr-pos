const crypto = require('crypto');
const prisma = require('./prisma');

function computeVerifactuHash({ nif, invoiceNumber, issueDate, totalAmount, prevHash }) {
  const payload = [
    nif || '',
    invoiceNumber,
    new Date(issueDate).toISOString(),
    Number(totalAmount).toFixed(2),
    prevHash || '',
  ].join('|');
  return crypto.createHash('sha256').update(payload).digest('hex').toUpperCase();
}

function buildVerifactuQrUrl({ env, nif, invoiceNumber, issueDate, totalAmount }) {
  const base =
    env === 'production'
      ? 'https://www2.agenciatributaria.gob.es/wlpl/TIKE-CONT/ValidarQR'
      : 'https://prewww2.aeat.es/wlpl/TIKE-CONT/ValidarQR';
  const params = new URLSearchParams({
    nif: nif || 'B00000000',
    numserie: invoiceNumber,
    fecha: new Date(issueDate).toISOString().slice(0, 10),
    importe: Number(totalAmount).toFixed(2),
  });
  return `${base}?${params.toString()}`;
}

async function appendVerifactuRecordInTx(tx, { invoice, shop }) {
  if (!shop?.verifactuEnabled) return null;
  const last = await tx.verifactuRecord.findFirst({
    orderBy: { sequence: 'desc' },
  });
  const sequence = (last?.sequence || 0) + 1;
  const prevHash = last?.hash || '';
  const issueDate = invoice.createdAt || new Date();
  const hash = computeVerifactuHash({
    nif: shop.verifactuNif,
    invoiceNumber: invoice.invoiceNumber,
    issueDate,
    totalAmount: invoice.total,
    prevHash,
  });
  const qrUrl = buildVerifactuQrUrl({
    env: shop.verifactuEnv,
    nif: shop.verifactuNif,
    invoiceNumber: invoice.invoiceNumber,
    issueDate,
    totalAmount: invoice.total,
  });

  return tx.verifactuRecord.create({
    data: {
      sequence,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      issueDate,
      totalAmount: invoice.total,
      taxAmount: invoice.taxAmount,
      hash,
      prevHash,
      qrUrl,
      status: 'PENDING',
    },
  });
}

let submitterTimer = null;

async function processVerifactuQueue() {
  try {
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    if (!shop?.verifactuEnabled) return;

    const pending = await prisma.verifactuRecord.findMany({
      where: { status: 'PENDING', attempts: { lt: 5 } },
      orderBy: { sequence: 'asc' },
      take: 10,
    });

    for (const rec of pending) {
      // Note: SQLite trigger protects existing rows from UPDATE on immutable hash fields,
      // while allowing status/attempts/aeatResponse updates.
      const endpoint = shop.verifactuEndpoint;
      if (!endpoint) {
        await prisma.verifactuRecord.update({
          where: { id: rec.id },
          data: {
            status: shop.verifactuEnv === 'sandbox' ? 'ACCEPTED' : 'PENDING',
            attempts: rec.attempts + 1,
            submittedAt: new Date(),
            aeatResponse: shop.verifactuEnv === 'sandbox' ? 'SANDBOX_SIMULATED_OK' : 'NO_ENDPOINT_CONFIGURED',
          },
        });
        continue;
      }

      try {
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sequence: rec.sequence,
            invoiceNumber: rec.invoiceNumber,
            issueDate: rec.issueDate,
            totalAmount: rec.totalAmount,
            taxAmount: rec.taxAmount,
            hash: rec.hash,
            prevHash: rec.prevHash,
            nif: shop.verifactuNif,
          }),
          signal: AbortSignal.timeout(8000),
        });
        const text = await res.text();
        await prisma.verifactuRecord.update({
          where: { id: rec.id },
          data: {
            status: res.ok ? 'ACCEPTED' : 'REJECTED',
            attempts: rec.attempts + 1,
            submittedAt: new Date(),
            aeatResponse: text.slice(0, 1000),
            lastError: res.ok ? '' : `HTTP ${res.status}`,
          },
        });
      } catch (err) {
        await prisma.verifactuRecord.update({
          where: { id: rec.id },
          data: {
            attempts: rec.attempts + 1,
            lastError: err.message || 'Submission failed',
          },
        });
      }
    }
  } catch {
    // ignore background error
  }
}

function startSubmitter() {
  if (submitterTimer) return;
  submitterTimer = setInterval(processVerifactuQueue, 30000);
  submitterTimer.unref?.();
}

module.exports = {
  computeVerifactuHash,
  buildVerifactuQrUrl,
  appendVerifactuRecordInTx,
  processVerifactuQueue,
  startSubmitter,
};

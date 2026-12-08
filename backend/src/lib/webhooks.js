const prisma = require('./prisma');
const { decryptSecret, hmacSign } = require('./secretBox');

async function emitStockWebhooks(products) {
  if (!Array.isArray(products) || products.length === 0) return;
  const skuItems = products.filter((p) => p && p.sku);
  if (skuItems.length === 0) return;

  try {
    const keys = await prisma.apiKey.findMany({
      where: {
        active: true,
        webhookUrl: { not: '' },
      },
    });
    if (keys.length === 0) return;

    const payload = JSON.stringify({
      event: 'stock.updated',
      timestamp: new Date().toISOString(),
      items: skuItems.map((p) => ({
        id: p.id,
        sku: p.sku,
        barcode: p.barcode,
        name: p.name,
        stock: p.stock,
      })),
    });

    for (const key of keys) {
      const secret = decryptSecret(key.webhookSecretEncrypted);
      const headers = {
        'Content-Type': 'application/json',
        'X-NodeDR-Event': 'stock.updated',
      };
      if (secret) {
        headers['X-NodeDR-Signature'] = `sha256=${hmacSign(secret, payload)}`;
      }
      fetch(key.webhookUrl, {
        method: 'POST',
        headers,
        body: payload,
        signal: AbortSignal.timeout(5000),
      }).catch(() => {});
    }
  } catch {
    // fire-and-forget
  }
}

module.exports = { emitStockWebhooks };

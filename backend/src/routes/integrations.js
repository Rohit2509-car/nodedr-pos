const express = require('express');
const crypto = require('crypto');
const prisma = require('../lib/prisma');
const { requireAuth, requireAdmin } = require('../lib/auth');
const { encryptSecret, decryptSecret, hmacSign, safeEqualHex } = require('../lib/secretBox');

const integrationsRouter = express.Router();
const webhooksRouter = express.Router();

integrationsRouter.get('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const rows = await prisma.integration.findMany({ orderBy: { provider: 'asc' } });
    const integrations = rows.map((r) => {
      let config = {};
      try { config = JSON.parse(r.configJson || '{}'); } catch {}
      return {
        id: r.id,
        provider: r.provider,
        enabled: r.enabled,
        config,
        hasSecrets: Boolean(r.encryptedSecrets),
        lastSyncAt: r.lastSyncAt,
        lastStatus: r.lastStatus,
      };
    });
    res.json({ integrations });
  } catch (err) {
    next(err);
  }
});

integrationsRouter.put('/:provider', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const provider = String(req.params.provider).toLowerCase();
    if (!['woocommerce', 'shopify', 'stripe', 'square'].includes(provider)) {
      return res.status(400).json({ error: 'Unsupported integration provider' });
    }
    const { enabled = false, config = {}, secrets } = req.body || {};
    const existing = await prisma.integration.findUnique({ where: { provider } });

    const data = {
      enabled: Boolean(enabled),
      configJson: JSON.stringify(config),
    };
    if (secrets && Object.keys(secrets).length > 0) {
      data.encryptedSecrets = encryptSecret(JSON.stringify(secrets));
    }

    const row = existing
      ? await prisma.integration.update({ where: { provider }, data })
      : await prisma.integration.create({ data: { provider, ...data } });

    res.json({
      integration: {
        id: row.id,
        provider: row.provider,
        enabled: row.enabled,
        config,
        hasSecrets: Boolean(row.encryptedSecrets),
        lastSyncAt: row.lastSyncAt,
        lastStatus: row.lastStatus,
      },
    });
  } catch (err) {
    next(err);
  }
});

integrationsRouter.post('/:provider/match', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const provider = String(req.params.provider).toLowerCase();
    const { items = [] } = req.body || {};
    const products = await prisma.product.findMany({ where: { active: true } });
    const bySku = new Map(products.filter((p) => p.sku).map((p) => [p.sku.toLowerCase(), p]));
    const byBarcode = new Map(products.map((p) => [p.barcode.toLowerCase(), p]));

    const matched = [];
    const unmatched = [];

    for (const ext of items) {
      const sku = String(ext.sku || '').toLowerCase();
      const barcode = String(ext.barcode || '').toLowerCase();
      const local = (sku && bySku.get(sku)) || (barcode && byBarcode.get(barcode)) || null;
      if (local) {
        matched.push({ external: ext, localProductId: local.id, localName: local.name, stock: local.stock });
      } else {
        unmatched.push(ext);
      }
    }

    await prisma.integration.upsert({
      where: { provider },
      create: { provider, lastSyncAt: new Date(), lastStatus: `Matched ${matched.length}, unmatched ${unmatched.length}` },
      update: { lastSyncAt: new Date(), lastStatus: `Matched ${matched.length}, unmatched ${unmatched.length}` },
    });

    res.json({ matched, unmatched });
  } catch (err) {
    next(err);
  }
});

// Public HMAC-verified incoming webhooks from WooCommerce / Shopify
webhooksRouter.post('/:provider', async (req, res, next) => {
  try {
    const provider = String(req.params.provider).toLowerCase();
    const integration = await prisma.integration.findUnique({ where: { provider } });
    if (!integration || !integration.enabled) {
      return res.status(404).json({ error: 'Integration not active' });
    }

    let secrets = {};
    try {
      secrets = JSON.parse(decryptSecret(integration.encryptedSecrets) || '{}');
    } catch {}

    if (secrets.webhookSecret) {
      const raw = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
      if (provider === 'shopify') {
        const sig = String(req.headers['x-shopify-hmac-sha256'] || '');
        const expected = crypto.createHmac('sha256', secrets.webhookSecret).update(raw).digest('base64');
        if (!safeEqualHex(Buffer.from(sig).toString('hex'), Buffer.from(expected).toString('hex'))) {
          return res.status(401).json({ error: 'Invalid Shopify HMAC signature' });
        }
      } else if (provider === 'woocommerce') {
        const sig = String(req.headers['x-wc-webhook-signature'] || '');
        const expected = crypto.createHmac('sha256', secrets.webhookSecret).update(raw).digest('base64');
        if (!safeEqualHex(Buffer.from(sig).toString('hex'), Buffer.from(expected).toString('hex'))) {
          return res.status(401).json({ error: 'Invalid WooCommerce HMAC signature' });
        }
      } else {
        const sig = String(req.headers['x-webhook-signature'] || '');
        const expected = hmacSign(secrets.webhookSecret, raw);
        if (!safeEqualHex(sig, expected)) {
          return res.status(401).json({ error: 'Invalid webhook signature' });
        }
      }
    }

    const body = req.body || {};
    const externalOrderId = String(body.id || body.order_number || crypto.randomBytes(4).toString('hex'));
    const lineItems = Array.isArray(body.line_items) ? body.line_items : Array.isArray(body.items) ? body.items : [];

    const orderItems = [];
    let subtotal = 0;
    for (const li of lineItems) {
      const sku = li.sku ? String(li.sku) : null;
      const prod = sku ? await prisma.product.findUnique({ where: { sku } }) : null;
      const qty = Number(li.quantity) || 1;
      const price = Number(li.price ?? prod?.sellingPrice ?? 0);
      const lineTotal = qty * price;
      subtotal += lineTotal;
      orderItems.push({
        productId: prod?.id || null,
        name: String(li.name || prod?.name || 'Online Item'),
        sku,
        barcode: prod?.barcode || '',
        quantity: qty,
        unitPrice: price,
        taxRate: prod?.taxRate || 0,
        lineTotal,
      });
    }

    const pickupCode = crypto.randomBytes(3).toString('hex').toUpperCase();
    const order = await prisma.order.create({
      data: {
        orderNumber: `${provider.slice(0, 3).toUpperCase()}-${externalOrderId}`,
        pickupCode,
        source: provider.toUpperCase(),
        externalRef: externalOrderId,
        status: 'NEW',
        customerName: String(body.customer_name || body.billing?.first_name || 'Online Customer'),
        customerPhone: String(body.phone || body.billing?.phone || ''),
        customerEmail: String(body.email || body.billing?.email || ''),
        subtotal,
        total: Number(body.total ?? subtotal),
        paid: Boolean(body.paid ?? body.financial_status === 'paid'),
        items: { create: orderItems },
      },
      include: { items: true },
    });

    await prisma.integration.update({
      where: { provider },
      data: { lastSyncAt: new Date(), lastStatus: `Received order ${order.orderNumber}` },
    });

    res.status(201).json({ order });
  } catch (err) {
    next(err);
  }
});

module.exports = { integrationsRouter, webhooksRouter };

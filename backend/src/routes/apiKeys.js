const express = require('express');
const crypto = require('crypto');
const prisma = require('../lib/prisma');
const { requireAuth, requireAdmin } = require('../lib/auth');
const { encryptSecret, hashToken } = require('../lib/secretBox');

const router = express.Router();

function formatKey(k) {
  let scopes = [];
  try { scopes = JSON.parse(k.scopes || '[]'); } catch {}
  return {
    id: k.id,
    name: k.name,
    prefix: k.prefix,
    scopes,
    webhookUrl: k.webhookUrl,
    hasWebhookSecret: Boolean(k.webhookSecretEncrypted),
    active: k.active,
    lastUsedAt: k.lastUsedAt,
    createdBy: k.createdBy,
    createdAt: k.createdAt,
  };
}

router.get('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const keys = await prisma.apiKey.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ keys: keys.map(formatKey) });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const {
      name,
      scopes = ['products:read', 'bills:read'],
      webhookUrl = '',
      webhookSecret = '',
    } = req.body || {};
    if (!name) return res.status(400).json({ error: 'API key name required' });

    const rawSecret = `ndr_${crypto.randomBytes(24).toString('hex')}`;
    const prefix = rawSecret.slice(0, 12);
    const keyHash = hashToken(rawSecret);

    const created = await prisma.apiKey.create({
      data: {
        name: String(name).trim(),
        prefix,
        keyHash,
        scopes: JSON.stringify(Array.isArray(scopes) ? scopes : []),
        webhookUrl: String(webhookUrl || '').trim(),
        webhookSecretEncrypted: webhookSecret ? encryptSecret(webhookSecret) : '',
        active: true,
        createdBy: req.user.name,
      },
    });

    res.status(201).json({
      key: formatKey(created),
      plaintextKey: rawSecret,
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const b = req.body || {};
    const data = {};
    if (b.name !== undefined) data.name = String(b.name).trim();
    if (b.active !== undefined) data.active = Boolean(b.active);
    if (b.scopes !== undefined) data.scopes = JSON.stringify(b.scopes);
    if (b.webhookUrl !== undefined) data.webhookUrl = String(b.webhookUrl).trim();
    if (b.webhookSecret) data.webhookSecretEncrypted = encryptSecret(b.webhookSecret);

    const updated = await prisma.apiKey.update({
      where: { id: req.params.id },
      data,
    });
    res.json({ key: formatKey(updated) });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    await prisma.apiKey.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

const express = require('express');
const prisma = require('../lib/prisma');
const { requireAuth, requirePerm } = require('../lib/auth');
const { encryptSecret } = require('../lib/secretBox');
const { sendDailyReportEmail } = require('../lib/scheduler');

const router = express.Router();

router.get('/', requireAuth, requirePerm('reports'), async (req, res, next) => {
  try {
    const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
    res.json({
      smtpHost: shop?.smtpHost || '',
      smtpPort: shop?.smtpPort || 587,
      smtpSecure: Boolean(shop?.smtpSecure),
      smtpUser: shop?.smtpUser || '',
      smtpFrom: shop?.smtpFrom || '',
      reportEmailTo: shop?.reportEmailTo || '',
      reportSchedule: shop?.reportSchedule || 'off',
      reportLastSentAt: shop?.reportLastSentAt || null,
      hasSmtpPass: Boolean(shop?.smtpPassEncrypted),
    });
  } catch (err) {
    next(err);
  }
});

router.put('/', requireAuth, requirePerm('reports'), async (req, res, next) => {
  try {
    const b = req.body || {};
    const data = {};
    for (const f of ['smtpHost', 'smtpPort', 'smtpSecure', 'smtpUser', 'smtpFrom', 'reportEmailTo', 'reportSchedule']) {
      if (b[f] !== undefined) data[f] = b[f];
    }
    if (b.smtpPass) {
      data.smtpPassEncrypted = encryptSecret(b.smtpPass);
    }
    const shop = await prisma.shopSettings.update({ where: { id: 1 }, data });
    res.json({
      smtpHost: shop.smtpHost,
      smtpPort: shop.smtpPort,
      smtpSecure: shop.smtpSecure,
      smtpUser: shop.smtpUser,
      smtpFrom: shop.smtpFrom,
      reportEmailTo: shop.reportEmailTo,
      reportSchedule: shop.reportSchedule,
      hasSmtpPass: Boolean(shop.smtpPassEncrypted),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/send-now', requireAuth, requirePerm('reports'), async (req, res, next) => {
  try {
    const result = await sendDailyReportEmail(true);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;

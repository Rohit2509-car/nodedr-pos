const nodemailer = require('nodemailer');
const prisma = require('./prisma');
const { decryptSecret } = require('./secretBox');

let schedulerTimer = null;

async function sendDailyReportEmail(force = false) {
  const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
  if (!shop) return { sent: false, reason: 'Shop settings not found' };
  if (!force && (shop.reportSchedule === 'off' || !shop.smtpHost || !shop.reportEmailTo)) {
    return { sent: false, reason: 'Scheduled email reporting disabled or unconfigured' };
  }
  if (!shop.smtpHost || !shop.reportEmailTo) {
    return { sent: false, reason: 'SMTP host and recipient email are required' };
  }

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const invoices = await prisma.invoice.findMany({
    where: { createdAt: { gte: startOfDay } },
  });
  const totalSales = invoices.reduce((s, i) => s + i.total, 0);
  const totalTax = invoices.reduce((s, i) => s + i.taxAmount, 0);

  const transporter = nodemailer.createTransport({
    host: shop.smtpHost,
    port: shop.smtpPort || 587,
    secure: Boolean(shop.smtpSecure),
    auth: shop.smtpUser
      ? {
          user: shop.smtpUser,
          pass: decryptSecret(shop.smtpPassEncrypted),
        }
      : undefined,
  });

  const sym = shop.currencySymbol || '₹';
  await transporter.sendMail({
    from: shop.smtpFrom || shop.smtpUser || 'pos@nodedr.local',
    to: shop.reportEmailTo,
    subject: `${shop.shopName} — Sales Summary (${startOfDay.toISOString().slice(0, 10)})`,
    text: [
      `${shop.shopName} Daily Summary`,
      `Invoices: ${invoices.length}`,
      `Total Revenue: ${sym}${totalSales.toFixed(2)}`,
      `Tax Collected: ${sym}${totalTax.toFixed(2)}`,
    ].join('\n'),
  });

  await prisma.shopSettings.update({
    where: { id: 1 },
    data: { reportLastSentAt: new Date() },
  });

  return { sent: true, invoiceCount: invoices.length, totalSales };
}

function startScheduler() {
  if (schedulerTimer) return;
  schedulerTimer = setInterval(async () => {
    try {
      const shop = await prisma.shopSettings.findUnique({ where: { id: 1 } });
      if (!shop || shop.reportSchedule === 'off') return;
      const now = Date.now();
      const last = shop.reportLastSentAt ? shop.reportLastSentAt.getTime() : 0;
      const intervalMs = shop.reportSchedule === 'weekly' ? 7 * 86400000 : 86400000;
      if (now - last >= intervalMs) {
        await sendDailyReportEmail(false).catch(() => {});
      }
    } catch {
      // ignore scheduler error
    }
  }, 60 * 60 * 1000);
  schedulerTimer.unref?.();
}

module.exports = {
  sendDailyReportEmail,
  startScheduler,
};

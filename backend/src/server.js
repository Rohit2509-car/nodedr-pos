require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');

const prisma = require('./lib/prisma');
const { startScheduler } = require('./lib/scheduler');
const { startSubmitter } = require('./lib/verifactu');
const { startSync } = require('./lib/sync');
const { ensureFirewallRules } = require('./lib/firewall');

const authRoutes = require('./routes/auth');
const settingsRoutes = require('./routes/settings');
const productsRoutes = require('./routes/products');
const customersRoutes = require('./routes/customers');
const invoicesRoutes = require('./routes/invoices');
const returnsRoutes = require('./routes/returns');
const paymentsRoutes = require('./routes/payments');
const printRoutes = require('./routes/print');
const shiftsRoutes = require('./routes/shifts');
const purchasingRoutes = require('./routes/purchasing');
const ordersRoutes = require('./routes/orders');
const reportsRoutes = require('./routes/reports');
const emailReportsRoutes = require('./routes/emailReports');
const warrantyRoutes = require('./routes/warranty');
const mastersRoutes = require('./routes/masters');
const displayRoutes = require('./routes/display');
const announcementsRoutes = require('./routes/announcements');
const signaturesRoutes = require('./routes/signatures');
const publicRoutes = require('./routes/public');
const apiKeysRoutes = require('./routes/apiKeys');
const { integrationsRouter, webhooksRouter } = require('./routes/integrations');
const { hubRouter, syncRouter } = require('./routes/hub');
const verifactuRoutes = require('./routes/verifactu');
const updateRoutes = require('./routes/update');
const externalRoutes = require('./routes/external');
const mcpHttp = require('./mcp/http');

const app = express();
const PORT = Number(process.env.PORT || 4000);
const TRUST_PROXY_HOPS = Number(process.env.TRUST_PROXY_HOPS ?? 1);

// 1. Trust proxy
app.set('trust proxy', TRUST_PROXY_HOPS);

// 2. Helmet
app.use(helmet({ contentSecurityPolicy: false }));

// 3. Compression
app.use(compression());

// 4. CORS (supports comma-separated FRONTEND_ORIGIN values)
const allowedOrigins = (
  process.env.FRONTEND_ORIGIN || 'http://localhost:3000,https://nodedr-pos.vercel.app'
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

// 5. Cookie parser
app.use(cookieParser());

// 6. JSON body parser (5mb for image/signature uploads, 1mb default + rawBody for webhooks)
app.use('/api/products', express.json({ limit: '5mb' }));
app.use('/api/settings/signature', express.json({ limit: '5mb' }));
app.use(
  express.json({
    limit: '1mb',
    verify: (req, res, buf) => {
      if (req.originalUrl && req.originalUrl.startsWith('/api/webhooks/')) {
        req.rawBody = buf;
      }
    },
  })
);

// 7. Global rate limit (300 req / 1 min per IP, skipping /api/webhooks/)
app.use(
  rateLimit({
    windowMs: 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (req) => req.originalUrl && req.originalUrl.startsWith('/api/webhooks/'),
    message: { error: 'Rate limit exceeded. Please slow down.' },
  })
);

// 8. Cache-Control: no-store
app.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// Root & Health endpoints
app.get('/', (req, res) => {
  res.json({
    ok: true,
    service: 'NodeDR POS Backend',
    version: '1.7.0',
    health: '/api/health',
  });
});

app.get('/api/health', async (req, res) => {
  try {
    await prisma.$queryRawUnsafe('SELECT 1');
    res.json({ ok: true, status: 'healthy', version: '1.7.0', timestamp: new Date().toISOString() });
  } catch (err) {
    res.status(503).json({ ok: false, status: 'unhealthy', error: err.message });
  }
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/products', productsRoutes);
app.use('/api/customers', customersRoutes);
app.use('/api/invoices', invoicesRoutes);
app.use('/api/returns', returnsRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/print', printRoutes);
app.use('/api/shifts', shiftsRoutes);
app.use('/api/purchasing', purchasingRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/email-reports', emailReportsRoutes);
app.use('/api/warranty', warrantyRoutes);
app.use('/api/masters', mastersRoutes);
app.use('/api/display', displayRoutes);
app.use('/api/announcements', announcementsRoutes);
app.use('/api/signatures', signaturesRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/api-keys', apiKeysRoutes);
app.use('/api/integrations', integrationsRouter);
app.use('/api/webhooks', webhooksRouter);
app.use('/api/hub', hubRouter);
app.use('/api/sync', syncRouter);
app.use('/api/verifactu', verifactuRoutes);
app.use('/api/update', updateRoutes);
app.use('/api/external', externalRoutes);

// MCP HTTP Endpoint
app.use('/mcp', mcpHttp);

// Central Error Handler
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) {
    console.error('[NodeDR POS Backend Error]', err);
  }
  res.status(status).json({
    error: err.message || 'Internal server error',
    ...(err.details ? { details: err.details } : {}),
  });
});

async function start() {
  await prisma.initDatabase();
  const server = app.listen(PORT, () => {
    console.log(`NodeDR POS backend v1.7.0 listening on http://localhost:${PORT}`);
    startScheduler();
    startSubmitter();
    startSync();
    ensureFirewallRules();
  });
  return server;
}

if (require.main === module) {
  start().catch((err) => {
    console.error('Failed to start NodeDR POS backend:', err);
    process.exit(1);
  });
}

module.exports = { app, start };

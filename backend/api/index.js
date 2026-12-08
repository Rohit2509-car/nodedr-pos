let cachedApp = null;
let cachedPrisma = null;

module.exports = async (req, res) => {
  try {
    if (!cachedPrisma) {
      cachedPrisma = require('../src/lib/prisma');
    }
    if (!cachedApp) {
      cachedApp = require('../src/server').app;
    }
    await cachedPrisma.initDatabase();
    return cachedApp(req, res);
  } catch (err) {
    console.error('[Vercel Backend Boot Error]', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({
        error: 'Backend initialization failed',
        message: err?.message || String(err),
        code: err?.code || null,
      })
    );
  }
};

const fs = require('fs');
const path = require('path');

if (!process.env.HOSTNAME) {
  process.env.HOSTNAME = '::';
}

const frontendDir = path.resolve(__dirname, '..');
const logDir = path.join(frontendDir, 'logs');

function logFatal(label, err) {
  try {
    fs.mkdirSync(logDir, { recursive: true });
    fs.appendFileSync(
      path.join(logDir, 'server-error.log'),
      `[${new Date().toISOString()}] ${label}: ${err?.stack || err}\n`
    );
  } catch {}
  console.error(label, err);
}

process.on('uncaughtException', (err) => {
  logFatal('uncaughtException', err);
  process.exit(1);
});

process.on('unhandledRejection', (err) => {
  logFatal('unhandledRejection', err);
});

const nested = path.join(frontendDir, '.next', 'standalone', 'frontend', 'server.js');
const direct = path.join(frontendDir, '.next', 'standalone', 'server.js');

const entry = fs.existsSync(nested) ? nested : direct;
if (!fs.existsSync(entry)) {
  console.error('Standalone server.js not found. Run "npm run build" first.');
  process.exit(1);
}
require(entry);

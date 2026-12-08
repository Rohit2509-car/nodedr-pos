const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

const isVercel = Boolean(process.env.VERCEL);
const defaultDb = isVercel ? 'file:/tmp/pos.db' : 'file:./data/pos.db';
const rawUrl =
  isVercel && (!process.env.DATABASE_URL || process.env.DATABASE_URL.startsWith('file:./'))
    ? '/tmp/pos.db'
    : (process.env.DATABASE_URL || defaultDb).replace(/^file:/, '');

const absDbPath = path.isAbsolute(rawUrl)
  ? rawUrl
  : path.resolve(__dirname, '../..', rawUrl);

function ensureSqliteSchema() {
  fs.mkdirSync(path.dirname(absDbPath), { recursive: true });
  const candidates = [
    path.resolve(__dirname, '../../prisma/init.sql'),
    path.join(process.cwd(), 'prisma/init.sql'),
  ];
  const initSqlPath = candidates.find((p) => fs.existsSync(p));
  if (!initSqlPath) return;

  const bootDb = new Database(absDbPath);
  try {
    const hasUser = bootDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='User'")
      .get();
    if (!hasUser) {
      const ddl = fs.readFileSync(initSqlPath, 'utf8');
      bootDb.exec(ddl);
    }
  } finally {
    bootDb.close();
  }
}

let prismaInstance = null;

function getPrisma() {
  if (!prismaInstance) {
    ensureSqliteSchema();
    const adapter = new PrismaBetterSqlite3({
      url: `file:${absDbPath}`,
    });
    prismaInstance = new PrismaClient({ adapter });
  }
  return prismaInstance;
}

let initPromise = null;

async function initDatabase() {
  const client = getPrisma();
  if (initPromise) return initPromise;
  initPromise = (async () => {
    await client.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
    await client.$executeRawUnsafe('PRAGMA synchronous = NORMAL;');
    await client.$executeRawUnsafe('PRAGMA busy_timeout = 5000;');
    await client.$executeRawUnsafe('PRAGMA temp_store = MEMORY;');

    await client.$executeRawUnsafe(`
      CREATE TRIGGER IF NOT EXISTS verifactu_no_delete
      BEFORE DELETE ON VerifactuRecord
      BEGIN
        SELECT RAISE(ABORT, 'VerifactuRecord is append-only and cannot be deleted');
      END;
    `);

    await client.$executeRawUnsafe(`
      CREATE TRIGGER IF NOT EXISTS verifactu_immutable_chain
      BEFORE UPDATE ON VerifactuRecord
      WHEN OLD.sequence != NEW.sequence
        OR OLD.invoiceId != NEW.invoiceId
        OR OLD.invoiceNumber != NEW.invoiceNumber
        OR OLD.totalAmount != NEW.totalAmount
        OR OLD.taxAmount != NEW.taxAmount
        OR OLD.hash != NEW.hash
        OR OLD.prevHash != NEW.prevHash
      BEGIN
        SELECT RAISE(ABORT, 'VerifactuRecord fiscal chain fields are immutable');
      END;
    `);
  })();
  return initPromise;
}

const prismaProxy = new Proxy(
  {},
  {
    get(_target, prop) {
      if (prop === 'initDatabase') return initDatabase;
      if (prop === 'dbFilePath') return absDbPath;
      const client = getPrisma();
      const value = client[prop];
      return typeof value === 'function' ? value.bind(client) : value;
    },
  }
);

module.exports = prismaProxy;

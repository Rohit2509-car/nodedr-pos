const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

const isVercel = Boolean(process.env.VERCEL);
const configuredUrl = process.env.DATABASE_URL || '';
const rawPath =
  isVercel && (!configuredUrl || configuredUrl.startsWith('file:./'))
    ? '/tmp/pos.db'
    : (configuredUrl || 'file:./data/pos.db').replace(/^file:/, '');

const absDbPath = path.isAbsolute(rawPath)
  ? rawPath
  : path.resolve(__dirname, '../..', rawPath);

fs.mkdirSync(path.dirname(absDbPath), { recursive: true });

function bootstrapSchemaIfNeeded() {
  const candidates = [
    path.resolve(__dirname, '../../prisma/init.sql'),
    path.join(process.cwd(), 'prisma/init.sql'),
    path.join(process.cwd(), 'backend/prisma/init.sql'),
  ];
  const initSqlPath = candidates.find((candidate) => fs.existsSync(candidate));
  if (!initSqlPath) return;

  const bootDb = new Database(absDbPath);
  try {
    const hasUserTable = bootDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='User'")
      .get();
    if (!hasUserTable) {
      const ddl = fs.readFileSync(initSqlPath, 'utf8');
      bootDb.exec(ddl);
    }
  } finally {
    bootDb.close();
  }
}

const adapter = new PrismaBetterSqlite3({
  url: `file:${absDbPath}`,
});

const prisma = new PrismaClient({ adapter });

let initPromise = null;

async function initDatabase() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      bootstrapSchemaIfNeeded();

      await prisma.$queryRawUnsafe('PRAGMA journal_mode = WAL;');
      await prisma.$executeRawUnsafe('PRAGMA synchronous = NORMAL;');
      await prisma.$executeRawUnsafe('PRAGMA busy_timeout = 5000;');
      await prisma.$executeRawUnsafe('PRAGMA temp_store = MEMORY;');

      // Protect VerifactuRecord hash-chained append-only ledger via SQLite triggers
      await prisma.$executeRawUnsafe(`
        CREATE TRIGGER IF NOT EXISTS verifactu_no_delete
        BEFORE DELETE ON VerifactuRecord
        BEGIN
          SELECT RAISE(ABORT, 'VerifactuRecord is append-only and cannot be deleted');
        END;
      `);

      await prisma.$executeRawUnsafe(`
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
    } catch (err) {
      initPromise = null;
      throw err;
    }
  })();

  return initPromise;
}

prisma.initDatabase = initDatabase;
prisma.dbFilePath = absDbPath;

module.exports = prisma;

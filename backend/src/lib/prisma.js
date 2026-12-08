const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');
const { PrismaBetterSqlite3 } = require('@prisma/adapter-better-sqlite3');

const rawUrl = process.env.DATABASE_URL || 'file:./data/pos.db';
const relPath = rawUrl.replace(/^file:/, '');
const absDbPath = path.isAbsolute(relPath)
  ? relPath
  : path.resolve(__dirname, '../..', relPath);

fs.mkdirSync(path.dirname(absDbPath), { recursive: true });

const adapter = new PrismaBetterSqlite3({
  url: `file:${absDbPath}`,
});

const prisma = new PrismaClient({ adapter });

let initialized = false;

async function initDatabase() {
  if (initialized) return;
  initialized = true;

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
}

prisma.initDatabase = initDatabase;
prisma.dbFilePath = absDbPath;

module.exports = prisma;

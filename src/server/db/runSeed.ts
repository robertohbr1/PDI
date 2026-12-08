import { backupBeforeMigration } from './backup.js';
import { openDatabase, resolveDefaultDbPath } from './connection.js';
import { initializeDatabase } from './schema.js';
import { seedIfEmpty } from './seed.js';
import { seedCatalogIfEmpty } from './seedCatalog.js';
import { seedV7IfEmpty } from './seedV7.js';

const dbPath = resolveDefaultDbPath();
const backupPath = backupBeforeMigration(dbPath);
const db = openDatabase(dbPath);
try {
  initializeDatabase(db);
  const seeded = seedIfEmpty(db);
  const catalogSeeded = seedCatalogIfEmpty(db);
  const v7Seeded = seedV7IfEmpty(db);
  console.log(
    JSON.stringify({
      level: 'info',
      event: 'seed_completed',
      dbPath,
      backupPath,
      seeded,
      catalogSeeded,
      v7Seeded,
    }),
  );
} finally {
  db.close();
}

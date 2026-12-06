import { backupBeforeMigration } from './backup.js';
import { openDatabase, resolveDefaultDbPath } from './connection.js';
import { initializeDatabase } from './schema.js';
import { seedIfEmpty } from './seed.js';
import { seedCatalogIfEmpty } from './seedCatalog.js';

const dbPath = resolveDefaultDbPath();
const backupPath = backupBeforeMigration(dbPath);
const db = openDatabase(dbPath);
try {
  initializeDatabase(db);
  const seeded = seedIfEmpty(db);
  const catalogSeeded = seedCatalogIfEmpty(db);
  console.log(
    JSON.stringify({
      level: 'info',
      event: 'seed_completed',
      dbPath,
      backupPath,
      seeded,
      catalogSeeded,
    }),
  );
} finally {
  db.close();
}

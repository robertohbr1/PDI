import path from 'node:path';
import { createApp } from './app.js';
import { backupBeforeMigration } from './db/backup.js';
import { openDatabase, resolveDefaultDbPath } from './db/connection.js';
import { initializeDatabase } from './db/schema.js';
import { seedIfEmpty } from './db/seed.js';
import { seedCatalogIfEmpty } from './db/seedCatalog.js';
import { seedV7IfEmpty } from './db/seedV7.js';
import { NotificationService } from './services/notificationService.js';

const dbPath = resolveDefaultDbPath();
const backupPath = backupBeforeMigration(dbPath);
if (backupPath) {
  console.log(
    JSON.stringify({
      level: 'info',
      event: 'database_backup_created',
      backupPath,
    }),
  );
}

const db = openDatabase(dbPath);
initializeDatabase(db);
const seeded = seedIfEmpty(db);
const catalogSeeded = seedCatalogIfEmpty(db);
const v7Seeded = seedV7IfEmpty(db);

const notificationService = new NotificationService(db);
const initialSweep = notificationService.runDeadlineSweep();
const sweepTimer = setInterval(() => {
  try {
    notificationService.runDeadlineSweep();
  } catch (error) {
    console.error(
      JSON.stringify({
        level: 'error',
        event: 'notification_sweep_failed',
        message: error instanceof Error ? error.message : 'Unknown error',
      }),
    );
  }
}, 3_600_000);
sweepTimer.unref();

const staticDir = path.resolve(process.cwd(), 'dist', 'client');
const app = createApp(db, { staticDir });
const port = Number(process.env.PORT ?? 3001);

const server = app.listen(port, () => {
  console.log(
    JSON.stringify({
      level: 'info',
      event: 'server_started',
      port,
      dbPath,
      seeded,
      catalogSeeded,
      v7Seeded,
      initialNotificationsCreated: initialSweep.createdCount,
    }),
  );
});

function shutdown(signal: string): void {
  console.log(JSON.stringify({ level: 'info', event: 'server_stopping', signal }));
  clearInterval(sweepTimer);
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

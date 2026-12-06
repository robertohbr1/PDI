import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function resolveDefaultDbPath(): string {
  return process.env.PDI_DB_PATH || path.resolve(process.cwd(), 'data', 'pdi.sqlite');
}

export function openDatabase(dbPath: string = resolveDefaultDbPath()): DatabaseSync {
  const isMemory = dbPath === ':memory:' || dbPath.startsWith('file::memory:');
  if (!isMemory) {
    const parentDir = path.dirname(dbPath);
    fs.mkdirSync(parentDir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (!isMemory) {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  return db;
}

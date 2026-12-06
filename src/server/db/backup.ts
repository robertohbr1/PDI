import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { CURRENT_SCHEMA_VERSION } from './migrations.js';

/**
 * Cria cópia de segurança do arquivo SQLite antes de aplicar migrações estruturais.
 * Retorna o caminho do backup, ou null quando não há o que copiar.
 */
export function backupBeforeMigration(dbPath: string, now: Date = new Date()): string | null {
  if (dbPath === ':memory:' || !fs.existsSync(dbPath)) {
    return null;
  }

  const probe = new DatabaseSync(dbPath, { readOnly: true });
  let version: number;
  let hasTables: boolean;
  try {
    version = (probe.prepare('PRAGMA user_version').get() as { user_version: number }).user_version;
    const tableRow = probe
      .prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name = 'pdis'")
      .get() as { count: number };
    hasTables = tableRow.count > 0;
  } finally {
    probe.close();
  }

  if (!hasTables || version >= CURRENT_SCHEMA_VERSION) {
    return null;
  }

  const stamp = now.toISOString().replaceAll(/[:.]/g, '-');
  const backupPath = path.join(path.dirname(dbPath), `pdi.backup-v${version}-${stamp}.sqlite`);
  fs.copyFileSync(dbPath, backupPath);
  // Em modo WAL, páginas recentes podem estar apenas no arquivo -wal (ex.: processo encerrado à força).
  for (const suffix of ['-wal', '-shm']) {
    if (fs.existsSync(`${dbPath}${suffix}`)) {
      fs.copyFileSync(`${dbPath}${suffix}`, `${backupPath}${suffix}`);
    }
  }
  return backupPath;
}

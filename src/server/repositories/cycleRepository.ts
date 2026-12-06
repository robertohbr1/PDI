import type { DatabaseSync } from 'node:sqlite';
import type { CreateCycleInput, UpdateCycleInput } from '../../shared/schemas.js';
import type { Cycle, CycleStatus } from '../../shared/types.js';

interface CycleRow {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  status: CycleStatus;
  description: string;
  pdi_count: number;
  created_at: string;
  updated_at: string;
}

function mapCycleRow(row: CycleRow): Cycle {
  return {
    id: row.id,
    name: row.name,
    startDate: row.start_date,
    endDate: row.end_date,
    status: row.status,
    description: row.description,
    pdiCount: row.pdi_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class CycleRepository {
  constructor(private readonly db: DatabaseSync) {}

  list(): Cycle[] {
    const rows = this.db
      .prepare(`
        SELECT
          c.*,
          COUNT(p.id) AS pdi_count
        FROM cycles c
        LEFT JOIN pdis p ON p.cycle_id = c.id
        GROUP BY c.id
        ORDER BY c.start_date DESC, c.id DESC
      `)
      .all() as unknown as CycleRow[];

    return rows.map(mapCycleRow);
  }

  getById(id: number): Cycle | null {
    const row = this.db
      .prepare(`
        SELECT
          c.*,
          COUNT(p.id) AS pdi_count
        FROM cycles c
        LEFT JOIN pdis p ON p.cycle_id = c.id
        WHERE c.id = ?
        GROUP BY c.id
      `)
      .get(id) as unknown as CycleRow | undefined;

    return row ? mapCycleRow(row) : null;
  }

  create(input: CreateCycleInput): Cycle {
    const nowIso = new Date().toISOString();
    const result = this.db
      .prepare(`
        INSERT INTO cycles (name, start_date, end_date, status, description, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.name,
        input.startDate,
        input.endDate,
        input.status,
        input.description,
        nowIso,
        nowIso,
      );

    const created = this.getById(Number(result.lastInsertRowid));
    if (!created) {
      throw new Error('Falha ao recuperar ciclo recém-criado');
    }
    return created;
  }

  update(id: number, input: UpdateCycleInput): Cycle | null {
    const existing = this.getById(id);
    if (!existing) {
      return null;
    }

    const nextStart = input.startDate ?? existing.startDate;
    const nextEnd = input.endDate ?? existing.endDate;
    if (nextEnd < nextStart) {
      throw new Error('CYCLE_DATE_RANGE_INVALID');
    }

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE cycles
        SET name = ?, start_date = ?, end_date = ?, status = ?, description = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.name ?? existing.name,
        nextStart,
        nextEnd,
        input.status ?? existing.status,
        input.description ?? existing.description,
        nowIso,
        id,
      );

    return this.getById(id);
  }

  remove(id: number): boolean {
    const result = this.db.prepare('DELETE FROM cycles WHERE id = ?').run(id);
    return Number(result.changes) > 0;
  }
}

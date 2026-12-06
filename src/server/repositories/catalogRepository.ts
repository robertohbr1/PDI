import type { DatabaseSync } from 'node:sqlite';
import type {
  CreateCareerTrackInput,
  CreateCompetencyInput,
  CreateJobPositionInput,
  SetPositionCompetenciesInput,
  UpdateCareerTrackInput,
  UpdateCompetencyInput,
  UpdateJobPositionInput,
} from '../../shared/catalogSchemas.js';
import type {
  CareerTrack,
  Competency,
  JobPosition,
  PositionCompetency,
} from '../../shared/catalogTypes.js';
import type { CompetencyCategory } from '../../shared/types.js';

interface TrackRow {
  id: number;
  name: string;
  department: string;
  description: string;
  position_count: number;
  created_at: string;
  updated_at: string;
}

interface PositionRow {
  id: number;
  name: string;
  department: string;
  track_id: number | null;
  track_name: string | null;
  level_order: number;
  is_critical: number;
  description: string;
  employee_count: number;
  created_at: string;
  updated_at: string;
}

interface PositionCompetencyRow {
  position_id: number;
  competency_id: number;
  competency_name: string;
  category: CompetencyCategory;
  expected_level: number;
}

interface CompetencyRow {
  id: number;
  name: string;
  category: CompetencyCategory;
  description: string;
  position_count: number;
  created_at: string;
  updated_at: string;
}

export class CatalogRepository {
  constructor(private readonly db: DatabaseSync) {}

  listTracks(): CareerTrack[] {
    const rows = this.db
      .prepare(`
        SELECT ct.*, COUNT(jp.id) AS position_count
        FROM career_tracks ct
        LEFT JOIN job_positions jp ON jp.track_id = ct.id
        GROUP BY ct.id
        ORDER BY ct.department ASC, ct.name ASC
      `)
      .all() as unknown as TrackRow[];

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      department: row.department,
      description: row.description,
      positionCount: row.position_count,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  createTrack(input: CreateCareerTrackInput): CareerTrack {
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO career_tracks (name, department, description, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
      `)
      .run(input.name, input.department, input.description, nowIso, nowIso);
    const id = Number(res.lastInsertRowid);
    return this.listTracks().find((t) => t.id === id)!;
  }

  updateTrack(id: number, input: UpdateCareerTrackInput): CareerTrack | null {
    const existing = this.listTracks().find((t) => t.id === id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE career_tracks
        SET name = ?, department = ?, description = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.name ?? existing.name,
        input.department ?? existing.department,
        input.description ?? existing.description,
        nowIso,
        id,
      );
    return this.listTracks().find((t) => t.id === id) ?? null;
  }

  removeTrack(id: number): boolean {
    const res = this.db.prepare('DELETE FROM career_tracks WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  listPositions(): JobPosition[] {
    const rows = this.db
      .prepare(`
        SELECT
          jp.*,
          ct.name AS track_name,
          COUNT(e.id) AS employee_count
        FROM job_positions jp
        LEFT JOIN career_tracks ct ON ct.id = jp.track_id
        LEFT JOIN employees e ON e.position_id = jp.id
        GROUP BY jp.id
        ORDER BY jp.department ASC, jp.level_order ASC, jp.name ASC
      `)
      .all() as unknown as PositionRow[];

    const compRows = this.db
      .prepare(`
        SELECT
          pc.position_id,
          pc.competency_id,
          c.name AS competency_name,
          c.category AS category,
          pc.expected_level
        FROM position_competencies pc
        INNER JOIN competencies c ON c.id = pc.competency_id
        ORDER BY pc.expected_level DESC, c.name ASC
      `)
      .all() as unknown as PositionCompetencyRow[];

    const byPos = new Map<number, PositionCompetency[]>();
    for (const r of compRows) {
      const list = byPos.get(r.position_id) ?? [];
      list.push({
        positionId: r.position_id,
        competencyId: r.competency_id,
        competencyName: r.competency_name,
        category: r.category,
        expectedLevel: r.expected_level,
      });
      byPos.set(r.position_id, list);
    }

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      department: row.department,
      trackId: row.track_id ?? null,
      trackName: row.track_name ?? null,
      levelOrder: row.level_order,
      isCritical: row.is_critical === 1,
      description: row.description,
      competencies: byPos.get(row.id) ?? [],
      employeeCount: row.employee_count,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  getPositionById(id: number): JobPosition | null {
    return this.listPositions().find((p) => p.id === id) ?? null;
  }

  createPosition(input: CreateJobPositionInput): JobPosition {
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO job_positions (name, department, track_id, level_order, is_critical, description, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.name,
        input.department,
        input.trackId ?? null,
        input.levelOrder,
        input.isCritical ? 1 : 0,
        input.description,
        nowIso,
        nowIso,
      );
    return this.getPositionById(Number(res.lastInsertRowid))!;
  }

  updatePosition(id: number, input: UpdateJobPositionInput): JobPosition | null {
    const existing = this.getPositionById(id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE job_positions
        SET name = ?, department = ?, track_id = ?, level_order = ?, is_critical = ?, description = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.name ?? existing.name,
        input.department ?? existing.department,
        input.trackId !== undefined ? input.trackId : existing.trackId,
        input.levelOrder ?? existing.levelOrder,
        (input.isCritical ?? existing.isCritical) ? 1 : 0,
        input.description ?? existing.description,
        nowIso,
        id,
      );
    return this.getPositionById(id);
  }

  removePosition(id: number): boolean {
    const res = this.db.prepare('DELETE FROM job_positions WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  setPositionCompetencies(
    positionId: number,
    input: SetPositionCompetenciesInput,
  ): JobPosition | null {
    const existing = this.getPositionById(positionId);
    if (!existing) return null;

    dbTransaction(this.db, () => {
      this.db
        .prepare('DELETE FROM position_competencies WHERE position_id = ?')
        .run(positionId);
      const insert = this.db.prepare(`
        INSERT INTO position_competencies (position_id, competency_id, expected_level)
        VALUES (?, ?, ?)
      `);
      for (const item of input.items) {
        insert.run(positionId, item.competencyId, item.expectedLevel);
      }
    });

    return this.getPositionById(positionId);
  }

  listCompetencies(): Competency[] {
    const rows = this.db
      .prepare(`
        SELECT c.*, COUNT(pc.position_id) AS position_count
        FROM competencies c
        LEFT JOIN position_competencies pc ON pc.competency_id = c.id
        GROUP BY c.id
        ORDER BY c.category ASC, c.name ASC
      `)
      .all() as unknown as CompetencyRow[];

    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      description: row.description,
      positionCount: row.position_count,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  createCompetency(input: CreateCompetencyInput): Competency {
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO competencies (name, category, description, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
      `)
      .run(input.name, input.category, input.description, nowIso, nowIso);
    const id = Number(res.lastInsertRowid);
    return this.listCompetencies().find((c) => c.id === id)!;
  }

  updateCompetency(id: number, input: UpdateCompetencyInput): Competency | null {
    const existing = this.listCompetencies().find((c) => c.id === id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE competencies
        SET name = ?, category = ?, description = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.name ?? existing.name,
        input.category ?? existing.category,
        input.description ?? existing.description,
        nowIso,
        id,
      );
    return this.listCompetencies().find((c) => c.id === id) ?? null;
  }

  removeCompetency(id: number): boolean {
    const res = this.db.prepare('DELETE FROM competencies WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }
}

function dbTransaction(db: DatabaseSync, fn: () => void): void {
  db.exec('BEGIN');
  try {
    fn();
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

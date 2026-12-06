import type { DatabaseSync } from 'node:sqlite';
import { resolveEffectiveLevel } from '../../shared/competencyGap.js';
import { computeCompetencyEvolutionDelta } from '../../shared/growthRules.js';
import type {
  CreateStrategicOkrInput,
  UpdateStrategicOkrInput,
} from '../../shared/growthSchemas.js';
import type {
  CompetencyCycleSnapshot,
  CompetencyEvolutionItem,
  EmployeeCompetencyEvolution,
  OkrStatus,
  StrategicOkr,
} from '../../shared/growthTypes.js';
import type { CompetencyCategory } from '../../shared/types.js';
import { HttpError } from '../middleware/errorHandler.js';
import { EmployeeRepository } from './employeeRepository.js';

interface OkrRow {
  id: number;
  cycle_id: number;
  cycle_name: string;
  department: string;
  title: string;
  key_results: string;
  owner_name: string;
  progress: number;
  status: OkrStatus;
  linked_objectives_count: number;
  created_at: string;
  updated_at: string;
}

function mapOkrRow(row: OkrRow): StrategicOkr {
  return {
    id: row.id,
    cycleId: row.cycle_id,
    cycleName: row.cycle_name,
    department: row.department,
    title: row.title,
    keyResults: row.key_results,
    ownerName: row.owner_name,
    progress: row.progress,
    status: row.status,
    linkedObjectivesCount: row.linked_objectives_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class GrowthRepository {
  private readonly employees: EmployeeRepository;

  constructor(private readonly db: DatabaseSync) {
    this.employees = new EmployeeRepository(db);
  }

  getEmployeeCompetencyEvolution(
    employeeId: number,
  ): EmployeeCompetencyEvolution | null {
    const employee = this.employees.getById(employeeId);
    if (!employee) {
      return null;
    }

    const expectedMap = new Map<number, number>();
    if (employee.positionId !== null) {
      const expectedRows = this.db
        .prepare(
          'SELECT competency_id, expected_level FROM position_competencies WHERE position_id = ?',
        )
        .all(employee.positionId) as unknown as Array<{
        competency_id: number;
        expected_level: number;
      }>;
      for (const r of expectedRows) {
        expectedMap.set(r.competency_id, r.expected_level);
      }
    }

    const rows = this.db
      .prepare(`
        SELECT
          h.competency_id,
          comp.name AS competency_name,
          comp.category AS category,
          h.cycle_id,
          c.name AS cycle_name,
          c.start_date AS cycle_start_date,
          h.self_level,
          h.manager_level,
          h.recorded_at
        FROM employee_competency_history h
        INNER JOIN competencies comp ON comp.id = h.competency_id
        INNER JOIN cycles c ON c.id = h.cycle_id
        WHERE h.employee_id = ?
        ORDER BY comp.name ASC, c.start_date ASC, c.id ASC
      `)
      .all(employeeId) as unknown as Array<{
      competency_id: number;
      competency_name: string;
      category: CompetencyCategory;
      cycle_id: number;
      cycle_name: string;
      cycle_start_date: string;
      self_level: number | null;
      manager_level: number | null;
      recorded_at: string;
    }>;

    const grouped = new Map<
      number,
      {
        competencyId: number;
        competencyName: string;
        category: CompetencyCategory;
        snapshots: CompetencyCycleSnapshot[];
      }
    >();

    for (const r of rows) {
      const entry = grouped.get(r.competency_id) ?? {
        competencyId: r.competency_id,
        competencyName: r.competency_name,
        category: r.category,
        snapshots: [],
      };
      entry.snapshots.push({
        cycleId: r.cycle_id,
        cycleName: r.cycle_name,
        cycleStartDate: r.cycle_start_date,
        selfLevel: r.self_level,
        managerLevel: r.manager_level,
        effectiveLevel: resolveEffectiveLevel(r.self_level, r.manager_level),
        recordedAt: r.recorded_at,
      });
      grouped.set(r.competency_id, entry);
    }

    const items: CompetencyEvolutionItem[] = Array.from(grouped.values()).map(
      (group) => {
        const delta = computeCompetencyEvolutionDelta(group.snapshots);
        return {
          competencyId: group.competencyId,
          competencyName: group.competencyName,
          category: group.category,
          expectedLevel: expectedMap.get(group.competencyId) ?? null,
          snapshots: group.snapshots,
          latestLevel: delta.latestLevel,
          deltaFromFirst: delta.deltaFromFirst,
        };
      },
    );

    return {
      employeeId: employee.id,
      employeeName: employee.name,
      items,
    };
  }

  listOkrs(filters?: { cycleId?: number; department?: string }): StrategicOkr[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters?.cycleId) {
      conditions.push('o.cycle_id = ?');
      params.push(filters.cycleId);
    }
    if (filters?.department) {
      conditions.push('o.department = ?');
      params.push(filters.department);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT
          o.*,
          c.name AS cycle_name,
          COUNT(po.id) AS linked_objectives_count
        FROM strategic_okrs o
        INNER JOIN cycles c ON c.id = o.cycle_id
        LEFT JOIN pdi_objectives po ON po.okr_id = o.id
        ${whereClause}
        GROUP BY o.id
        ORDER BY o.department ASC, o.title ASC
      `)
      .all(...params) as unknown as OkrRow[];

    return rows.map(mapOkrRow);
  }

  getOkrById(id: number): StrategicOkr | null {
    const row = this.db
      .prepare(`
        SELECT
          o.*,
          c.name AS cycle_name,
          COUNT(po.id) AS linked_objectives_count
        FROM strategic_okrs o
        INNER JOIN cycles c ON c.id = o.cycle_id
        LEFT JOIN pdi_objectives po ON po.okr_id = o.id
        WHERE o.id = ?
        GROUP BY o.id
      `)
      .get(id) as unknown as OkrRow | undefined;

    return row ? mapOkrRow(row) : null;
  }

  createOkr(input: CreateStrategicOkrInput): StrategicOkr {
    const cycleExists = this.db
      .prepare('SELECT id FROM cycles WHERE id = ?')
      .get(input.cycleId);
    if (!cycleExists) {
      throw new HttpError(404, 'CYCLE_NOT_FOUND', 'Ciclo não encontrado.');
    }

    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO strategic_okrs (
          cycle_id, department, title, key_results, owner_name, progress, status, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.cycleId,
        input.department,
        input.title,
        input.keyResults,
        input.ownerName,
        input.progress,
        input.status,
        nowIso,
        nowIso,
      );

    return this.getOkrById(Number(res.lastInsertRowid))!;
  }

  updateOkr(id: number, input: UpdateStrategicOkrInput): StrategicOkr | null {
    const existing = this.getOkrById(id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE strategic_okrs
        SET cycle_id = ?, department = ?, title = ?, key_results = ?, owner_name = ?, progress = ?, status = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.cycleId ?? existing.cycleId,
        input.department ?? existing.department,
        input.title ?? existing.title,
        input.keyResults ?? existing.keyResults,
        input.ownerName ?? existing.ownerName,
        input.progress ?? existing.progress,
        input.status ?? existing.status,
        nowIso,
        id,
      );

    return this.getOkrById(id);
  }

  removeOkr(id: number): boolean {
    const res = this.db
      .prepare('DELETE FROM strategic_okrs WHERE id = ?')
      .run(id);
    return Number(res.changes) > 0;
  }
}

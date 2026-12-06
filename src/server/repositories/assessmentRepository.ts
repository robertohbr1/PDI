import type { DatabaseSync } from 'node:sqlite';
import type { SaveAssessmentLevelInput } from '../../shared/catalogSchemas.js';
import type {
  DepartmentGapSummary,
  EmployeeCompetencyAssessment,
  EmployeeGapProfile,
} from '../../shared/catalogTypes.js';
import {
  aggregateDepartmentCompetencyGaps,
  computeCompetencyGap,
  extractTopGaps,
  resolveEffectiveLevel,
  type RawDepartmentAssessmentEntry,
} from '../../shared/competencyGap.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import type { CompetencyCategory } from '../../shared/types.js';
import { EmployeeRepository } from './employeeRepository.js';

interface MatrixRow {
  competency_id: number;
  competency_name: string;
  category: CompetencyCategory;
  expected_level: number | null;
  self_level: number | null;
  manager_level: number | null;
  self_assessed_at: string | null;
  manager_assessed_at: string | null;
}

export class AssessmentRepository {
  private readonly employees: EmployeeRepository;

  constructor(private readonly db: DatabaseSync) {
    this.employees = new EmployeeRepository(db);
  }

  getEmployeeGapProfile(employeeId: number): EmployeeGapProfile | null {
    const employee = this.employees.getById(employeeId);
    if (!employee) {
      return null;
    }

    const rows = this.db
      .prepare(`
        SELECT
          c.id AS competency_id,
          c.name AS competency_name,
          c.category AS category,
          pc.expected_level AS expected_level,
          eca.self_level AS self_level,
          eca.manager_level AS manager_level,
          eca.self_assessed_at AS self_assessed_at,
          eca.manager_assessed_at AS manager_assessed_at
        FROM competencies c
        LEFT JOIN position_competencies pc
          ON pc.competency_id = c.id AND pc.position_id = ?
        LEFT JOIN employee_competency_assessments eca
          ON eca.competency_id = c.id AND eca.employee_id = ?
        WHERE pc.expected_level IS NOT NULL
           OR eca.self_level IS NOT NULL
           OR eca.manager_level IS NOT NULL
        ORDER BY
          CASE WHEN pc.expected_level IS NOT NULL THEN 0 ELSE 1 END,
          c.name ASC
      `)
      .all(employee.positionId ?? -1, employeeId) as unknown as MatrixRow[];

    const items: EmployeeCompetencyAssessment[] = rows.map((row) => {
      const { effectiveLevel, gap } = computeCompetencyGap(
        row.expected_level,
        row.self_level,
        row.manager_level,
      );
      return {
        employeeId,
        competencyId: row.competency_id,
        competencyName: row.competency_name,
        category: row.category,
        expectedLevel: row.expected_level,
        selfLevel: row.self_level,
        managerLevel: row.manager_level,
        effectiveLevel,
        gap,
        selfAssessedAt: row.self_assessed_at,
        managerAssessedAt: row.manager_assessed_at,
      };
    });

    const withExpected = items.filter((item) => item.gap !== null);
    const averageGap =
      withExpected.length === 0
        ? 0
        : Number(
            (
              withExpected.reduce((acc, item) => acc + (item.gap ?? 0), 0) /
              withExpected.length
            ).toFixed(2),
          );

    return {
      employeeId: employee.id,
      employeeName: employee.name,
      department: employee.department,
      positionId: employee.positionId,
      positionName: employee.positionName,
      items,
      topGaps: extractTopGaps(items, 3),
      averageGap,
    };
  }

  saveAssessmentLevel(
    employeeId: number,
    mode: 'self' | 'manager',
    input: SaveAssessmentLevelInput,
    referenceDate: string = getTodayIsoDate(),
  ): EmployeeGapProfile | null {
    const employee = this.employees.getById(employeeId);
    if (!employee) {
      return null;
    }

    const compExists = this.db
      .prepare('SELECT id FROM competencies WHERE id = ?')
      .get(input.competencyId);
    if (!compExists) {
      return null;
    }

    if (mode === 'self') {
      this.db
        .prepare(`
          INSERT INTO employee_competency_assessments
            (employee_id, competency_id, self_level, self_assessed_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(employee_id, competency_id) DO UPDATE SET
            self_level = excluded.self_level,
            self_assessed_at = excluded.self_assessed_at
        `)
        .run(employeeId, input.competencyId, input.level, referenceDate);
    } else {
      this.db
        .prepare(`
          INSERT INTO employee_competency_assessments
            (employee_id, competency_id, manager_level, manager_assessed_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(employee_id, competency_id) DO UPDATE SET
            manager_level = excluded.manager_level,
            manager_assessed_at = excluded.manager_assessed_at
        `)
        .run(employeeId, input.competencyId, input.level, referenceDate);
    }

    // Registra snapshot longitudinal no ciclo ativo (ou ciclo mais recente)
    const activeCycle =
      (this.db
        .prepare("SELECT id FROM cycles WHERE status = 'active' ORDER BY id ASC LIMIT 1")
        .get() as { id: number } | undefined) ??
      (this.db
        .prepare('SELECT id FROM cycles ORDER BY start_date DESC, id DESC LIMIT 1')
        .get() as { id: number } | undefined);

    if (activeCycle) {
      if (mode === 'self') {
        this.db
          .prepare(`
            INSERT INTO employee_competency_history
              (employee_id, competency_id, cycle_id, self_level, recorded_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(employee_id, competency_id, cycle_id) DO UPDATE SET
              self_level = excluded.self_level,
              recorded_at = excluded.recorded_at
          `)
          .run(employeeId, input.competencyId, activeCycle.id, input.level, referenceDate);
      } else {
        this.db
          .prepare(`
            INSERT INTO employee_competency_history
              (employee_id, competency_id, cycle_id, manager_level, recorded_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(employee_id, competency_id, cycle_id) DO UPDATE SET
              manager_level = excluded.manager_level,
              recorded_at = excluded.recorded_at
          `)
          .run(employeeId, input.competencyId, activeCycle.id, input.level, referenceDate);
      }
    }

    return this.getEmployeeGapProfile(employeeId);
  }

  clearAssessmentLevel(
    employeeId: number,
    competencyId: number,
    scope: 'self' | 'manager' | 'all' = 'all',
  ): EmployeeGapProfile | null {
    const employee = this.employees.getById(employeeId);
    if (!employee) {
      return null;
    }

    if (scope === 'all') {
      this.db
        .prepare(
          'DELETE FROM employee_competency_assessments WHERE employee_id = ? AND competency_id = ?',
        )
        .run(employeeId, competencyId);
    } else if (scope === 'self') {
      this.db
        .prepare(
          'UPDATE employee_competency_assessments SET self_level = NULL, self_assessed_at = NULL WHERE employee_id = ? AND competency_id = ?',
        )
        .run(employeeId, competencyId);
      this.db
        .prepare(
          'DELETE FROM employee_competency_assessments WHERE employee_id = ? AND competency_id = ? AND self_level IS NULL AND manager_level IS NULL',
        )
        .run(employeeId, competencyId);
    } else {
      this.db
        .prepare(
          'UPDATE employee_competency_assessments SET manager_level = NULL, manager_assessed_at = NULL WHERE employee_id = ? AND competency_id = ?',
        )
        .run(employeeId, competencyId);
      this.db
        .prepare(
          'DELETE FROM employee_competency_assessments WHERE employee_id = ? AND competency_id = ? AND self_level IS NULL AND manager_level IS NULL',
        )
        .run(employeeId, competencyId);
    }

    return this.getEmployeeGapProfile(employeeId);
  }

  getDepartmentGapMap(department?: string): DepartmentGapSummary[] {
    const params: string[] = [];
    let whereClause = 'WHERE e.active = 1 AND e.position_id IS NOT NULL';
    if (department) {
      whereClause += ' AND e.department = ?';
      params.push(department);
    }

    const rows = this.db
      .prepare(`
        SELECT
          e.id AS employee_id,
          e.department AS department,
          c.id AS competency_id,
          c.name AS competency_name,
          c.category AS category,
          pc.expected_level AS expected_level,
          eca.self_level AS self_level,
          eca.manager_level AS manager_level
        FROM employees e
        INNER JOIN position_competencies pc ON pc.position_id = e.position_id
        INNER JOIN competencies c ON c.id = pc.competency_id
        LEFT JOIN employee_competency_assessments eca
          ON eca.employee_id = e.id AND eca.competency_id = c.id
        ${whereClause}
      `)
      .all(...params) as unknown as Array<{
      employee_id: number;
      department: string;
      competency_id: number;
      competency_name: string;
      category: CompetencyCategory;
      expected_level: number;
      self_level: number | null;
      manager_level: number | null;
    }>;

    const empCountByDept = new Map<string, Set<number>>();
    const entries: RawDepartmentAssessmentEntry[] = [];

    for (const r of rows) {
      const empSet = empCountByDept.get(r.department) ?? new Set<number>();
      empSet.add(r.employee_id);
      empCountByDept.set(r.department, empSet);

      entries.push({
        department: r.department,
        competencyId: r.competency_id,
        competencyName: r.competency_name,
        category: r.category,
        expectedLevel: r.expected_level,
        effectiveLevel: resolveEffectiveLevel(r.self_level, r.manager_level),
      });
    }

    const aggregated = aggregateDepartmentCompetencyGaps(entries);
    return Array.from(aggregated.entries())
      .map(([dept, cells]) => {
        const avgGap =
          cells.length === 0
            ? 0
            : Number(
                (cells.reduce((acc, c) => acc + c.averageGap, 0) / cells.length).toFixed(
                  2,
                ),
              );
        return {
          department: dept,
          employeeCount: empCountByDept.get(dept)?.size ?? 0,
          averageGap: avgGap,
          competencies: cells,
        };
      })
      .sort((a, b) => b.averageGap - a.averageGap);
  }
}

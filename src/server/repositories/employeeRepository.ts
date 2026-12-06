import type { DatabaseSync } from 'node:sqlite';
import type {
  CreateEmployeeInput,
  UpdateEmployeeInput,
} from '../../shared/schemas.js';
import type { Employee } from '../../shared/types.js';

interface EmployeeRow {
  id: number;
  name: string;
  email: string;
  role: string;
  department: string;
  manager_name: string;
  hire_date: string;
  active: number;
  position_id: number | null;
  position_name: string | null;
  is_mentor: number;
  mentor_expertise: string;
  max_mentees: number;
  pdi_count: number;
  created_at: string;
  updated_at: string;
}

function mapEmployeeRow(row: EmployeeRow): Employee {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    department: row.department,
    managerName: row.manager_name,
    hireDate: row.hire_date,
    active: row.active === 1,
    positionId: row.position_id ?? null,
    positionName: row.position_name ?? null,
    isMentor: row.is_mentor === 1,
    mentorExpertise: row.mentor_expertise ?? '',
    maxMentees: row.max_mentees ?? 3,
    pdiCount: row.pdi_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class EmployeeRepository {
  constructor(private readonly db: DatabaseSync) {}

  list(filters?: { search?: string; department?: string; activeOnly?: boolean }): Employee[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters?.search) {
      const term = `%${filters.search.trim()}%`;
      conditions.push('(e.name LIKE ? OR e.email LIKE ? OR e.role LIKE ?)');
      params.push(term, term, term);
    }

    if (filters?.department) {
      conditions.push('e.department = ?');
      params.push(filters.department);
    }

    if (filters?.activeOnly) {
      conditions.push('e.active = 1');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const stmt = this.db.prepare(`
      SELECT
        e.*,
        jp.name AS position_name,
        COUNT(p.id) AS pdi_count
      FROM employees e
      LEFT JOIN job_positions jp ON jp.id = e.position_id
      LEFT JOIN pdis p ON p.employee_id = e.id
      ${whereClause}
      GROUP BY e.id
      ORDER BY e.name ASC
    `);

    const rows = stmt.all(...params) as unknown as EmployeeRow[];
    return rows.map(mapEmployeeRow);
  }

  getById(id: number): Employee | null {
    const row = this.db
      .prepare(`
        SELECT
          e.*,
          jp.name AS position_name,
          COUNT(p.id) AS pdi_count
        FROM employees e
        LEFT JOIN job_positions jp ON jp.id = e.position_id
        LEFT JOIN pdis p ON p.employee_id = e.id
        WHERE e.id = ?
        GROUP BY e.id
      `)
      .get(id) as unknown as EmployeeRow | undefined;

    return row ? mapEmployeeRow(row) : null;
  }

  create(input: CreateEmployeeInput): Employee {
    const nowIso = new Date().toISOString();
    const result = this.db
      .prepare(`
        INSERT INTO employees
          (name, email, role, department, manager_name, hire_date, active, position_id, is_mentor, mentor_expertise, max_mentees, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.name,
        input.email.toLowerCase(),
        input.role,
        input.department,
        input.managerName,
        input.hireDate,
        input.active ? 1 : 0,
        input.positionId ?? null,
        input.isMentor ? 1 : 0,
        input.mentorExpertise ?? '',
        input.maxMentees ?? 3,
        nowIso,
        nowIso,
      );

    const created = this.getById(Number(result.lastInsertRowid));
    if (!created) {
      throw new Error('Falha ao recuperar colaborador recém-criado');
    }
    return created;
  }

  update(id: number, input: UpdateEmployeeInput): Employee | null {
    const existing = this.getById(id);
    if (!existing) {
      return null;
    }

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE employees
        SET name = ?, email = ?, role = ?, department = ?, manager_name = ?, hire_date = ?, active = ?, position_id = ?, is_mentor = ?, mentor_expertise = ?, max_mentees = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.name ?? existing.name,
        (input.email ?? existing.email).toLowerCase(),
        input.role ?? existing.role,
        input.department ?? existing.department,
        input.managerName ?? existing.managerName,
        input.hireDate ?? existing.hireDate,
        (input.active ?? existing.active) ? 1 : 0,
        input.positionId !== undefined ? input.positionId : existing.positionId,
        (input.isMentor ?? existing.isMentor) ? 1 : 0,
        input.mentorExpertise !== undefined ? input.mentorExpertise : existing.mentorExpertise,
        input.maxMentees ?? existing.maxMentees,
        nowIso,
        id,
      );

    return this.getById(id);
  }

  remove(id: number): boolean {
    const result = this.db.prepare('DELETE FROM employees WHERE id = ?').run(id);
    return Number(result.changes) > 0;
  }
}

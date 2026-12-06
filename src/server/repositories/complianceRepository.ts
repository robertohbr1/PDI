import type { DatabaseSync } from 'node:sqlite';
import {
  computeCertificationValidity,
  computeExpiryFromMonths,
} from '../../shared/enterpriseOpsRules.js';
import type {
  CreateComplianceRequirementInput,
  UpdateComplianceRequirementInput,
  UpsertEmployeeCertificationInput,
} from '../../shared/enterpriseOpsSchemas.js';
import type {
  CertificationValidityStatus,
  ComplianceCategory,
  ComplianceOverview,
  ComplianceRequirement,
  EmployeeCertification,
} from '../../shared/enterpriseOpsTypes.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import { HttpError } from '../middleware/errorHandler.js';
import { AuditRepository } from './auditRepository.js';

interface RequirementRow {
  id: number;
  title: string;
  category: ComplianceCategory;
  department: string;
  validity_months: number;
  mandatory: number;
  description: string;
  active: number;
  certified_count: number;
  created_at: string;
  updated_at: string;
}

interface CertificationRow {
  id: number;
  employee_id: number;
  employee_name: string;
  employee_department: string;
  requirement_id: number;
  requirement_title: string;
  requirement_category: ComplianceCategory;
  completed_at: string;
  expires_at: string | null;
  credential_code: string;
  notes: string;
  recorded_by: string;
  created_at: string;
  updated_at: string;
}

function mapRequirementRow(row: RequirementRow): ComplianceRequirement {
  return {
    id: row.id,
    title: row.title,
    category: row.category,
    department: row.department,
    validityMonths: row.validity_months,
    mandatory: row.mandatory === 1,
    description: row.description,
    active: row.active === 1,
    certifiedCount: row.certified_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCertificationRow(
  row: CertificationRow,
  referenceDate: string,
): EmployeeCertification {
  const validity = computeCertificationValidity(row.expires_at, referenceDate);
  return {
    id: row.id,
    employeeId: row.employee_id,
    employeeName: row.employee_name,
    employeeDepartment: row.employee_department,
    requirementId: row.requirement_id,
    requirementTitle: row.requirement_title,
    requirementCategory: row.requirement_category,
    completedAt: row.completed_at,
    expiresAt: row.expires_at ?? null,
    validityStatus: validity.status,
    daysToExpiry: validity.daysToExpiry,
    credentialCode: row.credential_code,
    notes: row.notes,
    recordedBy: row.recorded_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class ComplianceRepository {
  private readonly audit: AuditRepository;

  constructor(private readonly db: DatabaseSync) {
    this.audit = new AuditRepository(db);
  }

  listRequirements(activeOnly = false): ComplianceRequirement[] {
    const whereClause = activeOnly ? 'WHERE cr.active = 1' : '';
    const rows = this.db
      .prepare(`
        SELECT cr.*, COUNT(ec.id) AS certified_count
        FROM compliance_requirements cr
        LEFT JOIN employee_certifications ec ON ec.requirement_id = cr.id
        ${whereClause}
        GROUP BY cr.id
        ORDER BY cr.active DESC, cr.title ASC
      `)
      .all() as unknown as RequirementRow[];

    return rows.map(mapRequirementRow);
  }

  getRequirementById(id: number): ComplianceRequirement | null {
    return this.listRequirements(false).find((r) => r.id === id) ?? null;
  }

  createRequirement(
    input: CreateComplianceRequirementInput,
  ): ComplianceRequirement {
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO compliance_requirements (
          title, category, department, validity_months, mandatory, description, active, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.title,
        input.category,
        input.department,
        input.validityMonths,
        input.mandatory ? 1 : 0,
        input.description,
        input.active ? 1 : 0,
        nowIso,
        nowIso,
      );

    const created = this.getRequirementById(Number(res.lastInsertRowid))!;
    this.audit.record({
      entityType: 'compliance',
      entityId: created.id,
      action: 'requirement_created',
      actorName: 'RH / Compliance',
      actorRole: 'hr',
      summary: `Requisito obrigatório criado: "${created.title}" (${created.department}).`,
    });
    return created;
  }

  updateRequirement(
    id: number,
    input: UpdateComplianceRequirementInput,
  ): ComplianceRequirement | null {
    const existing = this.getRequirementById(id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE compliance_requirements
        SET title = ?, category = ?, department = ?, validity_months = ?, mandatory = ?, description = ?, active = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.title ?? existing.title,
        input.category ?? existing.category,
        input.department ?? existing.department,
        input.validityMonths ?? existing.validityMonths,
        (input.mandatory ?? existing.mandatory) ? 1 : 0,
        input.description ?? existing.description,
        (input.active ?? existing.active) ? 1 : 0,
        nowIso,
        id,
      );

    return this.getRequirementById(id);
  }

  removeRequirement(id: number): boolean {
    const res = this.db
      .prepare('DELETE FROM compliance_requirements WHERE id = ?')
      .run(id);
    return Number(res.changes) > 0;
  }

  listCertifications(
    filters?: {
      employeeId?: number;
      requirementId?: number;
      department?: string;
      status?: CertificationValidityStatus;
    },
    referenceDate: string = getTodayIsoDate(),
  ): EmployeeCertification[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters?.employeeId) {
      conditions.push('ec.employee_id = ?');
      params.push(filters.employeeId);
    }
    if (filters?.requirementId) {
      conditions.push('ec.requirement_id = ?');
      params.push(filters.requirementId);
    }
    if (filters?.department) {
      conditions.push('e.department = ?');
      params.push(filters.department);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT
          ec.*,
          e.name AS employee_name,
          e.department AS employee_department,
          cr.title AS requirement_title,
          cr.category AS requirement_category
        FROM employee_certifications ec
        INNER JOIN employees e ON e.id = ec.employee_id
        INNER JOIN compliance_requirements cr ON cr.id = ec.requirement_id
        ${whereClause}
        ORDER BY ec.expires_at ASC, e.name ASC
      `)
      .all(...params) as unknown as CertificationRow[];

    const mapped = rows.map((r) => mapCertificationRow(r, referenceDate));
    return filters?.status
      ? mapped.filter((c) => c.validityStatus === filters.status)
      : mapped;
  }

  upsertCertification(
    input: UpsertEmployeeCertificationInput,
    referenceDate: string = getTodayIsoDate(),
  ): EmployeeCertification {
    const empExists = this.db
      .prepare('SELECT id, name FROM employees WHERE id = ?')
      .get(input.employeeId) as { id: number; name: string } | undefined;
    if (!empExists) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }

    const req = this.getRequirementById(input.requirementId);
    if (!req) {
      throw new HttpError(
        404,
        'COMPLIANCE_REQUIREMENT_NOT_FOUND',
        'Requisito obrigatório não encontrado.',
      );
    }

    const computedExpiresAt =
      input.expiresAt !== null && input.expiresAt !== undefined
        ? input.expiresAt
        : computeExpiryFromMonths(input.completedAt, req.validityMonths);

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO employee_certifications (
          employee_id, requirement_id, completed_at, expires_at, credential_code, notes, recorded_by, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(employee_id, requirement_id) DO UPDATE SET
          completed_at = excluded.completed_at,
          expires_at = excluded.expires_at,
          credential_code = excluded.credential_code,
          notes = excluded.notes,
          recorded_by = excluded.recorded_by,
          updated_at = excluded.updated_at
      `)
      .run(
        input.employeeId,
        input.requirementId,
        input.completedAt,
        computedExpiresAt,
        input.credentialCode,
        input.notes,
        input.recordedBy,
        nowIso,
        nowIso,
      );

    const saved = this.listCertifications(
      { employeeId: input.employeeId, requirementId: input.requirementId },
      referenceDate,
    )[0]!;

    this.audit.record({
      entityType: 'compliance',
      entityId: saved.id,
      action: 'certification_recorded',
      actorName: input.recordedBy,
      actorRole: 'hr',
      summary: `Certificação "${req.title}" registrada para ${empExists.name}.`,
    });

    return saved;
  }

  removeCertification(id: number): boolean {
    const res = this.db
      .prepare('DELETE FROM employee_certifications WHERE id = ?')
      .run(id);
    return Number(res.changes) > 0;
  }

  getOverview(referenceDate: string = getTodayIsoDate()): ComplianceOverview {
    const reqCountRow = this.db
      .prepare('SELECT COUNT(*) AS count FROM compliance_requirements WHERE active = 1')
      .get() as { count: number };
    const empCountRow = this.db
      .prepare('SELECT COUNT(*) AS count FROM employees WHERE active = 1')
      .get() as { count: number };

    const certs = this.listCertifications(undefined, referenceDate);
    const validCount = certs.filter((c) => c.validityStatus === 'valid').length;
    const expiringSoonCount = certs.filter(
      (c) => c.validityStatus === 'expiring_soon',
    ).length;
    const expiredCount = certs.filter(
      (c) => c.validityStatus === 'expired',
    ).length;

    const complianceRatePercent =
      certs.length === 0
        ? 100
        : Math.round(((validCount + expiringSoonCount) / certs.length) * 100);

    return {
      totalRequirements: reqCountRow.count,
      activeEmployees: empCountRow.count,
      totalCertifications: certs.length,
      validCount,
      expiringSoonCount,
      expiredCount,
      complianceRatePercent,
    };
  }
}

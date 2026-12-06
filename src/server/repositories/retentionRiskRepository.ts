import type { DatabaseSync } from 'node:sqlite';
import { classifyRetentionAlert } from '../../shared/talentGovernanceRules.js';
import type { UpsertRetentionRiskInput } from '../../shared/talentGovernanceSchemas.js';
import type {
  EmployeeRetentionRisk,
  RetentionAlertLevel,
  RiskLevel,
} from '../../shared/talentGovernanceTypes.js';
import { AuditRepository } from './auditRepository.js';

interface RetentionRiskRow {
  employee_id: number;
  employee_name: string;
  employee_role: string;
  department: string;
  position_id: number | null;
  position_name: string | null;
  is_critical: number | null;
  flight_risk: RiskLevel;
  impact_of_loss: RiskLevel;
  risk_factors: string;
  mitigation_plan: string;
  assessed_by: string;
  updated_at: string;
}

function mapRetentionRiskRow(row: RetentionRiskRow): EmployeeRetentionRisk {
  return {
    employeeId: row.employee_id,
    employeeName: row.employee_name,
    employeeRole: row.employee_role,
    department: row.department,
    positionId: row.position_id ?? null,
    positionName: row.position_name ?? null,
    isCriticalPosition: row.is_critical === 1,
    flightRisk: row.flight_risk,
    impactOfLoss: row.impact_of_loss,
    alertLevel: classifyRetentionAlert(row.flight_risk, row.impact_of_loss),
    riskFactors: row.risk_factors,
    mitigationPlan: row.mitigation_plan,
    assessedBy: row.assessed_by,
    updatedAt: row.updated_at,
  };
}

export class RetentionRiskRepository {
  private readonly audit: AuditRepository;

  constructor(private readonly db: DatabaseSync) {
    this.audit = new AuditRepository(db);
  }

  list(filters?: {
    department?: string;
    alertLevel?: RetentionAlertLevel;
  }): EmployeeRetentionRisk[] {
    const conditions: string[] = [];
    const params: string[] = [];

    if (filters?.department) {
      conditions.push('e.department = ?');
      params.push(filters.department);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = this.db
      .prepare(`
        SELECT
          r.*,
          e.name AS employee_name,
          e.role AS employee_role,
          e.department AS department,
          e.position_id AS position_id,
          jp.name AS position_name,
          jp.is_critical AS is_critical
        FROM employee_retention_risks r
        INNER JOIN employees e ON e.id = r.employee_id
        LEFT JOIN job_positions jp ON jp.id = e.position_id
        ${whereClause}
        ORDER BY r.updated_at DESC, e.name ASC
      `)
      .all(...params) as unknown as RetentionRiskRow[];

    const mapped = rows.map(mapRetentionRiskRow);
    const alertRank: Record<RetentionAlertLevel, number> = {
      critical: 0,
      elevated: 1,
      moderate: 2,
      low: 3,
    };

    const filtered = filters?.alertLevel
      ? mapped.filter((item) => item.alertLevel === filters.alertLevel)
      : mapped;

    return filtered.sort(
      (a, b) =>
        alertRank[a.alertLevel] - alertRank[b.alertLevel] ||
        a.employeeName.localeCompare(b.employeeName),
    );
  }

  getByEmployeeId(employeeId: number): EmployeeRetentionRisk | null {
    const row = this.db
      .prepare(`
        SELECT
          r.*,
          e.name AS employee_name,
          e.role AS employee_role,
          e.department AS department,
          e.position_id AS position_id,
          jp.name AS position_name,
          jp.is_critical AS is_critical
        FROM employee_retention_risks r
        INNER JOIN employees e ON e.id = r.employee_id
        LEFT JOIN job_positions jp ON jp.id = e.position_id
        WHERE r.employee_id = ?
      `)
      .get(employeeId) as unknown as RetentionRiskRow | undefined;

    return row ? mapRetentionRiskRow(row) : null;
  }

  upsert(
    employeeId: number,
    input: UpsertRetentionRiskInput,
  ): EmployeeRetentionRisk | null {
    const empExists = this.db
      .prepare('SELECT id FROM employees WHERE id = ?')
      .get(employeeId);
    if (!empExists) {
      return null;
    }

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO employee_retention_risks (
          employee_id, flight_risk, impact_of_loss, risk_factors, mitigation_plan, assessed_by, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(employee_id) DO UPDATE SET
          flight_risk = excluded.flight_risk,
          impact_of_loss = excluded.impact_of_loss,
          risk_factors = excluded.risk_factors,
          mitigation_plan = excluded.mitigation_plan,
          assessed_by = excluded.assessed_by,
          updated_at = excluded.updated_at
      `)
      .run(
        employeeId,
        input.flightRisk,
        input.impactOfLoss,
        input.riskFactors,
        input.mitigationPlan,
        input.assessedBy,
        nowIso,
      );

    const saved = this.getByEmployeeId(employeeId);
    if (saved) {
      this.audit.record({
        entityType: 'retention_risk',
        entityId: employeeId,
        action: 'upserted',
        actorName: input.assessedBy,
        actorRole: 'hr',
        summary: `Risco de retenção atualizado para ${saved.employeeName} (Saída: ${saved.flightRisk}, Impacto: ${saved.impactOfLoss}).`,
      });
    }
    return saved;
  }

  remove(employeeId: number): boolean {
    const res = this.db
      .prepare('DELETE FROM employee_retention_risks WHERE employee_id = ?')
      .run(employeeId);
    return Number(res.changes) > 0;
  }
}

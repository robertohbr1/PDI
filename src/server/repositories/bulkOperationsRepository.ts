import type { DatabaseSync } from 'node:sqlite';
import { parseEmployeesCsv } from '../../shared/enterpriseOpsRules.js';
import type {
  BulkAssignTemplateInput,
  ImportEmployeesCsvInput,
} from '../../shared/enterpriseOpsSchemas.js';
import type {
  BulkAssignTemplateResult,
  CsvImportResult,
} from '../../shared/enterpriseOpsTypes.js';
import { HttpError } from '../middleware/errorHandler.js';
import { AuditRepository } from './auditRepository.js';
import { TemplateRepository } from './templateRepository.js';

export class BulkOperationsRepository {
  private readonly audit: AuditRepository;
  private readonly templates: TemplateRepository;

  constructor(private readonly db: DatabaseSync) {
    this.audit = new AuditRepository(db);
    this.templates = new TemplateRepository(db);
  }

  importEmployeesCsv(input: ImportEmployeesCsvInput): CsvImportResult {
    const parsed = parseEmployeesCsv(input.csvText);
    if (parsed.rows.length === 0) {
      return {
        createdCount: 0,
        skippedEmails: [],
        errors: parsed.errors,
        createdEmployeeIds: [],
      };
    }

    const existingEmails = new Set(
      (
        this.db.prepare('SELECT email FROM employees').all() as unknown as Array<{
          email: string;
        }>
      ).map((r) => r.email.toLowerCase()),
    );

    const positions = this.db
      .prepare('SELECT id, name FROM job_positions')
      .all() as unknown as Array<{ id: number; name: string }>;
    const positionByName = new Map(
      positions.map((p) => [p.name.trim().toLowerCase(), p.id]),
    );

    const nowIso = new Date().toISOString();
    const skippedEmails: string[] = [];
    const createdEmployeeIds: number[] = [];

    this.db.exec('BEGIN');
    try {
      const insertStmt = this.db.prepare(`
        INSERT INTO employees (
          name, email, role, department, manager_name, hire_date, active, position_id, is_mentor, mentor_expertise, max_mentees, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, 1, ?, 0, '', 3, ?, ?)
      `);

      for (const row of parsed.rows) {
        if (existingEmails.has(row.email)) {
          skippedEmails.push(row.email);
          continue;
        }
        existingEmails.add(row.email);
        const positionId = row.positionName
          ? (positionByName.get(row.positionName.trim().toLowerCase()) ?? null)
          : null;

        const res = insertStmt.run(
          row.name,
          row.email,
          row.role,
          row.department,
          row.managerName,
          row.hireDate,
          positionId,
          nowIso,
          nowIso,
        );
        createdEmployeeIds.push(Number(res.lastInsertRowid));
      }

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    if (createdEmployeeIds.length > 0) {
      this.audit.record({
        entityType: 'bulk_operation',
        entityId: null,
        action: 'csv_employee_import',
        actorName: input.actorName,
        actorRole: input.actorRole,
        summary: `Importação CSV HRIS: ${createdEmployeeIds.length} colaborador(es) criado(s), ${skippedEmails.length} ignorado(s).`,
        metadata: {
          createdCount: createdEmployeeIds.length,
          skippedCount: skippedEmails.length,
          errorCount: parsed.errors.length,
        },
      });
    }

    return {
      createdCount: createdEmployeeIds.length,
      skippedEmails,
      errors: parsed.errors,
      createdEmployeeIds,
    };
  }

  bulkAssignTemplate(
    templateId: number,
    input: BulkAssignTemplateInput,
  ): BulkAssignTemplateResult {
    const template = this.templates.getById(templateId);
    if (!template) {
      throw new HttpError(404, 'TEMPLATE_NOT_FOUND', 'Template não encontrado.');
    }

    const cycleExists = this.db
      .prepare('SELECT id, name FROM cycles WHERE id = ?')
      .get(input.cycleId) as { id: number; name: string } | undefined;
    if (!cycleExists) {
      throw new HttpError(404, 'CYCLE_NOT_FOUND', 'Ciclo não encontrado.');
    }

    const conditions: string[] = ['active = 1'];
    const params: Array<string | number> = [];

    if (input.department) {
      conditions.push('department = ?');
      params.push(input.department);
    }
    if (input.positionId) {
      conditions.push('position_id = ?');
      params.push(input.positionId);
    }
    if (input.employeeIds && input.employeeIds.length > 0) {
      const placeholders = input.employeeIds.map(() => '?').join(', ');
      conditions.push(`id IN (${placeholders})`);
      params.push(...input.employeeIds);
    }

    const candidates = this.db
      .prepare(
        `SELECT id FROM employees WHERE ${conditions.join(' AND ')} ORDER BY name ASC`,
      )
      .all(...params) as unknown as Array<{ id: number }>;

    const existingInCycle = new Set(
      (
        this.db
          .prepare('SELECT employee_id FROM pdis WHERE cycle_id = ?')
          .all(input.cycleId) as unknown as Array<{ employee_id: number }>
      ).map((r) => r.employee_id),
    );

    const createdPdiIds: number[] = [];
    let skippedCount = 0;

    for (const emp of candidates) {
      if (input.skipIfHasPdiInCycle && existingInCycle.has(emp.id)) {
        skippedCount += 1;
        continue;
      }

      const pdi = this.templates.instantiate(templateId, {
        employeeId: emp.id,
        cycleId: input.cycleId,
        startDate: input.startDate,
        actorName: input.actorName,
        actorRole: input.actorRole,
      });
      if (pdi) {
        createdPdiIds.push(pdi.id);
      }
    }

    this.audit.record({
      entityType: 'bulk_operation',
      entityId: templateId,
      action: 'bulk_assign_template',
      actorName: input.actorName,
      actorRole: input.actorRole,
      summary: `Atribuição em lote do template "${template.name}" no ciclo "${cycleExists.name}": ${createdPdiIds.length} PDI(s) criado(s), ${skippedCount} ignorado(s).`,
      metadata: {
        cycleId: input.cycleId,
        department: input.department ?? null,
        positionId: input.positionId ?? null,
        createdCount: createdPdiIds.length,
        skippedCount,
      },
    });

    return {
      templateId,
      cycleId: input.cycleId,
      createdCount: createdPdiIds.length,
      skippedCount,
      createdPdiIds,
    };
  }
}

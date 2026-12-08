import type { DatabaseSync } from 'node:sqlite';
import type {
  AddApplicationToPdiInput,
  ApplyOpportunityInput,
  CreateOpportunityInput,
  DecideApplicationInput,
  UpdateOpportunityInput,
} from '../../shared/ecosystemSchemas.js';
import type {
  ApplicationStatus,
  InternalOpportunity,
  OpportunityApplication,
  OpportunityKind,
  OpportunityStatus,
} from '../../shared/ecosystemTypes.js';
import { scoreOpportunityForEmployee } from '../../shared/opportunityMatchingRules.js';
import type { PdiAction } from '../../shared/types.js';
import { HttpError } from '../middleware/errorHandler.js';
import { AssessmentRepository } from './assessmentRepository.js';
import { PdiContentRepository } from './pdiContentRepository.js';

interface OpportunityRow {
  id: number;
  title: string;
  description: string;
  kind: OpportunityKind;
  department: string;
  owner_name: string;
  competency_ids_json: string;
  hours_per_week: number;
  duration_weeks: number;
  max_participants: number;
  status: OpportunityStatus;
  applications_count: number;
  created_at: string;
  updated_at: string;
}

interface ApplicationRow {
  id: number;
  opportunity_id: number;
  opportunity_title: string;
  opportunity_kind: OpportunityKind;
  employee_id: number;
  employee_name: string;
  employee_department: string;
  motivation: string;
  status: ApplicationStatus;
  decision_notes: string;
  added_action_id: number | null;
  created_at: string;
  updated_at: string;
}

function mapApplicationRow(row: ApplicationRow): OpportunityApplication {
  return {
    id: row.id,
    opportunityId: row.opportunity_id,
    opportunityTitle: row.opportunity_title,
    opportunityKind: row.opportunity_kind,
    employeeId: row.employee_id,
    employeeName: row.employee_name,
    employeeDepartment: row.employee_department,
    motivation: row.motivation,
    status: row.status,
    decisionNotes: row.decision_notes,
    addedActionId: row.added_action_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class MarketplaceRepository {
  private readonly assessments: AssessmentRepository;
  private readonly pdiContent: PdiContentRepository;

  constructor(private readonly db: DatabaseSync) {
    this.assessments = new AssessmentRepository(db);
    this.pdiContent = new PdiContentRepository(db);
  }

  private getCompetencyNamesMap(): Map<number, string> {
    const rows = this.db
      .prepare('SELECT id, name FROM competencies')
      .all() as unknown as Array<{ id: number; name: string }>;
    const map = new Map<number, string>();
    for (const r of rows) map.set(r.id, r.name);
    return map;
  }

  private mapOpportunityRow(
    row: OpportunityRow,
    compNamesMap: Map<number, string>,
  ): InternalOpportunity {
    let compIds: number[] = [];
    try {
      compIds = JSON.parse(row.competency_ids_json) as number[];
    } catch {
      compIds = [];
    }
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      kind: row.kind,
      department: row.department,
      ownerName: row.owner_name,
      competencyIds: compIds,
      competencyNames: compIds.map((id) => compNamesMap.get(id)).filter((n): n is string => Boolean(n)),
      hoursPerWeek: row.hours_per_week,
      durationWeeks: row.duration_weeks,
      maxParticipants: row.max_participants,
      status: row.status,
      applicationsCount: row.applications_count,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  listOpportunities(filters?: {
    kind?: OpportunityKind;
    status?: OpportunityStatus;
    department?: string;
    employeeId?: number;
  }): InternalOpportunity[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (filters?.kind) {
      conditions.push('o.kind = ?');
      params.push(filters.kind);
    }
    if (filters?.status) {
      conditions.push('o.status = ?');
      params.push(filters.status);
    }
    if (filters?.department) {
      conditions.push('o.department = ?');
      params.push(filters.department);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT o.*, COUNT(a.id) AS applications_count
        FROM internal_opportunities o
        LEFT JOIN opportunity_applications a ON a.opportunity_id = o.id
        ${whereClause}
        GROUP BY o.id
        ORDER BY CASE o.status WHEN 'open' THEN 1 WHEN 'in_progress' THEN 2 ELSE 3 END, o.id DESC
      `)
      .all(...params) as unknown as OpportunityRow[];

    const compNamesMap = this.getCompetencyNamesMap();
    const items = rows.map((r) => this.mapOpportunityRow(r, compNamesMap));

    if (filters?.employeeId) {
      const gapProfile = this.assessments.getEmployeeGapProfile(filters.employeeId);
      const gaps = (gapProfile?.items ?? []).map((item) => ({
        competencyId: item.competencyId,
        competencyName: item.competencyName,
        gap: item.gap ?? 0,
        requiredLevel: item.expectedLevel ?? 0,
        effectiveLevel: item.effectiveLevel,
      }));
      return items
        .map((opp) => {
          const match = scoreOpportunityForEmployee(
            { competencyIds: opp.competencyIds, hoursPerWeek: opp.hoursPerWeek },
            gaps,
          );
          return {
            ...opp,
            matchScore: match.matchScore,
            matchReason: match.reason,
            matchedCompetencyNames: match.matchedCompetencyNames,
          };
        })
        .sort((a, b) => (b.matchScore ?? 0) - (a.matchScore ?? 0));
    }

    return items;
  }

  createOpportunity(input: CreateOpportunityInput): InternalOpportunity {
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO internal_opportunities (
          title, description, kind, department, owner_name, competency_ids_json,
          hours_per_week, duration_weeks, max_participants, status, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.title,
        input.description,
        input.kind,
        input.department,
        input.ownerName,
        JSON.stringify(input.competencyIds),
        input.hoursPerWeek,
        input.durationWeeks,
        input.maxParticipants,
        input.status,
        nowIso,
        nowIso,
      );
    const id = Number(res.lastInsertRowid);
    return this.listOpportunities().find((o) => o.id === id)!;
  }

  updateOpportunity(id: number, input: UpdateOpportunityInput): InternalOpportunity | null {
    const existing = this.db
      .prepare('SELECT * FROM internal_opportunities WHERE id = ?')
      .get(id) as unknown as OpportunityRow | undefined;
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE internal_opportunities
        SET title = ?, description = ?, kind = ?, department = ?, owner_name = ?,
            competency_ids_json = ?, hours_per_week = ?, duration_weeks = ?,
            max_participants = ?, status = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.title ?? existing.title,
        input.description ?? existing.description,
        input.kind ?? existing.kind,
        input.department ?? existing.department,
        input.ownerName ?? existing.owner_name,
        input.competencyIds ? JSON.stringify(input.competencyIds) : existing.competency_ids_json,
        input.hoursPerWeek ?? existing.hours_per_week,
        input.durationWeeks ?? existing.duration_weeks,
        input.maxParticipants ?? existing.max_participants,
        input.status ?? existing.status,
        nowIso,
        id,
      );
    return this.listOpportunities().find((o) => o.id === id) ?? null;
  }

  removeOpportunity(id: number): boolean {
    const res = this.db.prepare('DELETE FROM internal_opportunities WHERE id = ?').run(id);
    return res.changes > 0;
  }

  apply(opportunityId: number, input: ApplyOpportunityInput): OpportunityApplication {
    const opp = this.db
      .prepare('SELECT id, status FROM internal_opportunities WHERE id = ?')
      .get(opportunityId) as { id: number; status: OpportunityStatus } | undefined;
    if (!opp) {
      throw new HttpError(404, 'OPPORTUNITY_NOT_FOUND', 'Oportunidade interna não encontrada.');
    }
    if (opp.status === 'closed') {
      throw new HttpError(
        409,
        'OPPORTUNITY_CLOSED',
        'Esta oportunidade interna já está encerrada para candidaturas.',
      );
    }

    const emp = this.db.prepare('SELECT id FROM employees WHERE id = ?').get(input.employeeId);
    if (!emp) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }

    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO opportunity_applications (
          opportunity_id, employee_id, motivation, status, decision_notes, added_action_id, created_at, updated_at
        )
        VALUES (?, ?, ?, 'applied', '', NULL, ?, ?)
      `)
      .run(opportunityId, input.employeeId, input.motivation, nowIso, nowIso);

    return this.listApplications().find((a) => a.id === Number(res.lastInsertRowid))!;
  }

  listApplications(filters?: {
    employeeId?: number;
    opportunityId?: number;
  }): OpportunityApplication[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (filters?.employeeId) {
      conditions.push('a.employee_id = ?');
      params.push(filters.employeeId);
    }
    if (filters?.opportunityId) {
      conditions.push('a.opportunity_id = ?');
      params.push(filters.opportunityId);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT
          a.*,
          o.title AS opportunity_title,
          o.kind AS opportunity_kind,
          e.name AS employee_name,
          e.department AS employee_department
        FROM opportunity_applications a
        INNER JOIN internal_opportunities o ON o.id = a.opportunity_id
        INNER JOIN employees e ON e.id = a.employee_id
        ${whereClause}
        ORDER BY a.created_at DESC, a.id DESC
      `)
      .all(...params) as unknown as ApplicationRow[];
    return rows.map(mapApplicationRow);
  }

  decideApplication(id: number, input: DecideApplicationInput): OpportunityApplication {
    const existing = this.db
      .prepare('SELECT id FROM opportunity_applications WHERE id = ?')
      .get(id);
    if (!existing) {
      throw new HttpError(404, 'APPLICATION_NOT_FOUND', 'Candidatura não encontrada.');
    }
    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE opportunity_applications
        SET status = ?, decision_notes = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(input.decision, input.decisionNotes ?? '', nowIso, id);
    return this.listApplications().find((a) => a.id === id)!;
  }

  addApplicationToPdi(
    applicationId: number,
    input: AddApplicationToPdiInput,
  ): { application: OpportunityApplication; action: PdiAction } {
    const appRow = this.listApplications().find((a) => a.id === applicationId);
    if (!appRow) {
      throw new HttpError(404, 'APPLICATION_NOT_FOUND', 'Candidatura não encontrada.');
    }
    const opp = this.db
      .prepare('SELECT title, description, hours_per_week, duration_weeks FROM internal_opportunities WHERE id = ?')
      .get(appRow.opportunityId) as
      | { title: string; description: string; hours_per_week: number; duration_weeks: number }
      | undefined;
    if (!opp) {
      throw new HttpError(404, 'OPPORTUNITY_NOT_FOUND', 'Oportunidade não encontrada.');
    }

    const action = this.pdiContent.createAction(input.objectiveId, {
      title: `70% Marketplace: ${opp.title}`.slice(0, 180),
      description: `${opp.description} (${opp.hours_per_week}h/semana por ${opp.duration_weeks} semanas).`,
      model702010: '70_experience',
      dueDate: input.dueDate,
      status: 'in_progress',
      progress: 10,
      evidenceNotes: 'Oportunidade interna adicionada ao PDI via Marketplace 70%.',
      trainingId: null,
      mentorEmployeeId: null,
      estimatedCost: 0,
    });
    if (!action) {
      throw new HttpError(404, 'OBJECTIVE_NOT_FOUND', 'Objetivo de PDI não encontrado.');
    }

    const nowIso = new Date().toISOString();
    this.db
      .prepare('UPDATE opportunity_applications SET added_action_id = ?, updated_at = ? WHERE id = ?')
      .run(action.id, nowIso, applicationId);

    const updated = this.listApplications().find((a) => a.id === applicationId)!;
    return { application: updated, action };
  }
}

import type { DatabaseSync } from 'node:sqlite';
import { selectCarryOverObjectives } from '../../shared/growthRules.js';
import type {
  AcknowledgePdiInput,
  CarryOverPdiInput,
} from '../../shared/growthSchemas.js';
import type { ActionEvidence, EvidenceKind } from '../../shared/learningTypes.js';
import {
  calculateModel702010Breakdown,
  calculateObjectiveProgress,
  calculatePdiProgress,
  getTodayIsoDate,
  isActionDueSoon,
  isActionOverdue,
} from '../../shared/pdiMetrics.js';
import type { CreatePdiInput, UpdatePdiInput } from '../../shared/schemas.js';
import { addDaysIsoDate } from '../../shared/templateInstantiation.js';
import type {
  ActionStatus,
  CheckinAuthorRole,
  CheckinSentiment,
  CompetencyCategory,
  CycleStatus,
  DevelopmentModel,
  PdiAction,
  PdiCheckin,
  PdiDetail,
  PdiObjectiveWithActions,
  PdiPlanType,
  PdiStatus,
  PdiSummary,
  PdiWorkflowEvent,
  PersonaRole,
  PriorityLevel,
  WorkflowAction,
} from '../../shared/types.js';
import { HttpError } from '../middleware/errorHandler.js';
import { AuditRepository } from './auditRepository.js';
import { CycleRepository } from './cycleRepository.js';
import { EmployeeRepository } from './employeeRepository.js';

interface PdiBaseRow {
  id: number;
  employee_id: number;
  employee_name: string;
  employee_role: string;
  department: string;
  manager_name: string;
  cycle_id: number;
  cycle_name: string;
  cycle_status: CycleStatus;
  title: string;
  career_goal: string;
  strengths: string;
  improvement_areas: string;
  plan_type: PdiPlanType;
  created_by_role: PersonaRole;
  career_aspirations: string;
  motivators: string;
  energy_drainers: string;
  carried_from_pdi_id: number | null;
  employee_acknowledged_at: string | null;
  employee_acknowledged_by: string;
  manager_acknowledged_at: string | null;
  manager_acknowledged_by: string;
  status: PdiStatus;
  created_at: string;
  updated_at: string;
}

interface ObjectiveRow {
  id: number;
  pdi_id: number;
  title: string;
  competency: string;
  competency_id: number | null;
  okr_id: number | null;
  okr_title: string | null;
  category: CompetencyCategory;
  success_indicator: string;
  priority: PriorityLevel;
  created_at: string;
  updated_at: string;
}

export interface ActionJoinedRow {
  id: number;
  objective_id: number;
  pdi_id?: number;
  title: string;
  description: string;
  model_70_20_10: DevelopmentModel;
  due_date: string;
  status: ActionStatus;
  progress: number;
  evidence_notes: string;
  training_id: number | null;
  training_title?: string | null;
  mentor_employee_id: number | null;
  mentor_employee_name?: string | null;
  estimated_cost: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

interface EvidenceRow {
  id: number;
  action_id: number;
  kind: EvidenceKind;
  title: string;
  url: string;
  original_file_name: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string;
  created_at: string;
}

interface CheckinRow {
  id: number;
  pdi_id: number;
  checkin_date: string;
  author_name: string;
  author_role: CheckinAuthorRole;
  summary: string;
  achievements: string;
  blockers: string;
  next_steps: string;
  sentiment: CheckinSentiment;
  created_at: string;
}

interface WorkflowEventRow {
  id: number;
  pdi_id: number;
  action: WorkflowAction;
  from_status: PdiStatus | '';
  to_status: PdiStatus;
  actor_name: string;
  actor_role: PersonaRole;
  comment: string;
  created_at: string;
}

export interface PdiListFilters {
  search?: string;
  cycleId?: number;
  department?: string;
  status?: PdiStatus;
  planType?: PdiPlanType;
  excludePip?: boolean;
  overdueOnly?: boolean;
  employeeId?: number;
  managerName?: string;
}

export function mapActionRow(
  row: ActionJoinedRow,
  evidences: ActionEvidence[] = [],
): PdiAction {
  return {
    id: row.id,
    objectiveId: row.objective_id,
    title: row.title,
    description: row.description,
    model702010: row.model_70_20_10,
    dueDate: row.due_date,
    status: row.status,
    progress: row.progress,
    evidenceNotes: row.evidence_notes,
    trainingId: row.training_id ?? null,
    trainingTitle: row.training_title ?? null,
    mentorEmployeeId: row.mentor_employee_id ?? null,
    mentorEmployeeName: row.mentor_employee_name ?? null,
    estimatedCost: row.estimated_cost ?? 0,
    evidences,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapEvidenceRow(row: EvidenceRow): ActionEvidence {
  return {
    id: row.id,
    actionId: row.action_id,
    kind: row.kind,
    title: row.title,
    url: row.url,
    originalFileName: row.original_file_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    uploadedBy: row.uploaded_by,
    createdAt: row.created_at,
  };
}

function mapCheckinRow(row: CheckinRow): PdiCheckin {
  return {
    id: row.id,
    pdiId: row.pdi_id,
    checkinDate: row.checkin_date,
    authorName: row.author_name,
    authorRole: row.author_role,
    summary: row.summary,
    achievements: row.achievements,
    blockers: row.blockers,
    nextSteps: row.next_steps,
    sentiment: row.sentiment,
    createdAt: row.created_at,
  };
}

function mapWorkflowRow(row: WorkflowEventRow): PdiWorkflowEvent {
  return {
    id: row.id,
    pdiId: row.pdi_id,
    action: row.action,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    actorName: row.actor_name,
    actorRole: row.actor_role,
    comment: row.comment,
    createdAt: row.created_at,
  };
}

export class PdiRepository {
  private readonly employees: EmployeeRepository;
  private readonly cycles: CycleRepository;
  private readonly audit: AuditRepository;

  constructor(private readonly db: DatabaseSync) {
    this.employees = new EmployeeRepository(db);
    this.cycles = new CycleRepository(db);
    this.audit = new AuditRepository(db);
  }

  listSummaries(
    filters: PdiListFilters = {},
    referenceDate: string = getTodayIsoDate(),
  ): PdiSummary[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters.search) {
      const term = `%${filters.search.trim()}%`;
      conditions.push('(p.title LIKE ? OR e.name LIKE ? OR e.role LIKE ?)');
      params.push(term, term, term);
    }
    if (filters.cycleId) {
      conditions.push('p.cycle_id = ?');
      params.push(filters.cycleId);
    }
    if (filters.department) {
      conditions.push('e.department = ?');
      params.push(filters.department);
    }
    if (filters.status) {
      conditions.push('p.status = ?');
      params.push(filters.status);
    }
    if (filters.planType) {
      conditions.push('p.plan_type = ?');
      params.push(filters.planType);
    }
    if (filters.excludePip) {
      conditions.push("p.plan_type != 'pip'");
    }
    if (filters.employeeId) {
      conditions.push('p.employee_id = ?');
      params.push(filters.employeeId);
    }
    if (filters.managerName) {
      conditions.push('e.manager_name = ?');
      params.push(filters.managerName);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const pdiRows = this.db
      .prepare(`
        SELECT
          p.*,
          e.name AS employee_name,
          e.role AS employee_role,
          e.department AS department,
          e.manager_name AS manager_name,
          c.name AS cycle_name,
          c.status AS cycle_status
        FROM pdis p
        INNER JOIN employees e ON e.id = p.employee_id
        INNER JOIN cycles c ON c.id = p.cycle_id
        ${whereClause}
        ORDER BY p.updated_at DESC, p.id DESC
      `)
      .all(...params) as unknown as PdiBaseRow[];

    if (pdiRows.length === 0) {
      return [];
    }

    const pdiIds = pdiRows.map((r) => r.id);
    const placeholders = pdiIds.map(() => '?').join(', ');

    const objectiveRows = this.db
      .prepare(`SELECT id, pdi_id FROM pdi_objectives WHERE pdi_id IN (${placeholders})`)
      .all(...pdiIds) as unknown as Array<{ id: number; pdi_id: number }>;

    const actionRows = this.db
      .prepare(`
        SELECT a.*, o.pdi_id AS pdi_id
        FROM pdi_actions a
        INNER JOIN pdi_objectives o ON o.id = a.objective_id
        WHERE o.pdi_id IN (${placeholders})
      `)
      .all(...pdiIds) as unknown as Array<ActionJoinedRow & { pdi_id: number }>;

    const checkinStats = this.db
      .prepare(`
        SELECT pdi_id, COUNT(*) AS checkin_count, MAX(checkin_date) AS last_checkin_date
        FROM pdi_checkins
        WHERE pdi_id IN (${placeholders})
        GROUP BY pdi_id
      `)
      .all(...pdiIds) as unknown as Array<{
      pdi_id: number;
      checkin_count: number;
      last_checkin_date: string | null;
    }>;

    const objectiveCountByPdi = new Map<number, number>();
    for (const row of objectiveRows) {
      objectiveCountByPdi.set(row.pdi_id, (objectiveCountByPdi.get(row.pdi_id) ?? 0) + 1);
    }

    const actionsByPdi = new Map<number, PdiAction[]>();
    for (const row of actionRows) {
      const list = actionsByPdi.get(row.pdi_id) ?? [];
      list.push(mapActionRow(row));
      actionsByPdi.set(row.pdi_id, list);
    }

    const checkinByPdi = new Map<number, { count: number; lastDate: string | null }>();
    for (const row of checkinStats) {
      checkinByPdi.set(row.pdi_id, {
        count: row.checkin_count,
        lastDate: row.last_checkin_date,
      });
    }

    const summaries = pdiRows.map((row): PdiSummary => {
      const actions = actionsByPdi.get(row.id) ?? [];
      const checkinMeta = checkinByPdi.get(row.id);

      return {
        id: row.id,
        employeeId: row.employee_id,
        employeeName: row.employee_name,
        employeeRole: row.employee_role,
        department: row.department,
        managerName: row.manager_name,
        cycleId: row.cycle_id,
        cycleName: row.cycle_name,
        cycleStatus: row.cycle_status,
        title: row.title,
        careerGoal: row.career_goal,
        planType: row.plan_type ?? 'career_pdi',
        createdByRole: row.created_by_role ?? 'employee',
        carriedFromPdiId: row.carried_from_pdi_id ?? null,
        employeeAcknowledgedAt: row.employee_acknowledged_at ?? null,
        managerAcknowledgedAt: row.manager_acknowledged_at ?? null,
        status: row.status,
        progress: calculateObjectiveProgress(actions),
        objectiveCount: objectiveCountByPdi.get(row.id) ?? 0,
        totalActions: actions.length,
        completedActions: actions.filter((a) => a.status === 'completed').length,
        overdueActions: actions.filter((a) => isActionOverdue(a, referenceDate)).length,
        blockedActions: actions.filter((a) => a.status === 'blocked').length,
        dueSoonActions: actions.filter((a) => isActionDueSoon(a, referenceDate)).length,
        checkinCount: checkinMeta?.count ?? 0,
        lastCheckinDate: checkinMeta?.lastDate ?? null,
        model702010: calculateModel702010Breakdown(actions),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });

    if (filters.overdueOnly) {
      return summaries.filter((item) => item.overdueActions > 0 || item.blockedActions > 0);
    }
    return summaries;
  }

  getDetail(id: number, referenceDate: string = getTodayIsoDate()): PdiDetail | null {
    const row = this.db
      .prepare('SELECT * FROM pdis WHERE id = ?')
      .get(id) as unknown as
      | {
          id: number;
          employee_id: number;
          cycle_id: number;
          title: string;
          career_goal: string;
          strengths: string;
          improvement_areas: string;
          plan_type: PdiPlanType;
          created_by_role: PersonaRole;
          career_aspirations: string;
          motivators: string;
          energy_drainers: string;
          carried_from_pdi_id: number | null;
          employee_acknowledged_at: string | null;
          employee_acknowledged_by: string;
          manager_acknowledged_at: string | null;
          manager_acknowledged_by: string;
          status: PdiStatus;
          created_at: string;
          updated_at: string;
        }
      | undefined;

    if (!row) {
      return null;
    }

    const employee = this.employees.getById(row.employee_id);
    const cycle = this.cycles.getById(row.cycle_id);
    if (!employee || !cycle) {
      return null;
    }

    const objectiveRows = this.db
      .prepare(`
        SELECT o.*, okr.title AS okr_title
        FROM pdi_objectives o
        LEFT JOIN strategic_okrs okr ON okr.id = o.okr_id
        WHERE o.pdi_id = ?
        ORDER BY
          CASE o.priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
          o.id ASC
      `)
      .all(id) as unknown as ObjectiveRow[];

    const actionRows = this.db
      .prepare(`
        SELECT
          a.*,
          t.title AS training_title,
          m.name AS mentor_employee_name
        FROM pdi_actions a
        INNER JOIN pdi_objectives o ON o.id = a.objective_id
        LEFT JOIN trainings t ON t.id = a.training_id
        LEFT JOIN employees m ON m.id = a.mentor_employee_id
        WHERE o.pdi_id = ?
        ORDER BY a.due_date ASC, a.id ASC
      `)
      .all(id) as unknown as ActionJoinedRow[];

    const evidencesByAction = new Map<number, ActionEvidence[]>();
    if (actionRows.length > 0) {
      const actionIds = actionRows.map((a) => a.id);
      const placeholders = actionIds.map(() => '?').join(', ');
      const evidenceRows = this.db
        .prepare(`
          SELECT * FROM action_evidences
          WHERE action_id IN (${placeholders})
          ORDER BY created_at DESC, id DESC
        `)
        .all(...actionIds) as unknown as EvidenceRow[];

      for (const evRow of evidenceRows) {
        const list = evidencesByAction.get(evRow.action_id) ?? [];
        list.push(mapEvidenceRow(evRow));
        evidencesByAction.set(evRow.action_id, list);
      }
    }

    const actionsByObjective = new Map<number, PdiAction[]>();
    for (const actionRow of actionRows) {
      const list = actionsByObjective.get(actionRow.objective_id) ?? [];
      list.push(mapActionRow(actionRow, evidencesByAction.get(actionRow.id) ?? []));
      actionsByObjective.set(actionRow.objective_id, list);
    }

    const objectives: PdiObjectiveWithActions[] = objectiveRows.map((objRow) => {
      const actions = actionsByObjective.get(objRow.id) ?? [];
      return {
        id: objRow.id,
        pdiId: objRow.pdi_id,
        title: objRow.title,
        competency: objRow.competency,
        competencyId: objRow.competency_id ?? null,
        okrId: objRow.okr_id ?? null,
        okrTitle: objRow.okr_title ?? null,
        category: objRow.category,
        successIndicator: objRow.success_indicator,
        priority: objRow.priority,
        progress: calculateObjectiveProgress(actions),
        actions,
        createdAt: objRow.created_at,
        updatedAt: objRow.updated_at,
      };
    });

    const allActions = objectives.flatMap((obj) => obj.actions);
    const checkinRows = this.db
      .prepare('SELECT * FROM pdi_checkins WHERE pdi_id = ? ORDER BY checkin_date DESC, id DESC')
      .all(id) as unknown as CheckinRow[];

    const workflowRows = this.db
      .prepare('SELECT * FROM pdi_workflow_events WHERE pdi_id = ? ORDER BY created_at DESC, id DESC')
      .all(id) as unknown as WorkflowEventRow[];

    return {
      id: row.id,
      title: row.title,
      careerGoal: row.career_goal,
      careerAspirations: row.career_aspirations ?? '',
      motivators: row.motivators ?? '',
      energyDrainers: row.energy_drainers ?? '',
      strengths: row.strengths,
      improvementAreas: row.improvement_areas,
      planType: row.plan_type ?? 'career_pdi',
      createdByRole: row.created_by_role ?? 'employee',
      carriedFromPdiId: row.carried_from_pdi_id ?? null,
      employeeAcknowledgedAt: row.employee_acknowledged_at ?? null,
      employeeAcknowledgedBy: row.employee_acknowledged_by ?? '',
      managerAcknowledgedAt: row.manager_acknowledged_at ?? null,
      managerAcknowledgedBy: row.manager_acknowledged_by ?? '',
      status: row.status,
      progress: calculatePdiProgress(objectives),
      overdueActions: allActions.filter((a) => isActionOverdue(a, referenceDate)).length,
      blockedActions: allActions.filter((a) => a.status === 'blocked').length,
      dueSoonActions: allActions.filter((a) => isActionDueSoon(a, referenceDate)).length,
      employee,
      cycle,
      objectives,
      checkins: checkinRows.map(mapCheckinRow),
      workflowEvents: workflowRows.map(mapWorkflowRow),
      model702010: calculateModel702010Breakdown(allActions),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  createPdi(input: CreatePdiInput): PdiDetail {
    const nowIso = new Date().toISOString();
    const employee = this.employees.getById(input.employeeId);
    const result = this.db
      .prepare(`
        INSERT INTO pdis (
          employee_id, cycle_id, title, career_goal, strengths, improvement_areas,
          career_aspirations, motivators, energy_drainers, plan_type, created_by_role, status, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.employeeId,
        input.cycleId,
        input.title,
        input.careerGoal,
        input.strengths,
        input.improvementAreas,
        input.careerAspirations ?? '',
        input.motivators ?? '',
        input.energyDrainers ?? '',
        input.planType ?? 'career_pdi',
        input.createdByRole ?? input.actorRole ?? 'employee',
        input.status,
        nowIso,
        nowIso,
      );

    const pdiId = Number(result.lastInsertRowid);
    this.db
      .prepare(`
        INSERT INTO pdi_workflow_events (pdi_id, action, from_status, to_status, actor_name, actor_role, comment, created_at)
        VALUES (?, 'created', '', ?, ?, ?, ?, ?)
      `)
      .run(
        pdiId,
        input.status,
        input.actorName ?? employee?.name ?? 'Sistema',
        input.actorRole ?? 'employee',
        'PDI cadastrado.',
        nowIso,
      );

    const created = this.getDetail(pdiId);
    if (!created) {
      throw new Error('Falha ao recuperar PDI recém-criado');
    }
    return created;
  }

  updatePdi(id: number, input: UpdatePdiInput): PdiDetail | null {
    const existing = this.getDetail(id);
    if (!existing) {
      return null;
    }

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE pdis
        SET cycle_id = ?, title = ?, career_goal = ?, strengths = ?, improvement_areas = ?,
            career_aspirations = ?, motivators = ?, energy_drainers = ?, plan_type = ?, status = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.cycleId ?? existing.cycle.id,
        input.title ?? existing.title,
        input.careerGoal ?? existing.careerGoal,
        input.strengths ?? existing.strengths,
        input.improvementAreas ?? existing.improvementAreas,
        input.careerAspirations ?? existing.careerAspirations,
        input.motivators ?? existing.motivators,
        input.energyDrainers ?? existing.energyDrainers,
        input.planType ?? existing.planType,
        input.status ?? existing.status,
        nowIso,
        id,
      );

    return this.getDetail(id);
  }

  acknowledgePdi(id: number, input: AcknowledgePdiInput): PdiDetail | null {
    const existing = this.getDetail(id);
    if (!existing) {
      return null;
    }

    const nowIso = new Date().toISOString();
    if (input.role === 'employee') {
      this.db
        .prepare(
          'UPDATE pdis SET employee_acknowledged_at = ?, employee_acknowledged_by = ?, updated_at = ? WHERE id = ?',
        )
        .run(nowIso, input.actorName, nowIso, id);
    } else {
      this.db
        .prepare(
          'UPDATE pdis SET manager_acknowledged_at = ?, manager_acknowledged_by = ?, updated_at = ? WHERE id = ?',
        )
        .run(nowIso, input.actorName, nowIso, id);
    }

    this.audit.record({
      entityType: 'pdi',
      entityId: id,
      action: `acknowledged_${input.role}`,
      actorName: input.actorName,
      actorRole: input.role,
      summary: `Ciência formal registrada no PDI "${existing.title}" (${input.role}).`,
    });

    return this.getDetail(id);
  }

  carryOverPdi(sourcePdiId: number, input: CarryOverPdiInput): PdiDetail {
    const source = this.getDetail(sourcePdiId);
    if (!source) {
      throw new HttpError(404, 'PDI_NOT_FOUND', 'PDI de origem não encontrado.');
    }
    const targetCycle = this.cycles.getById(input.targetCycleId);
    if (!targetCycle) {
      throw new HttpError(404, 'CYCLE_NOT_FOUND', 'Ciclo de destino não encontrado.');
    }

    const selections = selectCarryOverObjectives(source.objectives);
    if (selections.length === 0) {
      throw new HttpError(
        400,
        'NO_PENDING_ACTIONS_TO_CARRY_OVER',
        'Todas as ações deste PDI já estão concluídas; não há pendências para migrar.',
      );
    }

    const nowIso = new Date().toISOString();
    const newTitle =
      input.title ?? `${source.title} (Continuidade — ${targetCycle.name})`;

    this.db.exec('BEGIN');
    let createdPdiId = 0;
    try {
      const pdiRes = this.db
        .prepare(`
          INSERT INTO pdis (
            employee_id, cycle_id, title, career_goal, strengths, improvement_areas,
            plan_type, carried_from_pdi_id, status, created_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)
        `)
        .run(
          source.employee.id,
          targetCycle.id,
          newTitle,
          source.careerGoal,
          source.strengths,
          source.improvementAreas,
          source.planType,
          source.id,
          nowIso,
          nowIso,
        );
      createdPdiId = Number(pdiRes.lastInsertRowid);

      this.db
        .prepare(`
          INSERT INTO pdi_workflow_events (pdi_id, action, from_status, to_status, actor_name, actor_role, comment, created_at)
          VALUES (?, 'created', '', 'draft', ?, ?, ?, ?)
        `)
        .run(
          createdPdiId,
          input.actorName,
          input.actorRole,
          `Continuidade (carry-over) originada do PDI #${source.id}.`,
          nowIso,
        );

      const insertObj = this.db.prepare(`
        INSERT INTO pdi_objectives (
          pdi_id, title, competency, competency_id, okr_id, category, success_indicator, priority, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertAction = this.db.prepare(`
        INSERT INTO pdi_actions (
          objective_id, title, description, model_70_20_10, due_date, status, progress,
          evidence_notes, training_id, mentor_employee_id, estimated_cost, completed_at, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, 'not_started', 0, '', ?, ?, ?, NULL, ?, ?)
      `);

      for (const { objective, pendingActions } of selections) {
        const objRes = insertObj.run(
          createdPdiId,
          objective.title,
          objective.competency,
          objective.competencyId,
          objective.okrId,
          objective.category,
          objective.successIndicator,
          objective.priority,
          nowIso,
          nowIso,
        );
        const newObjectiveId = Number(objRes.lastInsertRowid);

        for (const act of pendingActions) {
          const shiftedDue = addDaysIsoDate(act.dueDate, input.shiftDays);
          const boundedDue =
            shiftedDue < targetCycle.startDate
              ? targetCycle.startDate
              : shiftedDue > targetCycle.endDate
                ? targetCycle.endDate
                : shiftedDue;

          insertAction.run(
            newObjectiveId,
            act.title,
            act.description,
            act.model702010,
            boundedDue,
            act.trainingId,
            act.mentorEmployeeId,
            act.estimatedCost,
            nowIso,
            nowIso,
          );
        }
      }

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    this.audit.record({
      entityType: 'pdi',
      entityId: createdPdiId,
      action: 'carry_over',
      actorName: input.actorName,
      actorRole: input.actorRole,
      summary: `Carry-over do PDI #${source.id} para "${targetCycle.name}" gerando PDI #${createdPdiId}.`,
    });

    return this.getDetail(createdPdiId)!;
  }

  removePdi(id: number): boolean {
    const result = this.db.prepare('DELETE FROM pdis WHERE id = ?').run(id);
    return Number(result.changes) > 0;
  }
}

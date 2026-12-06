import type { DatabaseSync } from 'node:sqlite';
import {
  calculateNpsFromScores,
  requiresHrBudgetApproval,
  resolveTrainingRequestTransition,
} from '../../shared/trainingGovernanceRules.js';
import type {
  CreateTrainingEvaluationInput,
  CreateTrainingRequestInput,
  DecideTrainingRequestInput,
  EvaluateTrainingApplicationInput,
} from '../../shared/trainingGovernanceSchemas.js';
import {
  TRAINING_REQUEST_STATUS_LABELS,
  type TrainingEffectivenessSummary,
  type TrainingEvaluation,
  type TrainingRequest,
  type TrainingRequestStatus,
} from '../../shared/trainingGovernanceTypes.js';
import { HttpError } from '../middleware/errorHandler.js';
import { NotificationService } from '../services/notificationService.js';
import { AuditRepository } from './auditRepository.js';

interface TrainingRequestRow {
  id: number;
  employee_id: number;
  employee_name: string;
  employee_department: string;
  cycle_id: number;
  cycle_name: string;
  training_id: number | null;
  catalog_title: string | null;
  pdi_action_id: number | null;
  custom_title: string;
  provider: string;
  estimated_cost: number;
  justification: string;
  status: TrainingRequestStatus;
  manager_decision_by: string;
  manager_decision_at: string | null;
  hr_decision_by: string;
  hr_decision_at: string | null;
  decision_notes: string;
  created_at: string;
  updated_at: string;
}

interface TrainingEvaluationRow {
  id: number;
  training_id: number;
  training_title: string;
  employee_id: number;
  employee_name: string;
  pdi_action_id: number | null;
  reaction_score: number;
  nps_score: number;
  would_recommend: number;
  reaction_notes: string;
  application_score: number | null;
  application_notes: string;
  application_evaluated_by: string;
  application_evaluated_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapRequestRow(row: TrainingRequestRow): TrainingRequest {
  return {
    id: row.id,
    employeeId: row.employee_id,
    employeeName: row.employee_name,
    employeeDepartment: row.employee_department,
    cycleId: row.cycle_id,
    cycleName: row.cycle_name,
    trainingId: row.training_id ?? null,
    trainingTitle: row.catalog_title || row.custom_title,
    pdiActionId: row.pdi_action_id ?? null,
    provider: row.provider,
    estimatedCost: row.estimated_cost,
    justification: row.justification,
    status: row.status,
    requiresHrApproval: requiresHrBudgetApproval(row.estimated_cost),
    managerDecisionBy: row.manager_decision_by,
    managerDecisionAt: row.manager_decision_at ?? null,
    hrDecisionBy: row.hr_decision_by,
    hrDecisionAt: row.hr_decision_at ?? null,
    decisionNotes: row.decision_notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapEvaluationRow(row: TrainingEvaluationRow): TrainingEvaluation {
  return {
    id: row.id,
    trainingId: row.training_id,
    trainingTitle: row.training_title,
    employeeId: row.employee_id,
    employeeName: row.employee_name,
    pdiActionId: row.pdi_action_id ?? null,
    reactionScore: row.reaction_score,
    npsScore: row.nps_score,
    wouldRecommend: row.would_recommend === 1,
    reactionNotes: row.reaction_notes,
    applicationScore: row.application_score ?? null,
    applicationNotes: row.application_notes,
    applicationEvaluatedBy: row.application_evaluated_by,
    applicationEvaluatedAt: row.application_evaluated_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class TrainingGovernanceRepository {
  private readonly notifications: NotificationService;
  private readonly audit: AuditRepository;

  constructor(private readonly db: DatabaseSync) {
    this.notifications = new NotificationService(db);
    this.audit = new AuditRepository(db);
  }

  listRequests(filters?: {
    cycleId?: number;
    employeeId?: number;
    department?: string;
    status?: TrainingRequestStatus;
  }): TrainingRequest[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters?.cycleId) {
      conditions.push('tr.cycle_id = ?');
      params.push(filters.cycleId);
    }
    if (filters?.employeeId) {
      conditions.push('tr.employee_id = ?');
      params.push(filters.employeeId);
    }
    if (filters?.department) {
      conditions.push('e.department = ?');
      params.push(filters.department);
    }
    if (filters?.status) {
      conditions.push('tr.status = ?');
      params.push(filters.status);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT
          tr.*,
          e.name AS employee_name,
          e.department AS employee_department,
          c.name AS cycle_name,
          t.title AS catalog_title
        FROM training_requests tr
        INNER JOIN employees e ON e.id = tr.employee_id
        INNER JOIN cycles c ON c.id = tr.cycle_id
        LEFT JOIN trainings t ON t.id = tr.training_id
        ${whereClause}
        ORDER BY tr.created_at DESC, tr.id DESC
      `)
      .all(...params) as unknown as TrainingRequestRow[];

    return rows.map(mapRequestRow);
  }

  getRequestById(id: number): TrainingRequest | null {
    const row = this.db
      .prepare(`
        SELECT
          tr.*,
          e.name AS employee_name,
          e.department AS employee_department,
          c.name AS cycle_name,
          t.title AS catalog_title
        FROM training_requests tr
        INNER JOIN employees e ON e.id = tr.employee_id
        INNER JOIN cycles c ON c.id = tr.cycle_id
        LEFT JOIN trainings t ON t.id = tr.training_id
        WHERE tr.id = ?
      `)
      .get(id) as unknown as TrainingRequestRow | undefined;

    return row ? mapRequestRow(row) : null;
  }

  createRequest(input: CreateTrainingRequestInput): TrainingRequest {
    const empExists = this.db
      .prepare('SELECT id FROM employees WHERE id = ?')
      .get(input.employeeId);
    if (!empExists) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }
    const cycleExists = this.db
      .prepare('SELECT id FROM cycles WHERE id = ?')
      .get(input.cycleId);
    if (!cycleExists) {
      throw new HttpError(404, 'CYCLE_NOT_FOUND', 'Ciclo não encontrado.');
    }

    let customTitle = input.customTitle;
    let provider = input.provider;
    let estimatedCost = input.estimatedCost;

    if (input.trainingId) {
      const training = this.db
        .prepare('SELECT title, provider, cost FROM trainings WHERE id = ?')
        .get(input.trainingId) as
        | { title: string; provider: string; cost: number }
        | undefined;
      if (!training) {
        throw new HttpError(
          404,
          'TRAINING_NOT_FOUND',
          'Treinamento não encontrado.',
        );
      }
      if (!customTitle) customTitle = training.title;
      if (!provider) provider = training.provider;
      if (estimatedCost === 0 && training.cost > 0) estimatedCost = training.cost;
    }

    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO training_requests (
          employee_id, cycle_id, training_id, pdi_action_id, custom_title, provider,
          estimated_cost, justification, status, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_manager', ?, ?)
      `)
      .run(
        input.employeeId,
        input.cycleId,
        input.trainingId ?? null,
        input.pdiActionId ?? null,
        customTitle,
        provider,
        estimatedCost,
        input.justification,
        nowIso,
        nowIso,
      );

    return this.getRequestById(Number(res.lastInsertRowid))!;
  }

  decideRequest(id: number, input: DecideTrainingRequestInput): TrainingRequest {
    const existing = this.getRequestById(id);
    if (!existing) {
      throw new HttpError(
        404,
        'TRAINING_REQUEST_NOT_FOUND',
        'Solicitação de treinamento não encontrada.',
      );
    }

    const transition = resolveTrainingRequestTransition(
      existing.status,
      input.decision,
      input.actorRole,
      existing.estimatedCost,
    );
    if (!transition.allowed || !transition.nextStatus) {
      throw new HttpError(
        409,
        'INVALID_TRAINING_REQUEST_TRANSITION',
        transition.reason ?? 'Transição não permitida nesta solicitação.',
      );
    }

    if (input.decision === 'reject' && input.notes.trim().length < 3) {
      throw new HttpError(
        400,
        'COMMENT_REQUIRED',
        'Informe o motivo da reprovação (mínimo 3 caracteres).',
      );
    }

    const nowIso = new Date().toISOString();
    const nextStatus = transition.nextStatus;
    const isManagerStage = existing.status === 'pending_manager';

    const managerDecisionBy = isManagerStage
      ? input.actorName
      : existing.managerDecisionBy;
    const managerDecisionAt = isManagerStage
      ? nowIso
      : existing.managerDecisionAt;
    const hrDecisionBy =
      existing.status === 'pending_hr' ||
      (isManagerStage && input.actorRole === 'hr' && nextStatus === 'approved')
        ? input.actorName
        : existing.hrDecisionBy;
    const hrDecisionAt =
      existing.status === 'pending_hr' ||
      (isManagerStage && input.actorRole === 'hr' && nextStatus === 'approved')
        ? nowIso
        : existing.hrDecisionAt;

    this.db
      .prepare(`
        UPDATE training_requests
        SET
          status = ?,
          manager_decision_by = ?,
          manager_decision_at = ?,
          hr_decision_by = ?,
          hr_decision_at = ?,
          decision_notes = ?,
          updated_at = ?
        WHERE id = ?
      `)
      .run(
        nextStatus,
        managerDecisionBy,
        managerDecisionAt,
        hrDecisionBy,
        hrDecisionAt,
        input.notes.trim() || existing.decisionNotes,
        nowIso,
        id,
      );

    const updated = this.getRequestById(id)!;
    this.notifications.notifyTrainingRequestDecision({
      requestId: updated.id,
      employeeId: updated.employeeId,
      employeeName: updated.employeeName,
      trainingTitle: updated.trainingTitle,
      statusLabel: TRAINING_REQUEST_STATUS_LABELS[updated.status],
      actorName: input.actorName,
    });
    this.audit.record({
      entityType: 'training_request',
      entityId: updated.id,
      action: input.decision,
      actorName: input.actorName,
      actorRole: input.actorRole,
      summary: `Solicitação de treinamento "${updated.trainingTitle}" (${updated.employeeName}) -> ${TRAINING_REQUEST_STATUS_LABELS[updated.status]}.`,
    });
    return updated;
  }

  removeRequest(id: number): boolean {
    const res = this.db
      .prepare('DELETE FROM training_requests WHERE id = ?')
      .run(id);
    return Number(res.changes) > 0;
  }

  listEvaluations(filters?: {
    trainingId?: number;
    employeeId?: number;
  }): TrainingEvaluation[] {
    const conditions: string[] = [];
    const params: number[] = [];

    if (filters?.trainingId) {
      conditions.push('te.training_id = ?');
      params.push(filters.trainingId);
    }
    if (filters?.employeeId) {
      conditions.push('te.employee_id = ?');
      params.push(filters.employeeId);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT
          te.*,
          t.title AS training_title,
          e.name AS employee_name
        FROM training_evaluations te
        INNER JOIN trainings t ON t.id = te.training_id
        INNER JOIN employees e ON e.id = te.employee_id
        ${whereClause}
        ORDER BY te.created_at DESC, te.id DESC
      `)
      .all(...params) as unknown as TrainingEvaluationRow[];

    return rows.map(mapEvaluationRow);
  }

  getEvaluationById(id: number): TrainingEvaluation | null {
    const row = this.db
      .prepare(`
        SELECT
          te.*,
          t.title AS training_title,
          e.name AS employee_name
        FROM training_evaluations te
        INNER JOIN trainings t ON t.id = te.training_id
        INNER JOIN employees e ON e.id = te.employee_id
        WHERE te.id = ?
      `)
      .get(id) as unknown as TrainingEvaluationRow | undefined;

    return row ? mapEvaluationRow(row) : null;
  }

  createEvaluation(input: CreateTrainingEvaluationInput): TrainingEvaluation {
    const trainingExists = this.db
      .prepare('SELECT id FROM trainings WHERE id = ?')
      .get(input.trainingId);
    if (!trainingExists) {
      throw new HttpError(
        404,
        'TRAINING_NOT_FOUND',
        'Treinamento não encontrado.',
      );
    }
    const empExists = this.db
      .prepare('SELECT id FROM employees WHERE id = ?')
      .get(input.employeeId);
    if (!empExists) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }

    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO training_evaluations (
          training_id, employee_id, pdi_action_id, reaction_score, nps_score,
          would_recommend, reaction_notes, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.trainingId,
        input.employeeId,
        input.pdiActionId ?? null,
        input.reactionScore,
        input.npsScore,
        input.wouldRecommend ? 1 : 0,
        input.reactionNotes,
        nowIso,
        nowIso,
      );

    return this.getEvaluationById(Number(res.lastInsertRowid))!;
  }

  evaluateApplication(
    id: number,
    input: EvaluateTrainingApplicationInput,
  ): TrainingEvaluation | null {
    const existing = this.getEvaluationById(id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE training_evaluations
        SET
          application_score = ?,
          application_notes = ?,
          application_evaluated_by = ?,
          application_evaluated_at = ?,
          updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.applicationScore,
        input.applicationNotes,
        input.evaluatedBy,
        nowIso,
        nowIso,
        id,
      );

    return this.getEvaluationById(id);
  }

  listEffectivenessSummaries(): TrainingEffectivenessSummary[] {
    const evaluations = this.listEvaluations();
    const byTraining = new Map<
      number,
      { trainingId: number; trainingTitle: string; items: TrainingEvaluation[] }
    >();

    for (const ev of evaluations) {
      const group = byTraining.get(ev.trainingId) ?? {
        trainingId: ev.trainingId,
        trainingTitle: ev.trainingTitle,
        items: [],
      };
      group.items.push(ev);
      byTraining.set(ev.trainingId, group);
    }

    return Array.from(byTraining.values()).map((group) => {
      const count = group.items.length;
      const reactionSum = group.items.reduce((acc, i) => acc + i.reactionScore, 0);
      const recommendCount = group.items.filter((i) => i.wouldRecommend).length;
      const appItems = group.items.filter((i) => i.applicationScore !== null);
      const appSum = appItems.reduce(
        (acc, i) => acc + (i.applicationScore ?? 0),
        0,
      );

      return {
        trainingId: group.trainingId,
        trainingTitle: group.trainingTitle,
        evaluationCount: count,
        averageReactionScore: Number((reactionSum / count).toFixed(2)),
        nps: calculateNpsFromScores(group.items.map((i) => i.npsScore)),
        recommendPercent: Math.round((recommendCount / count) * 100),
        applicationEvaluationCount: appItems.length,
        averageApplicationScore:
          appItems.length > 0
            ? Number((appSum / appItems.length).toFixed(2))
            : null,
      };
    });
  }
}

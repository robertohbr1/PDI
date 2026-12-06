import type { DatabaseSync } from 'node:sqlite';
import {
  calculateObjectiveProgress,
  normalizeActionProgressAndStatus,
} from '../../shared/pdiMetrics.js';
import type {
  CreateActionInput,
  CreateCheckinInput,
  CreateObjectiveInput,
  UpdateActionInput,
  UpdateObjectiveInput,
} from '../../shared/schemas.js';
import type {
  CheckinAuthorRole,
  CheckinSentiment,
  CompetencyCategory,
  PdiAction,
  PdiCheckin,
  PdiObjectiveWithActions,
  PdiStatus,
  PriorityLevel,
} from '../../shared/types.js';
import { isPdiLockedForEditing } from '../../shared/workflow.js';
import { HttpError } from '../middleware/errorHandler.js';
import { mapActionRow, type ActionJoinedRow } from './pdiRepository.js';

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

export class PdiContentRepository {
  constructor(private readonly db: DatabaseSync) {}

  private assertNotLocked(pdiId: number): void {
    const row = this.db
      .prepare('SELECT status FROM pdis WHERE id = ?')
      .get(pdiId) as { status: PdiStatus } | undefined;
    if (row && isPdiLockedForEditing(row.status)) {
      throw new HttpError(
        409,
        'PDI_LOCKED_FOR_REVIEW',
        'Este PDI está aguardando validação do gestor e não pode ser editado até a decisão.',
      );
    }
  }

  private touchPdi(pdiId: number, nowIso: string = new Date().toISOString()): void {
    this.db.prepare('UPDATE pdis SET updated_at = ? WHERE id = ?').run(nowIso, pdiId);
  }

  private getActionJoinedById(id: number): PdiAction | null {
    const row = this.db
      .prepare(`
        SELECT
          a.*,
          t.title AS training_title,
          m.name AS mentor_employee_name
        FROM pdi_actions a
        LEFT JOIN trainings t ON t.id = a.training_id
        LEFT JOIN employees m ON m.id = a.mentor_employee_id
        WHERE a.id = ?
      `)
      .get(id) as unknown as ActionJoinedRow | undefined;

    return row ? mapActionRow(row) : null;
  }

  createObjective(pdiId: number, input: CreateObjectiveInput): PdiObjectiveWithActions | null {
    const pdi = this.db
      .prepare('SELECT id, status FROM pdis WHERE id = ?')
      .get(pdiId) as { id: number; status: PdiStatus } | undefined;
    if (!pdi) {
      return null;
    }
    this.assertNotLocked(pdiId);

    const nowIso = new Date().toISOString();
    const result = this.db
      .prepare(`
        INSERT INTO pdi_objectives
          (pdi_id, title, competency, competency_id, okr_id, category, success_indicator, priority, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        pdiId,
        input.title,
        input.competency,
        input.competencyId ?? null,
        input.okrId ?? null,
        input.category,
        input.successIndicator,
        input.priority,
        nowIso,
        nowIso,
      );

    this.touchPdi(pdiId, nowIso);

    const row = this.db
      .prepare(`
        SELECT o.*, okr.title AS okr_title
        FROM pdi_objectives o
        LEFT JOIN strategic_okrs okr ON okr.id = o.okr_id
        WHERE o.id = ?
      `)
      .get(Number(result.lastInsertRowid)) as unknown as ObjectiveRow;

    return {
      id: row.id,
      pdiId: row.pdi_id,
      title: row.title,
      competency: row.competency,
      competencyId: row.competency_id ?? null,
      okrId: row.okr_id ?? null,
      okrTitle: row.okr_title ?? null,
      category: row.category,
      successIndicator: row.success_indicator,
      priority: row.priority,
      progress: 0,
      actions: [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  updateObjective(id: number, input: UpdateObjectiveInput): PdiObjectiveWithActions | null {
    const existing = this.db
      .prepare('SELECT * FROM pdi_objectives WHERE id = ?')
      .get(id) as unknown as ObjectiveRow | undefined;
    if (!existing) {
      return null;
    }
    this.assertNotLocked(existing.pdi_id);

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE pdi_objectives
        SET title = ?, competency = ?, competency_id = ?, okr_id = ?, category = ?, success_indicator = ?, priority = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.title ?? existing.title,
        input.competency ?? existing.competency,
        input.competencyId !== undefined ? input.competencyId : existing.competency_id,
        input.okrId !== undefined ? input.okrId : existing.okr_id,
        input.category ?? existing.category,
        input.successIndicator ?? existing.success_indicator,
        input.priority ?? existing.priority,
        nowIso,
        id,
      );

    this.touchPdi(existing.pdi_id, nowIso);

    const updated = this.db
      .prepare(`
        SELECT o.*, okr.title AS okr_title
        FROM pdi_objectives o
        LEFT JOIN strategic_okrs okr ON okr.id = o.okr_id
        WHERE o.id = ?
      `)
      .get(id) as unknown as ObjectiveRow;
    const actionRows = this.db
      .prepare(`
        SELECT a.*, t.title AS training_title, m.name AS mentor_employee_name
        FROM pdi_actions a
        LEFT JOIN trainings t ON t.id = a.training_id
        LEFT JOIN employees m ON m.id = a.mentor_employee_id
        WHERE a.objective_id = ?
        ORDER BY a.due_date ASC, a.id ASC
      `)
      .all(id) as unknown as ActionJoinedRow[];
    const actions = actionRows.map((row) => mapActionRow(row));

    return {
      id: updated.id,
      pdiId: updated.pdi_id,
      title: updated.title,
      competency: updated.competency,
      competencyId: updated.competency_id ?? null,
      okrId: updated.okr_id ?? null,
      okrTitle: updated.okr_title ?? null,
      category: updated.category,
      successIndicator: updated.success_indicator,
      priority: updated.priority,
      progress: calculateObjectiveProgress(actions),
      actions,
      createdAt: updated.created_at,
      updatedAt: updated.updated_at,
    };
  }

  removeObjective(id: number): boolean {
    const existing = this.db
      .prepare('SELECT pdi_id FROM pdi_objectives WHERE id = ?')
      .get(id) as { pdi_id: number } | undefined;
    if (!existing) {
      return false;
    }
    this.assertNotLocked(existing.pdi_id);

    const result = this.db.prepare('DELETE FROM pdi_objectives WHERE id = ?').run(id);
    if (Number(result.changes) > 0) {
      this.touchPdi(existing.pdi_id);
      return true;
    }
    return false;
  }

  createAction(objectiveId: number, input: CreateActionInput): PdiAction | null {
    const objective = this.db
      .prepare('SELECT id, pdi_id FROM pdi_objectives WHERE id = ?')
      .get(objectiveId) as { id: number; pdi_id: number } | undefined;
    if (!objective) {
      return null;
    }
    this.assertNotLocked(objective.pdi_id);

    const nowIso = new Date().toISOString();
    const normalized = normalizeActionProgressAndStatus(
      input.status,
      input.progress,
      null,
      nowIso,
    );

    const result = this.db
      .prepare(`
        INSERT INTO pdi_actions
          (objective_id, title, description, model_70_20_10, due_date, status, progress, evidence_notes, training_id, mentor_employee_id, estimated_cost, completed_at, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        objectiveId,
        input.title,
        input.description,
        input.model702010,
        input.dueDate,
        normalized.status,
        normalized.progress,
        input.evidenceNotes,
        input.trainingId ?? null,
        input.mentorEmployeeId ?? null,
        input.estimatedCost ?? 0,
        normalized.completedAt,
        nowIso,
        nowIso,
      );

    this.touchPdi(objective.pdi_id, nowIso);
    return this.getActionJoinedById(Number(result.lastInsertRowid));
  }

  updateAction(id: number, input: UpdateActionInput): PdiAction | null {
    const existing = this.db
      .prepare(`
        SELECT a.*, o.pdi_id AS pdi_id
        FROM pdi_actions a
        INNER JOIN pdi_objectives o ON o.id = a.objective_id
        WHERE a.id = ?
      `)
      .get(id) as unknown as (ActionJoinedRow & { pdi_id: number }) | undefined;

    if (!existing) {
      return null;
    }
    this.assertNotLocked(existing.pdi_id);

    const nowIso = new Date().toISOString();
    const nextStatus = input.status ?? existing.status;
    let nextProgress = input.progress ?? existing.progress;

    if (
      input.status !== undefined &&
      input.progress === undefined &&
      input.status !== 'completed' &&
      existing.progress === 100
    ) {
      nextProgress = input.status === 'not_started' ? 0 : 50;
    }

    const normalized = normalizeActionProgressAndStatus(
      nextStatus,
      nextProgress,
      existing.completed_at,
      nowIso,
    );

    this.db
      .prepare(`
        UPDATE pdi_actions
        SET title = ?, description = ?, model_70_20_10 = ?, due_date = ?, status = ?, progress = ?, evidence_notes = ?, training_id = ?, mentor_employee_id = ?, estimated_cost = ?, completed_at = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.title ?? existing.title,
        input.description ?? existing.description,
        input.model702010 ?? existing.model_70_20_10,
        input.dueDate ?? existing.due_date,
        normalized.status,
        normalized.progress,
        input.evidenceNotes ?? existing.evidence_notes,
        input.trainingId !== undefined ? input.trainingId : existing.training_id,
        input.mentorEmployeeId !== undefined
          ? input.mentorEmployeeId
          : existing.mentor_employee_id,
        input.estimatedCost !== undefined ? input.estimatedCost : existing.estimated_cost,
        normalized.completedAt,
        nowIso,
        id,
      );

    this.touchPdi(existing.pdi_id, nowIso);
    return this.getActionJoinedById(id);
  }

  removeAction(id: number): boolean {
    const existing = this.db
      .prepare(`
        SELECT o.pdi_id AS pdi_id
        FROM pdi_actions a
        INNER JOIN pdi_objectives o ON o.id = a.objective_id
        WHERE a.id = ?
      `)
      .get(id) as { pdi_id: number } | undefined;

    if (!existing) {
      return false;
    }
    this.assertNotLocked(existing.pdi_id);

    const result = this.db.prepare('DELETE FROM pdi_actions WHERE id = ?').run(id);
    if (Number(result.changes) > 0) {
      this.touchPdi(existing.pdi_id);
      return true;
    }
    return false;
  }

  createCheckin(pdiId: number, input: CreateCheckinInput): PdiCheckin | null {
    const pdiExists = this.db.prepare('SELECT id FROM pdis WHERE id = ?').get(pdiId);
    if (!pdiExists) {
      return null;
    }

    const nowIso = new Date().toISOString();
    const result = this.db
      .prepare(`
        INSERT INTO pdi_checkins (pdi_id, checkin_date, author_name, author_role, summary, achievements, blockers, next_steps, sentiment, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        pdiId,
        input.checkinDate,
        input.authorName,
        input.authorRole,
        input.summary,
        input.achievements,
        input.blockers,
        input.nextSteps,
        input.sentiment,
        nowIso,
      );

    this.touchPdi(pdiId, nowIso);

    const row = this.db
      .prepare('SELECT * FROM pdi_checkins WHERE id = ?')
      .get(Number(result.lastInsertRowid)) as unknown as CheckinRow;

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

  removeCheckin(id: number): boolean {
    const existing = this.db
      .prepare('SELECT pdi_id FROM pdi_checkins WHERE id = ?')
      .get(id) as { pdi_id: number } | undefined;

    if (!existing) {
      return false;
    }

    const result = this.db.prepare('DELETE FROM pdi_checkins WHERE id = ?').run(id);
    if (Number(result.changes) > 0) {
      this.touchPdi(existing.pdi_id);
      return true;
    }
    return false;
  }
}

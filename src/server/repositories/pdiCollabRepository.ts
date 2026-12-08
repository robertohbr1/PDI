import type { DatabaseSync } from 'node:sqlite';
import type {
  CreateChangeRequestInput,
  CreatePdiCommentInput,
  CreateSupportCommitmentInput,
  DecideChangeRequestInput,
  DecidePdiCommentInput,
  UpdateSupportCommitmentInput,
} from '../../shared/journeySchemas.js';
import type {
  PdiChangeRequest,
  PdiChangeRequestStatus,
  PdiComment,
  PdiCommentStatus,
  PdiCommentType,
  PdiSupportCommitment,
  PdiVersion,
  SupportCommitmentCategory,
  SupportCommitmentStatus,
} from '../../shared/journeyTypes.js';
import {
  computePdiVersionDiff,
  type PdiVersionDiffResult,
  type PdiVersionSnapshot,
} from '../../shared/pdiVersionDiff.js';
import type { PersonaRole } from '../../shared/types.js';
import { HttpError } from '../middleware/errorHandler.js';
import { AuditRepository } from './auditRepository.js';
import { PdiRepository } from './pdiRepository.js';
import { NotificationService } from '../services/notificationService.js';

interface CommentRow {
  id: number;
  pdi_id: number;
  objective_id: number | null;
  objective_title: string | null;
  action_id: number | null;
  action_title: string | null;
  parent_comment_id: number | null;
  author_name: string;
  author_role: PersonaRole;
  comment_type: PdiCommentType;
  content: string;
  suggested_text: string;
  status: PdiCommentStatus;
  decided_by: string;
  decided_at: string | null;
  created_at: string;
  updated_at: string;
}

interface VersionRow {
  id: number;
  pdi_id: number;
  version_number: number;
  trigger_event: string;
  actor_name: string;
  actor_role: PersonaRole;
  snapshot_json: string;
  created_at: string;
}

interface SupportRow {
  id: number;
  pdi_id: number;
  category: SupportCommitmentCategory;
  description: string;
  status: SupportCommitmentStatus;
  owner_name: string;
  manager_notes: string;
  due_date: string | null;
  created_at: string;
  updated_at: string;
}

interface ChangeRequestRow {
  id: number;
  pdi_id: number;
  requested_by_employee_id: number;
  requested_by_name: string;
  reason: string;
  proposed_changes: string;
  status: PdiChangeRequestStatus;
  decision_by_name: string;
  decision_notes: string;
  decided_at: string | null;
  created_at: string;
  updated_at: string;
}

function mapCommentRow(row: CommentRow): PdiComment {
  return {
    id: row.id,
    pdiId: row.pdi_id,
    objectiveId: row.objective_id,
    objectiveTitle: row.objective_title,
    actionId: row.action_id,
    actionTitle: row.action_title,
    parentCommentId: row.parent_comment_id,
    authorName: row.author_name,
    authorRole: row.author_role,
    commentType: row.comment_type,
    content: row.content,
    suggestedText: row.suggested_text,
    status: row.status,
    decidedBy: row.decided_by,
    decidedAt: row.decided_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSupportRow(row: SupportRow): PdiSupportCommitment {
  return {
    id: row.id,
    pdiId: row.pdi_id,
    category: row.category,
    description: row.description,
    status: row.status,
    ownerName: row.owner_name,
    managerNotes: row.manager_notes,
    dueDate: row.due_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapChangeRequestRow(row: ChangeRequestRow): PdiChangeRequest {
  return {
    id: row.id,
    pdiId: row.pdi_id,
    requestedByEmployeeId: row.requested_by_employee_id,
    requestedByName: row.requested_by_name,
    reason: row.reason,
    proposedChanges: row.proposed_changes,
    status: row.status,
    decisionByName: row.decision_by_name,
    decisionNotes: row.decision_notes,
    decidedAt: row.decided_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PdiCollabRepository {
  private readonly pdiRepo: PdiRepository;
  private readonly audit: AuditRepository;
  private readonly notifications: NotificationService;

  constructor(private readonly db: DatabaseSync) {
    this.pdiRepo = new PdiRepository(db);
    this.audit = new AuditRepository(db);
    this.notifications = new NotificationService(db);
  }

  private ensurePdiExists(pdiId: number): { id: number; employeeId: number; employeeName: string; managerName: string; title: string; status: string } {
    const row = this.db
      .prepare(`
        SELECT p.id, p.employee_id, e.name AS employee_name, e.manager_name, p.title, p.status
        FROM pdis p
        INNER JOIN employees e ON e.id = p.employee_id
        WHERE p.id = ?
      `)
      .get(pdiId) as
      | { id: number; employee_id: number; employee_name: string; manager_name: string; title: string; status: string }
      | undefined;

    if (!row) {
      throw new HttpError(404, 'PDI_NOT_FOUND', 'PDI não encontrado.');
    }
    return {
      id: row.id,
      employeeId: row.employee_id,
      employeeName: row.employee_name,
      managerName: row.manager_name,
      title: row.title,
      status: row.status,
    };
  }

  listComments(pdiId: number): PdiComment[] {
    this.ensurePdiExists(pdiId);
    const rows = this.db
      .prepare(`
        SELECT c.*, o.title AS objective_title, a.title AS action_title
        FROM pdi_comments c
        LEFT JOIN pdi_objectives o ON o.id = c.objective_id
        LEFT JOIN pdi_actions a ON a.id = c.action_id
        WHERE c.pdi_id = ?
        ORDER BY c.created_at ASC, c.id ASC
      `)
      .all(pdiId) as unknown as CommentRow[];
    return rows.map(mapCommentRow);
  }

  createComment(pdiId: number, input: CreatePdiCommentInput): PdiComment {
    this.ensurePdiExists(pdiId);
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO pdi_comments (
          pdi_id, objective_id, action_id, parent_comment_id, author_name, author_role,
          comment_type, content, suggested_text, status, decided_by, decided_at, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', '', NULL, ?, ?)
      `)
      .run(
        pdiId,
        input.objectiveId ?? null,
        input.actionId ?? null,
        input.parentCommentId ?? null,
        input.authorName,
        input.authorRole,
        input.commentType,
        input.content,
        input.suggestedText ?? '',
        nowIso,
        nowIso,
      );

    const createdId = Number(res.lastInsertRowid);
    const row = this.db
      .prepare(`
        SELECT c.*, o.title AS objective_title, a.title AS action_title
        FROM pdi_comments c
        LEFT JOIN pdi_objectives o ON o.id = c.objective_id
        LEFT JOIN pdi_actions a ON a.id = c.action_id
        WHERE c.id = ?
      `)
      .get(createdId) as unknown as CommentRow;
    return mapCommentRow(row);
  }

  decideComment(commentId: number, input: DecidePdiCommentInput): PdiComment {
    const existing = this.db
      .prepare('SELECT id FROM pdi_comments WHERE id = ?')
      .get(commentId) as { id: number } | undefined;
    if (!existing) {
      throw new HttpError(404, 'COMMENT_NOT_FOUND', 'Comentário/sugestão não encontrado.');
    }

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE pdi_comments
        SET status = ?, decided_by = ?, decided_at = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(input.decision, input.actorName, nowIso, nowIso, commentId);

    const row = this.db
      .prepare(`
        SELECT c.*, o.title AS objective_title, a.title AS action_title
        FROM pdi_comments c
        LEFT JOIN pdi_objectives o ON o.id = c.objective_id
        LEFT JOIN pdi_actions a ON a.id = c.action_id
        WHERE c.id = ?
      `)
      .get(commentId) as unknown as CommentRow;
    return mapCommentRow(row);
  }

  removeComment(commentId: number): boolean {
    const res = this.db.prepare('DELETE FROM pdi_comments WHERE id = ?').run(commentId);
    return res.changes > 0;
  }

  createVersionSnapshot(
    pdiId: number,
    triggerEvent: string,
    actorName: string,
    actorRole: PersonaRole,
  ): PdiVersion {
    const detail = this.pdiRepo.getDetail(pdiId);
    if (!detail) {
      throw new HttpError(404, 'PDI_NOT_FOUND', 'PDI não encontrado.');
    }

    const maxRow = this.db
      .prepare('SELECT COALESCE(MAX(version_number), 0) AS max_ver FROM pdi_versions WHERE pdi_id = ?')
      .get(pdiId) as { max_ver: number };
    const nextVersion = maxRow.max_ver + 1;

    const snapshot: PdiVersionSnapshot = {
      title: detail.title,
      careerGoal: detail.careerGoal,
      careerAspirations: detail.careerAspirations,
      motivators: detail.motivators,
      energyDrainers: detail.energyDrainers,
      strengths: detail.strengths,
      improvementAreas: detail.improvementAreas,
      status: detail.status,
      objectives: detail.objectives.map((obj) => ({
        id: obj.id,
        title: obj.title,
        competency: obj.competency,
        priority: obj.priority,
        successIndicator: obj.successIndicator,
        actions: obj.actions.map((act) => ({
          id: act.id,
          title: act.title,
          model702010: act.model702010,
          dueDate: act.dueDate,
          status: act.status,
          progress: act.progress,
        })),
      })),
    };

    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO pdi_versions (pdi_id, version_number, trigger_event, actor_name, actor_role, snapshot_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(pdiId, nextVersion, triggerEvent, actorName, actorRole, JSON.stringify(snapshot), nowIso);

    return {
      id: Number(res.lastInsertRowid),
      pdiId,
      versionNumber: nextVersion,
      triggerEvent,
      actorName,
      actorRole,
      snapshot,
      createdAt: nowIso,
    };
  }

  listVersions(pdiId: number): PdiVersion[] {
    this.ensurePdiExists(pdiId);
    const rows = this.db
      .prepare('SELECT * FROM pdi_versions WHERE pdi_id = ? ORDER BY version_number DESC')
      .all(pdiId) as unknown as VersionRow[];
    return rows.map((row) => ({
      id: row.id,
      pdiId: row.pdi_id,
      versionNumber: row.version_number,
      triggerEvent: row.trigger_event,
      actorName: row.actor_name,
      actorRole: row.actor_role,
      snapshot: JSON.parse(row.snapshot_json) as PdiVersionSnapshot,
      createdAt: row.created_at,
    }));
  }

  diffVersions(pdiId: number, fromVersion: number, toVersion: number): PdiVersionDiffResult {
    const versions = this.listVersions(pdiId);
    const fromItem = versions.find((v) => v.versionNumber === fromVersion);
    const toItem = versions.find((v) => v.versionNumber === toVersion);
    if (!fromItem || !toItem) {
      throw new HttpError(404, 'VERSION_NOT_FOUND', 'Versão solicitada não encontrada para este PDI.');
    }
    return computePdiVersionDiff(
      fromItem.versionNumber,
      fromItem.snapshot,
      toItem.versionNumber,
      toItem.snapshot,
    );
  }

  listSupportCommitments(pdiId: number): PdiSupportCommitment[] {
    this.ensurePdiExists(pdiId);
    const rows = this.db
      .prepare('SELECT * FROM pdi_support_commitments WHERE pdi_id = ? ORDER BY id ASC')
      .all(pdiId) as unknown as SupportRow[];
    return rows.map(mapSupportRow);
  }

  createSupportCommitment(
    pdiId: number,
    input: CreateSupportCommitmentInput,
  ): PdiSupportCommitment {
    const meta = this.ensurePdiExists(pdiId);
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO pdi_support_commitments (
          pdi_id, category, description, status, owner_name, manager_notes, due_date, created_at, updated_at
        )
        VALUES (?, ?, ?, 'requested', ?, '', ?, ?, ?)
      `)
      .run(
        pdiId,
        input.category,
        input.description,
        input.ownerName || meta.managerName,
        input.dueDate ?? null,
        nowIso,
        nowIso,
      );

    const row = this.db
      .prepare('SELECT * FROM pdi_support_commitments WHERE id = ?')
      .get(Number(res.lastInsertRowid)) as unknown as SupportRow;
    return mapSupportRow(row);
  }

  updateSupportCommitment(
    id: number,
    input: UpdateSupportCommitmentInput,
  ): PdiSupportCommitment | null {
    const existing = this.db
      .prepare('SELECT * FROM pdi_support_commitments WHERE id = ?')
      .get(id) as unknown as SupportRow | undefined;
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE pdi_support_commitments
        SET status = ?, manager_notes = ?, description = ?, due_date = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.status ?? existing.status,
        input.managerNotes ?? existing.manager_notes,
        input.description ?? existing.description,
        input.dueDate !== undefined ? input.dueDate : existing.due_date,
        nowIso,
        id,
      );

    const updated = this.db
      .prepare('SELECT * FROM pdi_support_commitments WHERE id = ?')
      .get(id) as unknown as SupportRow;
    return mapSupportRow(updated);
  }

  removeSupportCommitment(id: number): boolean {
    const res = this.db.prepare('DELETE FROM pdi_support_commitments WHERE id = ?').run(id);
    return res.changes > 0;
  }

  listChangeRequests(pdiId: number): PdiChangeRequest[] {
    this.ensurePdiExists(pdiId);
    const rows = this.db
      .prepare('SELECT * FROM pdi_change_requests WHERE pdi_id = ? ORDER BY created_at DESC, id DESC')
      .all(pdiId) as unknown as ChangeRequestRow[];
    return rows.map(mapChangeRequestRow);
  }

  createChangeRequest(pdiId: number, input: CreateChangeRequestInput): PdiChangeRequest {
    const meta = this.ensurePdiExists(pdiId);
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO pdi_change_requests (
          pdi_id, requested_by_employee_id, requested_by_name, reason, proposed_changes,
          status, decision_by_name, decision_notes, decided_at, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, 'pending', '', '', NULL, ?, ?)
      `)
      .run(
        pdiId,
        input.requestedByEmployeeId,
        input.requestedByName,
        input.reason,
        input.proposedChanges,
        nowIso,
        nowIso,
      );

    const createdId = Number(res.lastInsertRowid);
    this.notifications.notifyGeneric({
      recipientRole: 'manager',
      recipientName: meta.managerName,
      kind: 'pdi_change_requested',
      title: `Pedido de revisão de PDI: ${input.requestedByName}`,
      message: `${input.requestedByName} solicitou revisão no PDI "${meta.title}": ${input.reason}`,
      link: `/pdis/${pdiId}`,
      dedupeKey: `chg_req_${createdId}`,
    });

    const row = this.db
      .prepare('SELECT * FROM pdi_change_requests WHERE id = ?')
      .get(createdId) as unknown as ChangeRequestRow;
    return mapChangeRequestRow(row);
  }

  decideChangeRequest(
    requestId: number,
    input: DecideChangeRequestInput,
  ): PdiChangeRequest {
    const existing = this.db
      .prepare('SELECT * FROM pdi_change_requests WHERE id = ?')
      .get(requestId) as unknown as ChangeRequestRow | undefined;
    if (!existing) {
      throw new HttpError(404, 'CHANGE_REQUEST_NOT_FOUND', 'Pedido de revisão não encontrado.');
    }
    if (existing.status !== 'pending') {
      throw new HttpError(
        409,
        'CHANGE_REQUEST_ALREADY_DECIDED',
        'Este pedido de revisão já foi decidido.',
      );
    }

    const meta = this.ensurePdiExists(existing.pdi_id);
    const nowIso = new Date().toISOString();

    this.db.exec('BEGIN');
    try {
      this.db
        .prepare(`
          UPDATE pdi_change_requests
          SET status = ?, decision_by_name = ?, decision_notes = ?, decided_at = ?, updated_at = ?
          WHERE id = ?
        `)
        .run(input.decision, input.decisionByName, input.decisionNotes ?? '', nowIso, nowIso, requestId);

      if (input.decision === 'approved') {
        this.db
          .prepare("UPDATE pdis SET status = 'returned', updated_at = ? WHERE id = ?")
          .run(nowIso, existing.pdi_id);
        this.db
          .prepare(`
            INSERT INTO pdi_workflow_events (pdi_id, action, from_status, to_status, actor_name, actor_role, comment, created_at)
            VALUES (?, 'returned', ?, 'returned', ?, 'manager', ?, ?)
          `)
          .run(
            existing.pdi_id,
            meta.status,
            input.decisionByName,
            `Revisão autorizada a pedido do avaliado: ${input.decisionNotes || existing.reason}`,
            nowIso,
          );
      }
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    if (input.decision === 'approved') {
      this.createVersionSnapshot(
        existing.pdi_id,
        'change_request_approved',
        input.decisionByName,
        'manager',
      );
    }

    this.audit.record({
      entityType: 'pdi',
      entityId: existing.pdi_id,
      action: `change_request_${input.decision}`,
      actorName: input.decisionByName,
      actorRole: 'manager',
      summary: `Pedido de revisão #${requestId} do PDI "${meta.title}" ${input.decision === 'approved' ? 'aprovado' : 'recusado'}.`,
    });

    this.notifications.notifyGeneric({
      recipientRole: 'employee',
      recipientName: meta.employeeName,
      recipientEmployeeId: meta.employeeId,
      kind: 'pdi_change_decided',
      title: `Pedido de revisão ${input.decision === 'approved' ? 'aprovado' : 'recusado'}`,
      message:
        input.decision === 'approved'
          ? `Seu PDI "${meta.title}" foi liberado para ajustes conforme solicitado.`
          : `Seu pedido de revisão em "${meta.title}" foi recusado: ${input.decisionNotes}`,
      link: `/pdis/${existing.pdi_id}`,
      dedupeKey: `chg_decided_${requestId}`,
    });

    const row = this.db
      .prepare('SELECT * FROM pdi_change_requests WHERE id = ?')
      .get(requestId) as unknown as ChangeRequestRow;
    return mapChangeRequestRow(row);
  }
}

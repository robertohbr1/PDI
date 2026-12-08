import type { DatabaseSync } from 'node:sqlite';
import {
  computeRecognitionRatio,
  evaluateFeedbackQuality,
} from '../../shared/feedbackCoach.js';
import type {
  ParsedCreateContinuousFeedbackInput,
  ParsedCreateFeedbackRequestInput,
  ParsedRespondFeedbackInput,
  UpdateContinuousFeedbackInput,
} from '../../shared/feedbackSchemas.js';
import {
  FEEDBACK_KIND_LABELS,
  type ContinuousFeedback,
  type FeedbackAnalytics,
  type FeedbackDirection,
  type FeedbackFramework,
  type FeedbackKind,
  type FeedbackPdiOriginItem,
  type FeedbackRequest,
  type FeedbackRequestStatus,
  type FeedbackSeverity,
  type FeedbackVisibility,
} from '../../shared/feedbackTypes.js';
import type { PersonaRole } from '../../shared/types.js';
import { HttpError } from '../middleware/errorHandler.js';
import { NotificationService } from '../services/notificationService.js';
import { AuditRepository } from './auditRepository.js';
import { EmployeeRepository } from './employeeRepository.js';

interface FeedbackRow {
  id: number;
  employee_id: number;
  employee_name: string;
  employee_department: string;
  author_name: string;
  author_role: PersonaRole;
  kind: FeedbackKind;
  framework: FeedbackFramework;
  visibility: FeedbackVisibility;
  direction: FeedbackDirection;
  severity: FeedbackSeverity;
  competency_id: number | null;
  competency_name: string | null;
  cycle_id: number | null;
  cycle_name: string | null;
  request_id: number | null;
  situation: string;
  behavior: string;
  impact: string;
  feedforward: string;
  values_tags: string;
  acknowledged_at: string | null;
  acknowledged_by: string;
  employee_response: string;
  employee_responded_at: string | null;
  helpful_rating: number | null;
  converted_objective_id: number | null;
  converted_pdi_id: number | null;
  obj_pdi_id: number | null;
  created_at: string;
  updated_at: string;
}

interface FeedbackRequestRow {
  id: number;
  requester_employee_id: number;
  requester_employee_name: string;
  requester_department: string;
  responder_name: string;
  responder_role: PersonaRole;
  cycle_id: number | null;
  cycle_name: string | null;
  competency_id: number | null;
  competency_name: string | null;
  context: string;
  questions: string;
  due_date: string;
  status: FeedbackRequestStatus;
  fulfilled_feedback_id: number | null;
  created_at: string;
  updated_at: string;
}

function parseValuesTags(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

function inferDirection(authorRole: PersonaRole): FeedbackDirection {
  if (authorRole === 'manager') return 'manager_to_employee';
  if (authorRole === 'hr') return 'hr_to_employee';
  return 'employee_to_manager';
}

function mapFeedbackRow(
  row: FeedbackRow,
  linkedPdiIds: number[],
): ContinuousFeedback {
  const valuesTags = parseValuesTags(row.values_tags);
  const resolvedPdiId = row.converted_pdi_id ?? row.obj_pdi_id ?? null;
  const allPdiIds = Array.from(
    new Set(
      resolvedPdiId !== null ? [...linkedPdiIds, resolvedPdiId] : linkedPdiIds,
    ),
  ).sort((a, b) => a - b);

  const report = evaluateFeedbackQuality({
    kind: row.kind,
    framework: row.framework,
    situation: row.situation,
    behavior: row.behavior,
    impact: row.impact,
    feedforward: row.feedforward,
    competencyId: row.competency_id ?? null,
    valuesTags,
  });

  return {
    id: row.id,
    employeeId: row.employee_id,
    employeeName: row.employee_name,
    employeeDepartment: row.employee_department,
    authorName: row.author_name,
    authorRole: row.author_role,
    kind: row.kind,
    framework: row.framework,
    visibility: row.visibility,
    direction: row.direction,
    severity: row.severity,
    competencyId: row.competency_id ?? null,
    competencyName: row.competency_name ?? null,
    cycleId: row.cycle_id ?? null,
    cycleName: row.cycle_name ?? null,
    requestId: row.request_id ?? null,
    situation: row.situation,
    behavior: row.behavior,
    impact: row.impact,
    feedforward: row.feedforward,
    valuesTags,
    acknowledgedAt: row.acknowledged_at ?? null,
    acknowledgedBy: row.acknowledged_by,
    employeeResponse: row.employee_response,
    employeeRespondedAt: row.employee_responded_at ?? null,
    helpfulRating: row.helpful_rating ?? null,
    qualityScore: report.score,
    convertedObjectiveId: row.converted_objective_id ?? null,
    convertedPdiId: allPdiIds[0] ?? resolvedPdiId,
    linkedPdiIds: allPdiIds,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapFeedbackRequestRow(row: FeedbackRequestRow): FeedbackRequest {
  return {
    id: row.id,
    requesterEmployeeId: row.requester_employee_id,
    requesterEmployeeName: row.requester_employee_name,
    requesterDepartment: row.requester_department,
    responderName: row.responder_name,
    responderRole: row.responder_role,
    cycleId: row.cycle_id ?? null,
    cycleName: row.cycle_name ?? null,
    competencyId: row.competency_id ?? null,
    competencyName: row.competency_name ?? null,
    context: row.context,
    questions: row.questions,
    dueDate: row.due_date,
    status: row.status,
    fulfilledFeedbackId: row.fulfilled_feedback_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class FeedbackRepository {
  private readonly employees: EmployeeRepository;
  private readonly notifications: NotificationService;
  private readonly audit: AuditRepository;

  constructor(private readonly db: DatabaseSync) {
    this.employees = new EmployeeRepository(db);
    this.notifications = new NotificationService(db);
    this.audit = new AuditRepository(db);
  }

  private getLinkedPdiIdsMap(feedbackIds?: number[]): Map<number, number[]> {
    const map = new Map<number, number[]>();
    if (feedbackIds && feedbackIds.length === 0) {
      return map;
    }

    const rows = feedbackIds
      ? (this.db
          .prepare(
            `SELECT feedback_id, pdi_id FROM feedback_pdi_links WHERE feedback_id IN (${feedbackIds.map(() => '?').join(', ')})`,
          )
          .all(...feedbackIds) as unknown as Array<{
          feedback_id: number;
          pdi_id: number;
        }>)
      : (this.db
          .prepare('SELECT feedback_id, pdi_id FROM feedback_pdi_links')
          .all() as unknown as Array<{
          feedback_id: number;
          pdi_id: number;
        }>);

    for (const r of rows) {
      const list = map.get(r.feedback_id) ?? [];
      list.push(r.pdi_id);
      map.set(r.feedback_id, list);
    }
    return map;
  }

  listFeedbacks(filters?: {
    employeeId?: number;
    department?: string;
    kind?: FeedbackKind;
    framework?: FeedbackFramework;
    visibility?: FeedbackVisibility;
    cycleId?: number;
    viewerRole?: PersonaRole;
    pendingPdiOnly?: boolean;
    authorName?: string;
  }): ContinuousFeedback[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters?.employeeId) {
      conditions.push('f.employee_id = ?');
      params.push(filters.employeeId);
    }
    if (filters?.department) {
      conditions.push('e.department = ?');
      params.push(filters.department);
    }
    if (filters?.kind) {
      conditions.push('f.kind = ?');
      params.push(filters.kind);
    }
    if (filters?.framework) {
      conditions.push('f.framework = ?');
      params.push(filters.framework);
    }
    if (filters?.cycleId) {
      conditions.push('f.cycle_id = ?');
      params.push(filters.cycleId);
    }
    if (filters?.authorName) {
      conditions.push('LOWER(f.author_name) = LOWER(?)');
      params.push(filters.authorName);
    }

    if (filters?.viewerRole === 'employee') {
      conditions.push("f.visibility = 'shared'");
    } else if (filters?.visibility) {
      conditions.push('f.visibility = ?');
      params.push(filters.visibility);
    }

    if (filters?.pendingPdiOnly) {
      conditions.push("f.visibility = 'shared'");
      conditions.push("f.kind IN ('constructive', 'feedforward', 'coaching')");
      conditions.push('f.converted_pdi_id IS NULL');
      conditions.push('f.converted_objective_id IS NULL');
      conditions.push(
        'NOT EXISTS (SELECT 1 FROM feedback_pdi_links l WHERE l.feedback_id = f.id)',
      );
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT
          f.*,
          e.name AS employee_name,
          e.department AS employee_department,
          comp.name AS competency_name,
          c.name AS cycle_name,
          obj.pdi_id AS obj_pdi_id
        FROM continuous_feedbacks f
        INNER JOIN employees e ON e.id = f.employee_id
        LEFT JOIN competencies comp ON comp.id = f.competency_id
        LEFT JOIN cycles c ON c.id = f.cycle_id
        LEFT JOIN pdi_objectives obj ON obj.id = f.converted_objective_id
        ${whereClause}
        ORDER BY f.created_at DESC, f.id DESC
      `)
      .all(...params) as unknown as FeedbackRow[];

    const linkMap = this.getLinkedPdiIdsMap(rows.map((r) => r.id));
    return rows.map((row) => mapFeedbackRow(row, linkMap.get(row.id) ?? []));
  }

  getFeedbackById(id: number): ContinuousFeedback | null {
    const row = this.db
      .prepare(`
        SELECT
          f.*,
          e.name AS employee_name,
          e.department AS employee_department,
          comp.name AS competency_name,
          c.name AS cycle_name,
          obj.pdi_id AS obj_pdi_id
        FROM continuous_feedbacks f
        INNER JOIN employees e ON e.id = f.employee_id
        LEFT JOIN competencies comp ON comp.id = f.competency_id
        LEFT JOIN cycles c ON c.id = f.cycle_id
        LEFT JOIN pdi_objectives obj ON obj.id = f.converted_objective_id
        WHERE f.id = ?
      `)
      .get(id) as unknown as FeedbackRow | undefined;

    if (!row) return null;
    const linkMap = this.getLinkedPdiIdsMap([row.id]);
    return mapFeedbackRow(row, linkMap.get(row.id) ?? []);
  }

  createFeedback(input: ParsedCreateContinuousFeedbackInput): ContinuousFeedback {
    const employee = this.employees.getById(input.employeeId);
    if (!employee) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }

    if (input.cycleId !== null) {
      const cycle = this.db
        .prepare('SELECT id FROM cycles WHERE id = ?')
        .get(input.cycleId);
      if (!cycle) {
        throw new HttpError(404, 'CYCLE_NOT_FOUND', 'Ciclo não encontrado.');
      }
    }

    if (input.competencyId !== null) {
      const comp = this.db
        .prepare('SELECT id FROM competencies WHERE id = ?')
        .get(input.competencyId);
      if (!comp) {
        throw new HttpError(
          404,
          'COMPETENCY_NOT_FOUND',
          'Competência não encontrada.',
        );
      }
    }

    if (input.requestId !== null) {
      const reqRow = this.db
        .prepare('SELECT id, status FROM feedback_requests WHERE id = ?')
        .get(input.requestId) as { id: number; status: FeedbackRequestStatus } | undefined;
      if (!reqRow) {
        throw new HttpError(
          404,
          'FEEDBACK_REQUEST_NOT_FOUND',
          'Solicitação de feedback não encontrada.',
        );
      }
    }

    const direction = input.direction ?? inferDirection(input.authorRole);
    const nowIso = new Date().toISOString();

    this.db.exec('BEGIN');
    let createdId = 0;
    try {
      const res = this.db
        .prepare(`
          INSERT INTO continuous_feedbacks (
            employee_id, author_name, author_role, kind, framework, visibility, direction, severity,
            competency_id, cycle_id, request_id, situation, behavior, impact, feedforward, values_tags,
            created_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          input.employeeId,
          input.authorName,
          input.authorRole,
          input.kind,
          input.framework,
          input.visibility,
          direction,
          input.severity,
          input.competencyId ?? null,
          input.cycleId ?? null,
          input.requestId ?? null,
          input.situation,
          input.behavior,
          input.impact,
          input.feedforward,
          JSON.stringify(input.valuesTags),
          nowIso,
          nowIso,
        );
      createdId = Number(res.lastInsertRowid);

      if (input.requestId !== null) {
        this.db
          .prepare(`
            UPDATE feedback_requests
            SET status = 'fulfilled', fulfilled_feedback_id = ?, updated_at = ?
            WHERE id = ?
          `)
          .run(createdId, nowIso, input.requestId);
      }

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    const created = this.getFeedbackById(createdId)!;

    if (created.visibility === 'shared') {
      this.notifications.notifyFeedbackReceived({
        feedbackId: created.id,
        employeeId: employee.id,
        employeeName: employee.name,
        authorName: input.authorName,
        kindLabel: FEEDBACK_KIND_LABELS[input.kind],
      });
    }

    this.audit.record({
      entityType: 'feedback',
      entityId: created.id,
      action: 'feedback_created',
      actorName: input.authorName,
      actorRole: input.authorRole,
      summary: `Registrou ${FEEDBACK_KIND_LABELS[input.kind]} (${input.framework.toUpperCase()}) para ${employee.name}.`,
      metadata: {
        employeeId: employee.id,
        visibility: input.visibility,
        severity: input.severity,
        qualityScore: created.qualityScore,
      },
    });

    return created;
  }

  updateFeedback(
    id: number,
    input: UpdateContinuousFeedbackInput,
  ): ContinuousFeedback | null {
    const existing = this.getFeedbackById(id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE continuous_feedbacks
        SET
          kind = ?,
          framework = ?,
          visibility = ?,
          direction = ?,
          severity = ?,
          competency_id = ?,
          cycle_id = ?,
          situation = ?,
          behavior = ?,
          impact = ?,
          feedforward = ?,
          values_tags = ?,
          updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.kind ?? existing.kind,
        input.framework ?? existing.framework,
        input.visibility ?? existing.visibility,
        input.direction ?? existing.direction,
        input.severity ?? existing.severity,
        input.competencyId === undefined
          ? existing.competencyId
          : input.competencyId,
        input.cycleId === undefined ? existing.cycleId : input.cycleId,
        input.situation ?? existing.situation,
        input.behavior ?? existing.behavior,
        input.impact ?? existing.impact,
        input.feedforward ?? existing.feedforward,
        JSON.stringify(input.valuesTags ?? existing.valuesTags),
        nowIso,
        id,
      );

    return this.getFeedbackById(id);
  }

  publishFeedback(
    id: number,
    actorName: string,
    actorRole: PersonaRole,
  ): ContinuousFeedback {
    const existing = this.getFeedbackById(id);
    if (!existing) {
      throw new HttpError(404, 'FEEDBACK_NOT_FOUND', 'Feedback não encontrado.');
    }

    if (existing.visibility === 'shared') {
      return existing;
    }

    const nowIso = new Date().toISOString();
    this.db
      .prepare(
        "UPDATE continuous_feedbacks SET visibility = 'shared', updated_at = ? WHERE id = ?",
      )
      .run(nowIso, id);

    const published = this.getFeedbackById(id)!;

    this.notifications.notifyFeedbackReceived({
      feedbackId: published.id,
      employeeId: published.employeeId,
      employeeName: published.employeeName,
      authorName: published.authorName,
      kindLabel: FEEDBACK_KIND_LABELS[published.kind],
    });

    this.audit.record({
      entityType: 'feedback',
      entityId: published.id,
      action: 'feedback_published',
      actorName,
      actorRole,
      summary: `Publicou o feedback #${published.id} para ${published.employeeName}.`,
      metadata: { previousVisibility: existing.visibility },
    });

    return published;
  }

  respondFeedback(
    id: number,
    input: ParsedRespondFeedbackInput,
  ): ContinuousFeedback {
    const existing = this.getFeedbackById(id);
    if (!existing) {
      throw new HttpError(404, 'FEEDBACK_NOT_FOUND', 'Feedback não encontrado.');
    }

    if (existing.visibility !== 'shared') {
      throw new HttpError(
        409,
        'FEEDBACK_NOT_SHARED',
        'Apenas feedbacks compartilhados podem receber ciência ou resposta.',
      );
    }

    const nowIso = new Date().toISOString();
    const ackAt =
      input.acknowledge && !existing.acknowledgedAt
        ? nowIso
        : existing.acknowledgedAt;
    const ackBy =
      input.acknowledge && !existing.acknowledgedAt
        ? input.actorName
        : existing.acknowledgedBy;

    const trimmedResponse = input.response.trim();
    const nextResponse =
      trimmedResponse.length > 0 ? trimmedResponse : existing.employeeResponse;
    const nextRespondedAt =
      trimmedResponse.length > 0 ? nowIso : existing.employeeRespondedAt;
    const nextRating =
      input.helpfulRating === undefined
        ? existing.helpfulRating
        : input.helpfulRating;

    this.db
      .prepare(`
        UPDATE continuous_feedbacks
        SET
          acknowledged_at = ?,
          acknowledged_by = ?,
          employee_response = ?,
          employee_responded_at = ?,
          helpful_rating = ?,
          updated_at = ?
        WHERE id = ?
      `)
      .run(
        ackAt,
        ackBy,
        nextResponse,
        nextRespondedAt,
        nextRating,
        nowIso,
        id,
      );

    const updated = this.getFeedbackById(id)!;

    this.notifications.notifyFeedbackResponded({
      feedbackId: updated.id,
      authorName: updated.authorName,
      authorRole: updated.authorRole,
      employeeName: updated.employeeName,
      responderName: input.actorName,
      hasResponseText: trimmedResponse.length > 0,
    });

    this.audit.record({
      entityType: 'feedback',
      entityId: updated.id,
      action: 'feedback_responded',
      actorName: input.actorName,
      actorRole:
        updated.direction === 'employee_to_manager' ? 'manager' : 'employee',
      summary: `${input.actorName} registrou ciência/resposta no feedback #${updated.id}.`,
      metadata: {
        helpfulRating: nextRating,
        hasResponseText: trimmedResponse.length > 0,
      },
    });

    return updated;
  }

  removeFeedback(id: number): boolean {
    const res = this.db
      .prepare('DELETE FROM continuous_feedbacks WHERE id = ?')
      .run(id);
    return Number(res.changes) > 0;
  }

  listOriginFeedbacksForPdi(pdiId: number): FeedbackPdiOriginItem[] {
    const rows = this.db
      .prepare(`
        SELECT
          l.feedback_id,
          l.pdi_id,
          l.objective_id,
          po.title AS objective_title,
          l.link_type
        FROM feedback_pdi_links l
        LEFT JOIN pdi_objectives po ON po.id = l.objective_id
        WHERE l.pdi_id = ?
        ORDER BY l.created_at DESC, l.id DESC
      `)
      .all(pdiId) as unknown as Array<{
      feedback_id: number;
      pdi_id: number;
      objective_id: number | null;
      objective_title: string | null;
      link_type: 'origin_pdi' | 'objective';
    }>;

    const seenFeedbacks = new Set<number>();
    const items: FeedbackPdiOriginItem[] = [];

    for (const row of rows) {
      if (seenFeedbacks.has(row.feedback_id)) continue;
      const fb = this.getFeedbackById(row.feedback_id);
      if (!fb) continue;
      seenFeedbacks.add(row.feedback_id);
      items.push({
        feedbackId: row.feedback_id,
        pdiId: row.pdi_id,
        objectiveId: row.objective_id ?? null,
        objectiveTitle: row.objective_title ?? null,
        linkType: row.link_type,
        feedback: fb,
      });
    }

    // Fallback defensivo caso exista feedback convertido diretamente sem linha em feedback_pdi_links
    const directRows = this.db
      .prepare(`
        SELECT f.id AS feedback_id, po.id AS objective_id, po.title AS objective_title
        FROM continuous_feedbacks f
        LEFT JOIN pdi_objectives po ON po.id = f.converted_objective_id
        WHERE f.converted_pdi_id = ? OR po.pdi_id = ?
      `)
      .all(pdiId, pdiId) as unknown as Array<{
      feedback_id: number;
      objective_id: number | null;
      objective_title: string | null;
    }>;

    for (const row of directRows) {
      if (seenFeedbacks.has(row.feedback_id)) continue;
      const fb = this.getFeedbackById(row.feedback_id);
      if (!fb) continue;
      seenFeedbacks.add(row.feedback_id);
      items.push({
        feedbackId: row.feedback_id,
        pdiId,
        objectiveId: row.objective_id ?? null,
        objectiveTitle: row.objective_title ?? null,
        linkType: 'objective',
        feedback: fb,
      });
    }

    return items;
  }

  // Pull Feedback Requests
  listRequests(filters?: {
    employeeId?: number;
    status?: FeedbackRequestStatus;
    responderRole?: PersonaRole;
  }): FeedbackRequest[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters?.employeeId) {
      conditions.push('r.requester_employee_id = ?');
      params.push(filters.employeeId);
    }
    if (filters?.status) {
      conditions.push('r.status = ?');
      params.push(filters.status);
    }
    if (filters?.responderRole) {
      conditions.push('r.responder_role = ?');
      params.push(filters.responderRole);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT
          r.*,
          e.name AS requester_employee_name,
          e.department AS requester_department,
          c.name AS cycle_name,
          comp.name AS competency_name
        FROM feedback_requests r
        INNER JOIN employees e ON e.id = r.requester_employee_id
        LEFT JOIN cycles c ON c.id = r.cycle_id
        LEFT JOIN competencies comp ON comp.id = r.competency_id
        ${whereClause}
        ORDER BY
          CASE r.status WHEN 'pending' THEN 0 WHEN 'fulfilled' THEN 1 ELSE 2 END ASC,
          r.due_date ASC,
          r.id DESC
      `)
      .all(...params) as unknown as FeedbackRequestRow[];

    return rows.map(mapFeedbackRequestRow);
  }

  getRequestById(id: number): FeedbackRequest | null {
    const row = this.db
      .prepare(`
        SELECT
          r.*,
          e.name AS requester_employee_name,
          e.department AS requester_department,
          c.name AS cycle_name,
          comp.name AS competency_name
        FROM feedback_requests r
        INNER JOIN employees e ON e.id = r.requester_employee_id
        LEFT JOIN cycles c ON c.id = r.cycle_id
        LEFT JOIN competencies comp ON comp.id = r.competency_id
        WHERE r.id = ?
      `)
      .get(id) as unknown as FeedbackRequestRow | undefined;

    return row ? mapFeedbackRequestRow(row) : null;
  }

  createRequest(input: ParsedCreateFeedbackRequestInput): FeedbackRequest {
    const requester = this.employees.getById(input.requesterEmployeeId);
    if (!requester) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }

    if (input.cycleId !== null) {
      const cycle = this.db
        .prepare('SELECT id FROM cycles WHERE id = ?')
        .get(input.cycleId);
      if (!cycle) {
        throw new HttpError(404, 'CYCLE_NOT_FOUND', 'Ciclo não encontrado.');
      }
    }

    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO feedback_requests (
          requester_employee_id, responder_name, responder_role, cycle_id, competency_id,
          context, questions, due_date, status, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
      `)
      .run(
        input.requesterEmployeeId,
        input.responderName,
        input.responderRole,
        input.cycleId ?? null,
        input.competencyId ?? null,
        input.context,
        input.questions,
        input.dueDate,
        nowIso,
        nowIso,
      );

    const created = this.getRequestById(Number(res.lastInsertRowid))!;
    this.notifications.notifyFeedbackRequested({
      requestId: created.id,
      requesterName: requester.name,
      responderName: input.responderName,
      responderRole: input.responderRole,
      dueDate: input.dueDate,
    });

    this.audit.record({
      entityType: 'feedback',
      entityId: created.id,
      action: 'feedback_requested',
      actorName: requester.name,
      actorRole: 'employee',
      summary: `${requester.name} solicitou feedback 180° para ${input.responderName} com prazo em ${input.dueDate}.`,
      metadata: { responderRole: input.responderRole },
    });

    return created;
  }

  declineRequest(id: number, reason = ''): FeedbackRequest {
    const existing = this.getRequestById(id);
    if (!existing) {
      throw new HttpError(
        404,
        'FEEDBACK_REQUEST_NOT_FOUND',
        'Solicitação de feedback não encontrada.',
      );
    }
    if (existing.status === 'fulfilled') {
      throw new HttpError(
        409,
        'FEEDBACK_REQUEST_ALREADY_FULFILLED',
        'Esta solicitação já foi respondida com feedback.',
      );
    }

    const nowIso = new Date().toISOString();
    this.db
      .prepare(
        "UPDATE feedback_requests SET status = 'declined', updated_at = ? WHERE id = ?",
      )
      .run(nowIso, id);

    this.audit.record({
      entityType: 'feedback',
      entityId: id,
      action: 'feedback_request_declined',
      actorName: existing.responderName,
      actorRole: existing.responderRole,
      summary: `${existing.responderName} recusou a solicitação de feedback #${id}.`,
      metadata: { reason },
    });

    return this.getRequestById(id)!;
  }

  removeRequest(id: number): boolean {
    const res = this.db
      .prepare('DELETE FROM feedback_requests WHERE id = ?')
      .run(id);
    return Number(res.changes) > 0;
  }

  getAnalytics(filters?: {
    cycleId?: number;
    department?: string;
  }): FeedbackAnalytics {
    const allFeedbacks = this.listFeedbacks({
      cycleId: filters?.cycleId,
      department: filters?.department,
    });

    const visibleForMetrics = allFeedbacks.filter((f) => f.visibility !== 'draft');
    const sharedFeedbacks = allFeedbacks.filter(
      (f) => f.visibility === 'shared',
    );
    const draftFeedbacks = allFeedbacks.filter((f) => f.visibility === 'draft');

    const actionableKinds = new Set<FeedbackKind>([
      'constructive',
      'feedforward',
      'coaching',
    ]);
    const actionableShared = sharedFeedbacks.filter((f) =>
      actionableKinds.has(f.kind),
    );
    const convertedActionable = actionableShared.filter(
      (f) => f.linkedPdiIds.length > 0 || f.convertedPdiId !== null,
    );
    const pendingPdiConversion = actionableShared.filter(
      (f) => f.linkedPdiIds.length === 0 && f.convertedPdiId === null,
    );

    const conversionRatePercent =
      actionableShared.length > 0
        ? Math.round(
            (convertedActionable.length / actionableShared.length) * 100,
          )
        : 0;

    const recognitionCount = visibleForMetrics.filter(
      (f) => f.kind === 'recognition',
    ).length;
    const constructiveCount = visibleForMetrics.filter((f) =>
      actionableKinds.has(f.kind),
    ).length;

    const averageQualityScore =
      visibleForMetrics.length > 0
        ? Math.round(
            visibleForMetrics.reduce((acc, f) => acc + f.qualityScore, 0) /
              visibleForMetrics.length,
          )
        : 0;

    const empConditions = ['active = 1'];
    const empParams: string[] = [];
    if (filters?.department) {
      empConditions.push('department = ?');
      empParams.push(filters.department);
    }
    const activeEmployees = this.db
      .prepare(
        `SELECT id FROM employees WHERE ${empConditions.join(' AND ')}`,
      )
      .all(...empParams) as unknown as Array<{ id: number }>;

    const activeEmployeeIdSet = new Set(activeEmployees.map((e) => e.id));
    const employeesWithFeedbackSet = new Set(
      sharedFeedbacks
        .map((f) => f.employeeId)
        .filter((id) => activeEmployeeIdSet.has(id)),
    );

    const coveragePercent =
      activeEmployees.length > 0
        ? Math.round(
            (employeesWithFeedbackSet.size / activeEmployees.length) * 100,
          )
        : 0;

    const pendingRequestsCount = this.listRequests({ status: 'pending' }).filter(
      (r) =>
        (!filters?.department || r.requesterDepartment === filters.department) &&
        (!filters?.cycleId || r.cycleId === filters.cycleId),
    ).length;

    const compCounts = new Map<
      number,
      { competencyId: number; competencyName: string; count: number }
    >();
    const valueCounts = new Map<string, number>();

    for (const fb of visibleForMetrics) {
      if (fb.competencyId && fb.competencyName && actionableKinds.has(fb.kind)) {
        const entry = compCounts.get(fb.competencyId) ?? {
          competencyId: fb.competencyId,
          competencyName: fb.competencyName,
          count: 0,
        };
        entry.count += 1;
        compCounts.set(fb.competencyId, entry);
      }
      for (const tag of fb.valuesTags) {
        valueCounts.set(tag, (valueCounts.get(tag) ?? 0) + 1);
      }
    }

    const topCompetencies = Array.from(compCounts.values())
      .sort((a, b) => b.count - a.count || a.competencyName.localeCompare(b.competencyName))
      .slice(0, 5);

    const topValues = Array.from(valueCounts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value))
      .slice(0, 5);

    return {
      totalFeedbacks: visibleForMetrics.length,
      sharedFeedbacks: sharedFeedbacks.length,
      draftFeedbacks: draftFeedbacks.length,
      pendingPdiConversionCount: pendingPdiConversion.length,
      convertedToPdiCount: convertedActionable.length,
      conversionRatePercent,
      recognitionCount,
      constructiveCount,
      recognitionRatio: computeRecognitionRatio(
        recognitionCount,
        constructiveCount,
      ),
      averageQualityScore,
      employeesWithFeedbackCount: employeesWithFeedbackSet.size,
      activeEmployeesCount: activeEmployees.length,
      coveragePercent,
      pendingRequestsCount,
      topCompetencies,
      topValues,
    };
  }
}

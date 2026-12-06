import type { DatabaseSync } from 'node:sqlite';
import { canAcceptMentorship } from '../../shared/enterpriseOpsRules.js';
import type {
  CreateMentorshipRequestInput,
  CreateMentorshipSessionInput,
  DecideMentorshipRequestInput,
} from '../../shared/enterpriseOpsSchemas.js';
import type {
  MentorshipRequest,
  MentorshipRequestStatus,
  MentorshipSession,
} from '../../shared/enterpriseOpsTypes.js';
import { HttpError } from '../middleware/errorHandler.js';
import { NotificationService } from '../services/notificationService.js';
import { AuditRepository } from './auditRepository.js';

interface MentorshipRequestRow {
  id: number;
  mentor_employee_id: number;
  mentor_name: string;
  mentor_department: string;
  mentee_employee_id: number;
  mentee_name: string;
  mentee_department: string;
  competency_id: number | null;
  competency_name: string | null;
  goal: string;
  status: MentorshipRequestStatus;
  decision_notes: string;
  session_count: number;
  created_at: string;
  updated_at: string;
}

interface MentorshipSessionRow {
  id: number;
  request_id: number;
  session_date: string;
  duration_minutes: number;
  topics: string;
  action_items: string;
  recorded_by: string;
  created_at: string;
}

function mapRequestRow(row: MentorshipRequestRow): MentorshipRequest {
  return {
    id: row.id,
    mentorEmployeeId: row.mentor_employee_id,
    mentorName: row.mentor_name,
    mentorDepartment: row.mentor_department,
    menteeEmployeeId: row.mentee_employee_id,
    menteeName: row.mentee_name,
    menteeDepartment: row.mentee_department,
    competencyId: row.competency_id ?? null,
    competencyName: row.competency_name ?? null,
    goal: row.goal,
    status: row.status,
    decisionNotes: row.decision_notes,
    sessionCount: row.session_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSessionRow(row: MentorshipSessionRow): MentorshipSession {
  return {
    id: row.id,
    requestId: row.request_id,
    sessionDate: row.session_date,
    durationMinutes: row.duration_minutes,
    topics: row.topics,
    actionItems: row.action_items,
    recordedBy: row.recorded_by,
    createdAt: row.created_at,
  };
}

export class MentorshipRepository {
  private readonly notifications: NotificationService;
  private readonly audit: AuditRepository;

  constructor(private readonly db: DatabaseSync) {
    this.notifications = new NotificationService(db);
    this.audit = new AuditRepository(db);
  }

  listRequests(filters?: {
    mentorEmployeeId?: number;
    menteeEmployeeId?: number;
    status?: MentorshipRequestStatus;
  }): MentorshipRequest[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters?.mentorEmployeeId) {
      conditions.push('mr.mentor_employee_id = ?');
      params.push(filters.mentorEmployeeId);
    }
    if (filters?.menteeEmployeeId) {
      conditions.push('mr.mentee_employee_id = ?');
      params.push(filters.menteeEmployeeId);
    }
    if (filters?.status) {
      conditions.push('mr.status = ?');
      params.push(filters.status);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = this.db
      .prepare(`
        SELECT
          mr.*,
          mentor.name AS mentor_name,
          mentor.department AS mentor_department,
          mentee.name AS mentee_name,
          mentee.department AS mentee_department,
          c.name AS competency_name,
          COUNT(ms.id) AS session_count
        FROM mentorship_requests mr
        INNER JOIN employees mentor ON mentor.id = mr.mentor_employee_id
        INNER JOIN employees mentee ON mentee.id = mr.mentee_employee_id
        LEFT JOIN competencies c ON c.id = mr.competency_id
        LEFT JOIN mentorship_sessions ms ON ms.request_id = mr.id
        ${whereClause}
        GROUP BY mr.id
        ORDER BY mr.updated_at DESC, mr.id DESC
      `)
      .all(...params) as unknown as MentorshipRequestRow[];

    return rows.map(mapRequestRow);
  }

  getRequestById(id: number): MentorshipRequest | null {
    const row = this.db
      .prepare(`
        SELECT
          mr.*,
          mentor.name AS mentor_name,
          mentor.department AS mentor_department,
          mentee.name AS mentee_name,
          mentee.department AS mentee_department,
          c.name AS competency_name,
          COUNT(ms.id) AS session_count
        FROM mentorship_requests mr
        INNER JOIN employees mentor ON mentor.id = mr.mentor_employee_id
        INNER JOIN employees mentee ON mentee.id = mr.mentee_employee_id
        LEFT JOIN competencies c ON c.id = mr.competency_id
        LEFT JOIN mentorship_sessions ms ON ms.request_id = mr.id
        WHERE mr.id = ?
        GROUP BY mr.id
      `)
      .get(id) as unknown as MentorshipRequestRow | undefined;

    return row ? mapRequestRow(row) : null;
  }

  createRequest(input: CreateMentorshipRequestInput): MentorshipRequest {
    const mentor = this.db
      .prepare('SELECT id, name, is_mentor, active FROM employees WHERE id = ?')
      .get(input.mentorEmployeeId) as
      | { id: number; name: string; is_mentor: number; active: number }
      | undefined;

    if (!mentor || mentor.active !== 1 || mentor.is_mentor !== 1) {
      throw new HttpError(
        404,
        'MENTOR_NOT_FOUND',
        'Mentor ativo não encontrado no programa de mentoria.',
      );
    }

    const mentee = this.db
      .prepare('SELECT id, name, active FROM employees WHERE id = ?')
      .get(input.menteeEmployeeId) as
      | { id: number; name: string; active: number }
      | undefined;
    if (!mentee || mentee.active !== 1) {
      throw new HttpError(
        404,
        'EMPLOYEE_NOT_FOUND',
        'Mentorado não encontrado.',
      );
    }

    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO mentorship_requests (
          mentor_employee_id, mentee_employee_id, competency_id, goal, status, decision_notes, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, 'pending', '', ?, ?)
      `)
      .run(
        input.mentorEmployeeId,
        input.menteeEmployeeId,
        input.competencyId ?? null,
        input.goal,
        nowIso,
        nowIso,
      );

    const created = this.getRequestById(Number(res.lastInsertRowid))!;
    this.notifications.notifyMentorshipEvent({
      requestId: created.id,
      recipientRole: 'employee',
      recipientEmployeeId: mentor.id,
      recipientName: mentor.name,
      title: `Nova solicitação de mentoria de ${mentee.name}`,
      message: `${mentee.name} solicitou mentoria com foco em: "${input.goal}".`,
    });
    this.audit.record({
      entityType: 'mentorship',
      entityId: created.id,
      action: 'requested',
      actorName: mentee.name,
      actorRole: 'employee',
      summary: `${mentee.name} solicitou mentoria para ${mentor.name}.`,
    });
    return created;
  }

  decideRequest(
    id: number,
    input: DecideMentorshipRequestInput,
  ): MentorshipRequest {
    const existing = this.getRequestById(id);
    if (!existing) {
      throw new HttpError(
        404,
        'MENTORSHIP_REQUEST_NOT_FOUND',
        'Solicitação de mentoria não encontrada.',
      );
    }

    if (input.action === 'accept' || input.action === 'decline') {
      if (existing.status !== 'pending') {
        throw new HttpError(
          409,
          'INVALID_MENTORSHIP_TRANSITION',
          'Apenas solicitações pendentes podem ser aceitas ou recusadas.',
        );
      }
    } else if (input.action === 'complete') {
      if (existing.status !== 'accepted') {
        throw new HttpError(
          409,
          'INVALID_MENTORSHIP_TRANSITION',
          'Apenas mentorias ativas podem ser concluídas.',
        );
      }
    }

    if (input.action === 'accept') {
      const mentorCapRow = this.db
        .prepare('SELECT max_mentees FROM employees WHERE id = ?')
        .get(existing.mentorEmployeeId) as { max_mentees: number } | undefined;
      const acceptedCountRow = this.db
        .prepare(
          "SELECT COUNT(*) AS count FROM mentorship_requests WHERE mentor_employee_id = ? AND status = 'accepted'",
        )
        .get(existing.mentorEmployeeId) as { count: number };

      const maxMentees = mentorCapRow?.max_mentees ?? 3;
      if (!canAcceptMentorship(acceptedCountRow.count, maxMentees)) {
        throw new HttpError(
          409,
          'MENTOR_CAPACITY_REACHED',
          `O(a) mentor(a) ${existing.mentorName} atingiu a capacidade máxima de ${maxMentees} mentorias ativas.`,
        );
      }
    }

    const nextStatus: MentorshipRequestStatus =
      input.action === 'accept'
        ? 'accepted'
        : input.action === 'decline'
          ? 'declined'
          : 'completed';

    const nowIso = new Date().toISOString();
    this.db
      .prepare(
        'UPDATE mentorship_requests SET status = ?, decision_notes = ?, updated_at = ? WHERE id = ?',
      )
      .run(
        nextStatus,
        input.notes.trim() || existing.decisionNotes,
        nowIso,
        id,
      );

    const updated = this.getRequestById(id)!;
    this.notifications.notifyMentorshipEvent({
      requestId: updated.id,
      recipientRole: 'employee',
      recipientEmployeeId: updated.menteeEmployeeId,
      recipientName: updated.menteeName,
      title: `Mentoria com ${updated.mentorName}: ${nextStatus === 'accepted' ? 'Aceita' : nextStatus === 'declined' ? 'Recusada' : 'Concluída'}`,
      message: `${input.actorName} atualizou a solicitação de mentoria com ${updated.mentorName}.`,
    });
    this.audit.record({
      entityType: 'mentorship',
      entityId: updated.id,
      action: input.action,
      actorName: input.actorName,
      actorRole: input.actorRole,
      summary: `Mentoria entre ${updated.mentorName} e ${updated.menteeName} marcada como ${nextStatus}.`,
    });
    return updated;
  }

  listSessions(requestId: number): MentorshipSession[] {
    const req = this.getRequestById(requestId);
    if (!req) {
      throw new HttpError(
        404,
        'MENTORSHIP_REQUEST_NOT_FOUND',
        'Solicitação de mentoria não encontrada.',
      );
    }

    const rows = this.db
      .prepare(
        'SELECT * FROM mentorship_sessions WHERE request_id = ? ORDER BY session_date DESC, id DESC',
      )
      .all(requestId) as unknown as MentorshipSessionRow[];
    return rows.map(mapSessionRow);
  }

  addSession(
    requestId: number,
    input: CreateMentorshipSessionInput,
  ): MentorshipSession {
    const req = this.getRequestById(requestId);
    if (!req) {
      throw new HttpError(
        404,
        'MENTORSHIP_REQUEST_NOT_FOUND',
        'Solicitação de mentoria não encontrada.',
      );
    }
    if (req.status !== 'accepted' && req.status !== 'completed') {
      throw new HttpError(
        409,
        'INVALID_MENTORSHIP_TRANSITION',
        'Sessões só podem ser registradas em mentorias aceitas ou concluídas.',
      );
    }

    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO mentorship_sessions (
          request_id, session_date, duration_minutes, topics, action_items, recorded_by, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        requestId,
        input.sessionDate,
        input.durationMinutes,
        input.topics,
        input.actionItems,
        input.recordedBy,
        nowIso,
      );

    const row = this.db
      .prepare('SELECT * FROM mentorship_sessions WHERE id = ?')
      .get(Number(res.lastInsertRowid)) as unknown as MentorshipSessionRow;
    return mapSessionRow(row);
  }

  removeSession(sessionId: number): boolean {
    const res = this.db
      .prepare('DELETE FROM mentorship_sessions WHERE id = ?')
      .run(sessionId);
    return Number(res.changes) > 0;
  }
}

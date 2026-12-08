import type { DatabaseSync } from 'node:sqlite';
import type {
  ConvertAgendaItemToActionInput,
  CreateAgendaItemInput,
  CreateBacklogItemInput,
  CreateOneOnOneInput,
  CreatePulseCheckinInput,
  CreateReflectionEntryInput,
  UpdateAgendaItemInput,
  UpdateBacklogItemInput,
  UpdateOneOnOneInput,
  UpdateReflectionEntryInput,
} from '../../shared/journeySchemas.js';
import type {
  BacklogItemStatus,
  BacklogSourceType,
  DevelopmentBacklogItem,
  OneOnOneAgendaItem,
  OneOnOneMeeting,
  OneOnOneStatus,
  PulseCheckin,
  ReflectionEntry,
  ReflectionEntryType,
} from '../../shared/journeyTypes.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import type { PdiAction, PersonaRole, PriorityLevel } from '../../shared/types.js';
import { HttpError } from '../middleware/errorHandler.js';
import { PdiContentRepository } from './pdiContentRepository.js';

interface BacklogRow {
  id: number;
  employee_id: number;
  employee_name: string;
  source_type: BacklogSourceType;
  feedback_id: number | null;
  competency_id: number | null;
  competency_name: string | null;
  title: string;
  notes: string;
  priority: PriorityLevel;
  status: BacklogItemStatus;
  converted_pdi_id: number | null;
  created_at: string;
  updated_at: string;
}

interface ReflectionRow {
  id: number;
  employee_id: number;
  employee_name: string;
  cycle_id: number | null;
  cycle_name: string | null;
  pdi_action_id: number | null;
  pdi_action_title: string | null;
  entry_type: ReflectionEntryType;
  title: string;
  what_learned: string;
  how_applied: string;
  impact_summary: string;
  tags_json: string;
  entry_date: string;
  created_at: string;
  updated_at: string;
}

interface PulseRow {
  id: number;
  employee_id: number;
  employee_name: string;
  pdi_id: number | null;
  pdi_title: string | null;
  week_start: string;
  mood_score: number;
  confidence_score: number;
  progress_note: string;
  blockers: string;
  help_needed: string;
  created_at: string;
}

interface MeetingRow {
  id: number;
  employee_id: number;
  employee_name: string;
  manager_name: string;
  pdi_id: number | null;
  pdi_title: string | null;
  scheduled_at: string;
  duration_minutes: number;
  status: OneOnOneStatus;
  summary_notes: string;
  created_at: string;
  updated_at: string;
}

interface AgendaItemRow {
  id: number;
  meeting_id: number;
  title: string;
  notes: string;
  proposed_by_role: PersonaRole;
  proposed_by_name: string;
  recurring: number;
  completed: number;
  converted_action_id: number | null;
  created_at: string;
}

function mapBacklogRow(row: BacklogRow): DevelopmentBacklogItem {
  return {
    id: row.id,
    employeeId: row.employee_id,
    employeeName: row.employee_name,
    sourceType: row.source_type,
    feedbackId: row.feedback_id,
    competencyId: row.competency_id,
    competencyName: row.competency_name,
    title: row.title,
    notes: row.notes,
    priority: row.priority,
    status: row.status,
    convertedPdiId: row.converted_pdi_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapReflectionRow(row: ReflectionRow): ReflectionEntry {
  let tags: string[] = [];
  try {
    tags = JSON.parse(row.tags_json) as string[];
  } catch {
    tags = [];
  }
  return {
    id: row.id,
    employeeId: row.employee_id,
    employeeName: row.employee_name,
    cycleId: row.cycle_id,
    cycleName: row.cycle_name,
    pdiActionId: row.pdi_action_id,
    pdiActionTitle: row.pdi_action_title,
    entryType: row.entry_type,
    title: row.title,
    whatLearned: row.what_learned,
    howApplied: row.how_applied,
    impactSummary: row.impact_summary,
    tags,
    entryDate: row.entry_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapPulseRow(row: PulseRow): PulseCheckin {
  return {
    id: row.id,
    employeeId: row.employee_id,
    employeeName: row.employee_name,
    pdiId: row.pdi_id,
    pdiTitle: row.pdi_title,
    weekStart: row.week_start,
    moodScore: row.mood_score,
    confidenceScore: row.confidence_score,
    progressNote: row.progress_note,
    blockers: row.blockers,
    helpNeeded: row.help_needed,
    createdAt: row.created_at,
  };
}

function mapAgendaItemRow(row: AgendaItemRow): OneOnOneAgendaItem {
  return {
    id: row.id,
    meetingId: row.meeting_id,
    title: row.title,
    notes: row.notes,
    proposedByRole: row.proposed_by_role,
    proposedByName: row.proposed_by_name,
    recurring: row.recurring === 1,
    completed: row.completed === 1,
    convertedActionId: row.converted_action_id,
    createdAt: row.created_at,
  };
}

export class EmployeeJourneyRepository {
  private readonly pdiContent: PdiContentRepository;

  constructor(private readonly db: DatabaseSync) {
    this.pdiContent = new PdiContentRepository(db);
  }

  private ensureEmployeeExists(employeeId: number): void {
    const exists = this.db.prepare('SELECT id FROM employees WHERE id = ?').get(employeeId);
    if (!exists) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }
  }

  // --- Backlog de Desenvolvimento ---

  listBacklog(filters?: { employeeId?: number; status?: BacklogItemStatus }): DevelopmentBacklogItem[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (filters?.employeeId) {
      conditions.push('b.employee_id = ?');
      params.push(filters.employeeId);
    }
    if (filters?.status) {
      conditions.push('b.status = ?');
      params.push(filters.status);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT b.*, e.name AS employee_name, c.name AS competency_name
        FROM development_backlog_items b
        INNER JOIN employees e ON e.id = b.employee_id
        LEFT JOIN competencies c ON c.id = b.competency_id
        ${whereClause}
        ORDER BY CASE b.status WHEN 'open' THEN 1 WHEN 'converted_to_pdi' THEN 2 ELSE 3 END,
                 CASE b.priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
                 b.id DESC
      `)
      .all(...params) as unknown as BacklogRow[];
    return rows.map(mapBacklogRow);
  }

  createBacklogItem(input: CreateBacklogItemInput): DevelopmentBacklogItem {
    this.ensureEmployeeExists(input.employeeId);
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO development_backlog_items (
          employee_id, source_type, feedback_id, competency_id, title, notes, priority, status, converted_pdi_id, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 'open', NULL, ?, ?)
      `)
      .run(
        input.employeeId,
        input.sourceType,
        input.feedbackId ?? null,
        input.competencyId ?? null,
        input.title,
        input.notes ?? '',
        input.priority ?? 'medium',
        nowIso,
        nowIso,
      );
    const row = this.db
      .prepare(`
        SELECT b.*, e.name AS employee_name, c.name AS competency_name
        FROM development_backlog_items b
        INNER JOIN employees e ON e.id = b.employee_id
        LEFT JOIN competencies c ON c.id = b.competency_id
        WHERE b.id = ?
      `)
      .get(Number(res.lastInsertRowid)) as unknown as BacklogRow;
    return mapBacklogRow(row);
  }

  updateBacklogItem(id: number, input: UpdateBacklogItemInput): DevelopmentBacklogItem | null {
    const existing = this.db
      .prepare('SELECT * FROM development_backlog_items WHERE id = ?')
      .get(id) as unknown as BacklogRow | undefined;
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE development_backlog_items
        SET title = ?, notes = ?, priority = ?, status = ?, converted_pdi_id = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.title ?? existing.title,
        input.notes ?? existing.notes,
        input.priority ?? existing.priority,
        input.status ?? existing.status,
        input.convertedPdiId !== undefined ? input.convertedPdiId : existing.converted_pdi_id,
        nowIso,
        id,
      );
    const updated = this.db
      .prepare(`
        SELECT b.*, e.name AS employee_name, c.name AS competency_name
        FROM development_backlog_items b
        INNER JOIN employees e ON e.id = b.employee_id
        LEFT JOIN competencies c ON c.id = b.competency_id
        WHERE b.id = ?
      `)
      .get(id) as unknown as BacklogRow;
    return mapBacklogRow(updated);
  }

  removeBacklogItem(id: number): boolean {
    const res = this.db.prepare('DELETE FROM development_backlog_items WHERE id = ?').run(id);
    return res.changes > 0;
  }

  // --- Diário de Aprendizagem & Brag Document ---

  listReflections(filters?: {
    employeeId?: number;
    entryType?: ReflectionEntryType;
    cycleId?: number;
  }): ReflectionEntry[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (filters?.employeeId) {
      conditions.push('r.employee_id = ?');
      params.push(filters.employeeId);
    }
    if (filters?.entryType) {
      conditions.push('r.entry_type = ?');
      params.push(filters.entryType);
    }
    if (filters?.cycleId) {
      conditions.push('r.cycle_id = ?');
      params.push(filters.cycleId);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT r.*, e.name AS employee_name, c.name AS cycle_name, a.title AS pdi_action_title
        FROM reflection_entries r
        INNER JOIN employees e ON e.id = r.employee_id
        LEFT JOIN cycles c ON c.id = r.cycle_id
        LEFT JOIN pdi_actions a ON a.id = r.pdi_action_id
        ${whereClause}
        ORDER BY r.entry_date DESC, r.id DESC
      `)
      .all(...params) as unknown as ReflectionRow[];
    return rows.map(mapReflectionRow);
  }

  createReflection(input: CreateReflectionEntryInput): ReflectionEntry {
    this.ensureEmployeeExists(input.employeeId);
    const nowIso = new Date().toISOString();
    const entryDate = input.entryDate ?? getTodayIsoDate();
    const res = this.db
      .prepare(`
        INSERT INTO reflection_entries (
          employee_id, cycle_id, pdi_action_id, entry_type, title, what_learned,
          how_applied, impact_summary, tags_json, entry_date, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.employeeId,
        input.cycleId ?? null,
        input.pdiActionId ?? null,
        input.entryType,
        input.title,
        input.whatLearned,
        input.howApplied ?? '',
        input.impactSummary ?? '',
        JSON.stringify(input.tags ?? []),
        entryDate,
        nowIso,
        nowIso,
      );
    const row = this.db
      .prepare(`
        SELECT r.*, e.name AS employee_name, c.name AS cycle_name, a.title AS pdi_action_title
        FROM reflection_entries r
        INNER JOIN employees e ON e.id = r.employee_id
        LEFT JOIN cycles c ON c.id = r.cycle_id
        LEFT JOIN pdi_actions a ON a.id = r.pdi_action_id
        WHERE r.id = ?
      `)
      .get(Number(res.lastInsertRowid)) as unknown as ReflectionRow;
    return mapReflectionRow(row);
  }

  updateReflection(id: number, input: UpdateReflectionEntryInput): ReflectionEntry | null {
    const existing = this.db
      .prepare('SELECT * FROM reflection_entries WHERE id = ?')
      .get(id) as unknown as ReflectionRow | undefined;
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE reflection_entries
        SET cycle_id = ?, pdi_action_id = ?, entry_type = ?, title = ?, what_learned = ?,
            how_applied = ?, impact_summary = ?, tags_json = ?, entry_date = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.cycleId !== undefined ? input.cycleId : existing.cycle_id,
        input.pdiActionId !== undefined ? input.pdiActionId : existing.pdi_action_id,
        input.entryType ?? existing.entry_type,
        input.title ?? existing.title,
        input.whatLearned ?? existing.what_learned,
        input.howApplied ?? existing.how_applied,
        input.impactSummary ?? existing.impact_summary,
        input.tags ? JSON.stringify(input.tags) : existing.tags_json,
        input.entryDate ?? existing.entry_date,
        nowIso,
        id,
      );
    const row = this.db
      .prepare(`
        SELECT r.*, e.name AS employee_name, c.name AS cycle_name, a.title AS pdi_action_title
        FROM reflection_entries r
        INNER JOIN employees e ON e.id = r.employee_id
        LEFT JOIN cycles c ON c.id = r.cycle_id
        LEFT JOIN pdi_actions a ON a.id = r.pdi_action_id
        WHERE r.id = ?
      `)
      .get(id) as unknown as ReflectionRow;
    return mapReflectionRow(row);
  }

  removeReflection(id: number): boolean {
    const res = this.db.prepare('DELETE FROM reflection_entries WHERE id = ?').run(id);
    return res.changes > 0;
  }

  // --- Pulso Semanal Assíncrono ---

  listPulses(employeeId?: number): PulseCheckin[] {
    const whereClause = employeeId ? 'WHERE p.employee_id = ?' : '';
    const rows = this.db
      .prepare(`
        SELECT p.*, e.name AS employee_name, pdi.title AS pdi_title
        FROM pulse_checkins p
        INNER JOIN employees e ON e.id = p.employee_id
        LEFT JOIN pdis pdi ON pdi.id = p.pdi_id
        ${whereClause}
        ORDER BY p.week_start DESC, p.id DESC
      `)
      .all(...(employeeId ? [employeeId] : [])) as unknown as PulseRow[];
    return rows.map(mapPulseRow);
  }

  createPulse(input: CreatePulseCheckinInput): PulseCheckin {
    this.ensureEmployeeExists(input.employeeId);
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO pulse_checkins (
          employee_id, pdi_id, week_start, mood_score, confidence_score, progress_note, blockers, help_needed, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.employeeId,
        input.pdiId ?? null,
        input.weekStart,
        input.moodScore,
        input.confidenceScore,
        input.progressNote,
        input.blockers ?? '',
        input.helpNeeded ?? '',
        nowIso,
      );
    const row = this.db
      .prepare(`
        SELECT p.*, e.name AS employee_name, pdi.title AS pdi_title
        FROM pulse_checkins p
        INNER JOIN employees e ON e.id = p.employee_id
        LEFT JOIN pdis pdi ON pdi.id = p.pdi_id
        WHERE p.id = ?
      `)
      .get(Number(res.lastInsertRowid)) as unknown as PulseRow;
    return mapPulseRow(row);
  }

  // --- 1:1 Colaborativo ---

  listOneOnOnes(filters?: { employeeId?: number; managerName?: string }): OneOnOneMeeting[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (filters?.employeeId) {
      conditions.push('m.employee_id = ?');
      params.push(filters.employeeId);
    }
    if (filters?.managerName) {
      conditions.push('m.manager_name = ?');
      params.push(filters.managerName);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const meetings = this.db
      .prepare(`
        SELECT m.*, e.name AS employee_name, p.title AS pdi_title
        FROM one_on_one_meetings m
        INNER JOIN employees e ON e.id = m.employee_id
        LEFT JOIN pdis p ON p.id = m.pdi_id
        ${whereClause}
        ORDER BY m.scheduled_at DESC, m.id DESC
      `)
      .all(...params) as unknown as MeetingRow[];

    if (meetings.length === 0) return [];
    const ids = meetings.map((m) => m.id);
    const placeholders = ids.map(() => '?').join(', ');
    const agendaRows = this.db
      .prepare(`
        SELECT * FROM one_on_one_agenda_items
        WHERE meeting_id IN (${placeholders})
        ORDER BY id ASC
      `)
      .all(...ids) as unknown as AgendaItemRow[];

    const byMeeting = new Map<number, OneOnOneAgendaItem[]>();
    for (const item of agendaRows) {
      const list = byMeeting.get(item.meeting_id) ?? [];
      list.push(mapAgendaItemRow(item));
      byMeeting.set(item.meeting_id, list);
    }

    return meetings.map((m) => ({
      id: m.id,
      employeeId: m.employee_id,
      employeeName: m.employee_name,
      managerName: m.manager_name,
      pdiId: m.pdi_id,
      pdiTitle: m.pdi_title,
      scheduledAt: m.scheduled_at,
      durationMinutes: m.duration_minutes,
      status: m.status,
      summaryNotes: m.summary_notes,
      agendaItems: byMeeting.get(m.id) ?? [],
      createdAt: m.created_at,
      updatedAt: m.updated_at,
    }));
  }

  getOneOnOneById(id: number): OneOnOneMeeting | null {
    const meeting = this.db
      .prepare(`
        SELECT m.*, e.name AS employee_name, p.title AS pdi_title
        FROM one_on_one_meetings m
        INNER JOIN employees e ON e.id = m.employee_id
        LEFT JOIN pdis p ON p.id = m.pdi_id
        WHERE m.id = ?
      `)
      .get(id) as unknown as MeetingRow | undefined;
    if (!meeting) return null;

    const agendaRows = this.db
      .prepare('SELECT * FROM one_on_one_agenda_items WHERE meeting_id = ? ORDER BY id ASC')
      .all(id) as unknown as AgendaItemRow[];

    return {
      id: meeting.id,
      employeeId: meeting.employee_id,
      employeeName: meeting.employee_name,
      managerName: meeting.manager_name,
      pdiId: meeting.pdi_id,
      pdiTitle: meeting.pdi_title,
      scheduledAt: meeting.scheduled_at,
      durationMinutes: meeting.duration_minutes,
      status: meeting.status,
      summaryNotes: meeting.summary_notes,
      agendaItems: agendaRows.map(mapAgendaItemRow),
      createdAt: meeting.created_at,
      updatedAt: meeting.updated_at,
    };
  }

  createOneOnOne(input: CreateOneOnOneInput): OneOnOneMeeting {
    this.ensureEmployeeExists(input.employeeId);
    const nowIso = new Date().toISOString();

    let createdId = 0;
    this.db.exec('BEGIN');
    try {
      const res = this.db
        .prepare(`
          INSERT INTO one_on_one_meetings (
            employee_id, manager_name, pdi_id, scheduled_at, duration_minutes, status, summary_notes, created_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, 'scheduled', ?, ?, ?)
        `)
        .run(
          input.employeeId,
          input.managerName,
          input.pdiId ?? null,
          input.scheduledAt,
          input.durationMinutes,
          input.summaryNotes ?? '',
          nowIso,
          nowIso,
        );
      createdId = Number(res.lastInsertRowid);

      const insertAgenda = this.db.prepare(`
        INSERT INTO one_on_one_agenda_items (
          meeting_id, title, notes, proposed_by_role, proposed_by_name, recurring, completed, converted_action_id, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, 0, NULL, ?)
      `);

      if (input.carryRecurringFromPrevious) {
        const prevMeeting = this.db
          .prepare(
            'SELECT id FROM one_on_one_meetings WHERE employee_id = ? AND id != ? ORDER BY scheduled_at DESC, id DESC LIMIT 1',
          )
          .get(input.employeeId, createdId) as { id: number } | undefined;
        if (prevMeeting) {
          const recurringItems = this.db
            .prepare(
              'SELECT * FROM one_on_one_agenda_items WHERE meeting_id = ? AND recurring = 1 ORDER BY id ASC',
            )
            .all(prevMeeting.id) as unknown as AgendaItemRow[];
          for (const rec of recurringItems) {
            insertAgenda.run(
              createdId,
              rec.title,
              rec.notes,
              rec.proposed_by_role,
              rec.proposed_by_name,
              1,
              nowIso,
            );
          }
        }
      }

      for (const item of input.initialAgendaItems ?? []) {
        insertAgenda.run(
          createdId,
          item.title,
          item.notes ?? '',
          item.proposedByRole,
          item.proposedByName,
          item.recurring ? 1 : 0,
          nowIso,
        );
      }

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    return this.getOneOnOneById(createdId)!;
  }

  updateOneOnOne(id: number, input: UpdateOneOnOneInput): OneOnOneMeeting | null {
    const existing = this.getOneOnOneById(id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE one_on_one_meetings
        SET scheduled_at = ?, duration_minutes = ?, status = ?, summary_notes = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.scheduledAt ?? existing.scheduledAt,
        input.durationMinutes ?? existing.durationMinutes,
        input.status ?? existing.status,
        input.summaryNotes ?? existing.summaryNotes,
        nowIso,
        id,
      );
    return this.getOneOnOneById(id);
  }

  removeOneOnOne(id: number): boolean {
    const res = this.db.prepare('DELETE FROM one_on_one_meetings WHERE id = ?').run(id);
    return res.changes > 0;
  }

  addAgendaItem(meetingId: number, input: CreateAgendaItemInput): OneOnOneAgendaItem {
    const meeting = this.getOneOnOneById(meetingId);
    if (!meeting) {
      throw new HttpError(404, 'ONE_ON_ONE_NOT_FOUND', 'Reunião 1:1 não encontrada.');
    }
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO one_on_one_agenda_items (
          meeting_id, title, notes, proposed_by_role, proposed_by_name, recurring, completed, converted_action_id, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, 0, NULL, ?)
      `)
      .run(
        meetingId,
        input.title,
        input.notes ?? '',
        input.proposedByRole,
        input.proposedByName,
        input.recurring ? 1 : 0,
        nowIso,
      );
    const row = this.db
      .prepare('SELECT * FROM one_on_one_agenda_items WHERE id = ?')
      .get(Number(res.lastInsertRowid)) as unknown as AgendaItemRow;
    return mapAgendaItemRow(row);
  }

  updateAgendaItem(id: number, input: UpdateAgendaItemInput): OneOnOneAgendaItem | null {
    const existing = this.db
      .prepare('SELECT * FROM one_on_one_agenda_items WHERE id = ?')
      .get(id) as unknown as AgendaItemRow | undefined;
    if (!existing) return null;

    this.db
      .prepare(`
        UPDATE one_on_one_agenda_items
        SET title = ?, notes = ?, recurring = ?, completed = ?
        WHERE id = ?
      `)
      .run(
        input.title ?? existing.title,
        input.notes ?? existing.notes,
        input.recurring !== undefined ? (input.recurring ? 1 : 0) : existing.recurring,
        input.completed !== undefined ? (input.completed ? 1 : 0) : existing.completed,
        id,
      );
    const row = this.db
      .prepare('SELECT * FROM one_on_one_agenda_items WHERE id = ?')
      .get(id) as unknown as AgendaItemRow;
    return mapAgendaItemRow(row);
  }

  removeAgendaItem(id: number): boolean {
    const res = this.db.prepare('DELETE FROM one_on_one_agenda_items WHERE id = ?').run(id);
    return res.changes > 0;
  }

  convertAgendaItemToAction(
    agendaItemId: number,
    input: ConvertAgendaItemToActionInput,
  ): { agendaItem: OneOnOneAgendaItem; action: PdiAction } {
    const existing = this.db
      .prepare('SELECT * FROM one_on_one_agenda_items WHERE id = ?')
      .get(agendaItemId) as unknown as AgendaItemRow | undefined;
    if (!existing) {
      throw new HttpError(404, 'AGENDA_ITEM_NOT_FOUND', 'Tópico de pauta não encontrado.');
    }

    const createdAction = this.pdiContent.createAction(input.objectiveId, {
      title: existing.title.slice(0, 180),
      description: existing.notes || 'Ação combinada em reunião 1:1 colaborativa.',
      model702010: input.model702010,
      dueDate: input.dueDate,
      status: 'not_started',
      progress: 0,
      evidenceNotes: 'Originado da pauta de 1:1.',
      trainingId: null,
      mentorEmployeeId: null,
      estimatedCost: 0,
    });

    if (!createdAction) {
      throw new HttpError(404, 'OBJECTIVE_NOT_FOUND', 'Objetivo de PDI não encontrado.');
    }

    this.db
      .prepare('UPDATE one_on_one_agenda_items SET converted_action_id = ?, completed = 1 WHERE id = ?')
      .run(createdAction.id, agendaItemId);

    const updated = this.db
      .prepare('SELECT * FROM one_on_one_agenda_items WHERE id = ?')
      .get(agendaItemId) as unknown as AgendaItemRow;
    return {
      agendaItem: mapAgendaItemRow(updated),
      action: createdAction,
    };
  }
}

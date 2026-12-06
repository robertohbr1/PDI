import type { DatabaseSync } from 'node:sqlite';
import type {
  EmailOutboxItem,
  NotificationItem,
} from '../../shared/engagementTypes.js';
import type { PersonaRole } from '../../shared/types.js';

interface NotificationRow {
  id: number;
  recipient_role: PersonaRole;
  recipient_name: string;
  recipient_employee_id: number | null;
  kind: string;
  title: string;
  message: string;
  link: string;
  dedupe_key: string;
  read_at: string | null;
  created_at: string;
}

interface OutboxRow {
  id: number;
  notification_id: number | null;
  to_name: string;
  to_address: string;
  subject: string;
  body: string;
  created_at: string;
}

function mapNotificationRow(row: NotificationRow): NotificationItem {
  return {
    id: row.id,
    recipientRole: row.recipient_role,
    recipientName: row.recipient_name,
    recipientEmployeeId: row.recipient_employee_id ?? null,
    kind: row.kind,
    title: row.title,
    message: row.message,
    link: row.link,
    dedupeKey: row.dedupe_key,
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

export class NotificationRepository {
  constructor(private readonly db: DatabaseSync) {}

  list(filters?: {
    role?: PersonaRole;
    recipientName?: string;
    unreadOnly?: boolean;
  }): NotificationItem[] {
    const conditions: string[] = [];
    const params: Array<string> = [];

    if (filters?.role && filters.role !== 'hr') {
      conditions.push('recipient_role = ?');
      params.push(filters.role);
    }
    if (filters?.recipientName && filters.role !== 'hr') {
      conditions.push('recipient_name = ?');
      params.push(filters.recipientName);
    }
    if (filters?.unreadOnly) {
      conditions.push('read_at IS NULL');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT * FROM notifications
        ${whereClause}
        ORDER BY created_at DESC, id DESC
        LIMIT 100
      `)
      .all(...params) as unknown as NotificationRow[];

    return rows.map(mapNotificationRow);
  }

  markRead(id: number): NotificationItem | null {
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare('UPDATE notifications SET read_at = COALESCE(read_at, ?) WHERE id = ?')
      .run(nowIso, id);
    if (Number(res.changes) === 0) return null;

    const row = this.db
      .prepare('SELECT * FROM notifications WHERE id = ?')
      .get(id) as unknown as NotificationRow;
    return mapNotificationRow(row);
  }

  markAllRead(filters?: { role?: PersonaRole; recipientName?: string }): number {
    const conditions: string[] = ['read_at IS NULL'];
    const params: Array<string> = [];

    if (filters?.role && filters.role !== 'hr') {
      conditions.push('recipient_role = ?');
      params.push(filters.role);
    }
    if (filters?.recipientName && filters.role !== 'hr') {
      conditions.push('recipient_name = ?');
      params.push(filters.recipientName);
    }

    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`UPDATE notifications SET read_at = ? WHERE ${conditions.join(' AND ')}`)
      .run(nowIso, ...params);
    return Number(res.changes);
  }

  createWithOutbox(params: {
    recipientRole: PersonaRole;
    recipientName: string;
    recipientEmployeeId?: number | null;
    kind: string;
    title: string;
    message: string;
    link: string;
    dedupeKey: string;
    emailSubject?: string;
    emailBody?: string;
    toAddress?: string;
  }): boolean {
    const nowIso = new Date().toISOString();
    const insertResult = this.db
      .prepare(`
        INSERT OR IGNORE INTO notifications
          (recipient_role, recipient_name, recipient_employee_id, kind, title, message, link, dedupe_key, read_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
      `)
      .run(
        params.recipientRole,
        params.recipientName,
        params.recipientEmployeeId ?? null,
        params.kind,
        params.title,
        params.message,
        params.link,
        params.dedupeKey,
        nowIso,
      );

    if (Number(insertResult.changes) === 0) {
      return false;
    }

    const notificationId = Number(insertResult.lastInsertRowid);
    const resolvedAddress =
      params.toAddress ?? this.resolveEmailAddress(params.recipientEmployeeId, params.recipientName);

    this.db
      .prepare(`
        INSERT INTO email_outbox (notification_id, to_name, to_address, subject, body, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(
        notificationId,
        params.recipientName,
        resolvedAddress,
        params.emailSubject ?? `[PDI Hub] ${params.title}`,
        params.emailBody ?? `${params.message}\n\nAcesse no sistema: ${params.link}`,
        nowIso,
      );

    return true;
  }

  listOutbox(): EmailOutboxItem[] {
    const rows = this.db
      .prepare('SELECT * FROM email_outbox ORDER BY created_at DESC, id DESC LIMIT 150')
      .all() as unknown as OutboxRow[];

    return rows.map((row) => ({
      id: row.id,
      notificationId: row.notification_id ?? null,
      toName: row.to_name,
      toAddress: row.to_address,
      subject: row.subject,
      body: row.body,
      createdAt: row.created_at,
    }));
  }

  private resolveEmailAddress(
    employeeId: number | null | undefined,
    recipientName: string,
  ): string {
    if (employeeId) {
      const emp = this.db
        .prepare('SELECT email FROM employees WHERE id = ?')
        .get(employeeId) as { email: string } | undefined;
      if (emp?.email) return emp.email;
    }

    const byName = this.db
      .prepare('SELECT email FROM employees WHERE LOWER(name) = LOWER(?) LIMIT 1')
      .get(recipientName) as { email: string } | undefined;
    return byName?.email ?? '(sem e-mail cadastrado)';
  }
}

import type { DatabaseSync } from 'node:sqlite';
import type {
  AuditEntityType,
  GlobalAuditLog,
} from '../../shared/enterpriseOpsTypes.js';
import type { PersonaRole } from '../../shared/types.js';

interface AuditRow {
  id: number;
  entity_type: AuditEntityType;
  entity_id: number | null;
  action: string;
  actor_name: string;
  actor_role: PersonaRole;
  summary: string;
  metadata_json: string;
  created_at: string;
}

function parseMetadata(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

function mapAuditRow(row: AuditRow): GlobalAuditLog {
  return {
    id: row.id,
    entityType: row.entity_type,
    entityId: row.entity_id ?? null,
    action: row.action,
    actorName: row.actor_name,
    actorRole: row.actor_role,
    summary: row.summary,
    metadata: parseMetadata(row.metadata_json),
    createdAt: row.created_at,
  };
}

export class AuditRepository {
  constructor(private readonly db: DatabaseSync) {}

  record(entry: {
    entityType: AuditEntityType;
    entityId?: number | null;
    action: string;
    actorName: string;
    actorRole: PersonaRole;
    summary: string;
    metadata?: Record<string, unknown>;
  }): GlobalAuditLog {
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO global_audit_logs (
          entity_type, entity_id, action, actor_name, actor_role, summary, metadata_json, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        entry.entityType,
        entry.entityId ?? null,
        entry.action,
        entry.actorName,
        entry.actorRole,
        entry.summary,
        JSON.stringify(entry.metadata ?? {}),
        nowIso,
      );

    const row = this.db
      .prepare('SELECT * FROM global_audit_logs WHERE id = ?')
      .get(Number(res.lastInsertRowid)) as unknown as AuditRow;
    return mapAuditRow(row);
  }

  list(filters?: {
    entityType?: AuditEntityType;
    search?: string;
    limit?: number;
  }): GlobalAuditLog[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filters?.entityType) {
      conditions.push('entity_type = ?');
      params.push(filters.entityType);
    }
    if (filters?.search) {
      const term = `%${filters.search.trim()}%`;
      conditions.push('(summary LIKE ? OR actor_name LIKE ? OR action LIKE ?)');
      params.push(term, term, term);
    }

    const whereClause =
      conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = Math.min(200, Math.max(1, filters?.limit ?? 100));
    params.push(limit);

    const rows = this.db
      .prepare(`
        SELECT *
        FROM global_audit_logs
        ${whereClause}
        ORDER BY created_at DESC, id DESC
        LIMIT ?
      `)
      .all(...params) as unknown as AuditRow[];

    return rows.map(mapAuditRow);
  }
}

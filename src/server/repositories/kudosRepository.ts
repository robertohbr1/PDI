import type { DatabaseSync } from 'node:sqlite';
import type { CreateKudosPostInput, ToggleKudosReactionInput } from '../../shared/ecosystemSchemas.js';
import type { KudosPost, KudosReactionType } from '../../shared/ecosystemTypes.js';
import type { PersonaRole } from '../../shared/types.js';
import { HttpError } from '../middleware/errorHandler.js';

interface KudosRow {
  id: number;
  from_name: string;
  from_role: PersonaRole;
  to_employee_id: number;
  to_employee_name: string;
  to_employee_department: string;
  cultural_value: string;
  message: string;
  created_at: string;
}

interface ReactionCountRow {
  post_id: number;
  reaction: KudosReactionType;
  count: number;
}

export class KudosRepository {
  constructor(private readonly db: DatabaseSync) {}

  private buildReactionsMap(postIds: number[]): Map<number, Record<KudosReactionType, number>> {
    const map = new Map<number, Record<KudosReactionType, number>>();
    for (const id of postIds) {
      map.set(id, { applause: 0, star: 0, heart: 0, rocket: 0 });
    }
    if (postIds.length === 0) return map;

    const placeholders = postIds.map(() => '?').join(', ');
    const rows = this.db
      .prepare(`
        SELECT post_id, reaction, COUNT(*) AS count
        FROM kudos_reactions
        WHERE post_id IN (${placeholders})
        GROUP BY post_id, reaction
      `)
      .all(...postIds) as unknown as ReactionCountRow[];

    for (const row of rows) {
      const bucket = map.get(row.post_id);
      if (bucket) {
        bucket[row.reaction] = row.count;
      }
    }
    return map;
  }

  listPosts(filters?: {
    culturalValue?: string;
    department?: string;
    toEmployeeId?: number;
  }): KudosPost[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (filters?.culturalValue) {
      conditions.push('k.cultural_value = ?');
      params.push(filters.culturalValue);
    }
    if (filters?.department) {
      conditions.push('e.department = ?');
      params.push(filters.department);
    }
    if (filters?.toEmployeeId) {
      conditions.push('k.to_employee_id = ?');
      params.push(filters.toEmployeeId);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`
        SELECT k.*, e.name AS to_employee_name, e.department AS to_employee_department
        FROM kudos_posts k
        INNER JOIN employees e ON e.id = k.to_employee_id
        ${whereClause}
        ORDER BY k.created_at DESC, k.id DESC
      `)
      .all(...params) as unknown as KudosRow[];

    const reactionsMap = this.buildReactionsMap(rows.map((r) => r.id));
    return rows.map((row) => ({
      id: row.id,
      fromName: row.from_name,
      fromRole: row.from_role,
      toEmployeeId: row.to_employee_id,
      toEmployeeName: row.to_employee_name,
      toEmployeeDepartment: row.to_employee_department,
      culturalValue: row.cultural_value,
      message: row.message,
      reactions: reactionsMap.get(row.id) ?? { applause: 0, star: 0, heart: 0, rocket: 0 },
      createdAt: row.created_at,
    }));
  }

  createPost(input: CreateKudosPostInput): KudosPost {
    const emp = this.db
      .prepare('SELECT id FROM employees WHERE id = ?')
      .get(input.toEmployeeId);
    if (!emp) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador homenageado não encontrado.');
    }

    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO kudos_posts (from_name, from_role, to_employee_id, cultural_value, message, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.fromName,
        input.fromRole,
        input.toEmployeeId,
        input.culturalValue,
        input.message,
        nowIso,
      );

    const id = Number(res.lastInsertRowid);
    return this.listPosts().find((p) => p.id === id)!;
  }

  toggleReaction(postId: number, input: ToggleKudosReactionInput): KudosPost {
    const exists = this.db.prepare('SELECT id FROM kudos_posts WHERE id = ?').get(postId);
    if (!exists) {
      throw new HttpError(404, 'KUDOS_NOT_FOUND', 'Reconhecimento no mural não encontrado.');
    }

    const existingReaction = this.db
      .prepare('SELECT id FROM kudos_reactions WHERE post_id = ? AND reaction = ? AND actor_name = ?')
      .get(postId, input.reaction, input.actorName) as { id: number } | undefined;

    if (existingReaction) {
      this.db.prepare('DELETE FROM kudos_reactions WHERE id = ?').run(existingReaction.id);
    } else {
      this.db
        .prepare(`
          INSERT INTO kudos_reactions (post_id, reaction, actor_name, created_at)
          VALUES (?, ?, ?, ?)
        `)
        .run(postId, input.reaction, input.actorName, new Date().toISOString());
    }

    return this.listPosts().find((p) => p.id === postId)!;
  }

  removePost(id: number): boolean {
    const res = this.db.prepare('DELETE FROM kudos_posts WHERE id = ?').run(id);
    return res.changes > 0;
  }
}

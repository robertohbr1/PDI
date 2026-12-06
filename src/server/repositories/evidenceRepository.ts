import type { DatabaseSync } from 'node:sqlite';
import type {
  CreateFileEvidenceInput,
  CreateLinkEvidenceInput,
  UpdateEvidenceInput,
} from '../../shared/learningSchemas.js';
import type { ActionEvidence, EvidenceKind } from '../../shared/learningTypes.js';
import { HttpError } from '../middleware/errorHandler.js';
import { FileStorageService } from '../services/fileStorage.js';

interface EvidenceRow {
  id: number;
  action_id: number;
  kind: EvidenceKind;
  title: string;
  url: string;
  original_file_name: string;
  stored_file_name: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string;
  created_at: string;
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

export class EvidenceRepository {
  constructor(
    private readonly db: DatabaseSync,
    private readonly storage: FileStorageService,
  ) {}

  listByAction(actionId: number): ActionEvidence[] {
    const rows = this.db
      .prepare(`
        SELECT * FROM action_evidences
        WHERE action_id = ?
        ORDER BY created_at DESC, id DESC
      `)
      .all(actionId) as unknown as EvidenceRow[];

    return rows.map(mapEvidenceRow);
  }

  getRawById(id: number): EvidenceRow | null {
    const row = this.db
      .prepare('SELECT * FROM action_evidences WHERE id = ?')
      .get(id) as unknown as EvidenceRow | undefined;
    return row ?? null;
  }

  addLink(actionId: number, input: CreateLinkEvidenceInput): ActionEvidence | null {
    const actionExists = this.db
      .prepare('SELECT id FROM pdi_actions WHERE id = ?')
      .get(actionId);
    if (!actionExists) return null;

    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO action_evidences
          (action_id, kind, title, url, original_file_name, stored_file_name, mime_type, size_bytes, uploaded_by, created_at)
        VALUES (?, 'link', ?, ?, '', '', '', 0, ?, ?)
      `)
      .run(actionId, input.title, input.url, input.uploadedBy, nowIso);

    const row = this.getRawById(Number(res.lastInsertRowid))!;
    return mapEvidenceRow(row);
  }

  addFile(actionId: number, input: CreateFileEvidenceInput): ActionEvidence | null {
    const actionExists = this.db
      .prepare('SELECT id FROM pdi_actions WHERE id = ?')
      .get(actionId);
    if (!actionExists) return null;

    const saved = this.storage.saveBase64File({
      fileName: input.fileName,
      contentBase64: input.contentBase64,
    });

    const nowIso = new Date().toISOString();
    try {
      const res = this.db
        .prepare(`
          INSERT INTO action_evidences
            (action_id, kind, title, url, original_file_name, stored_file_name, mime_type, size_bytes, uploaded_by, created_at)
          VALUES (?, 'file', ?, '', ?, ?, ?, ?, ?, ?)
        `)
        .run(
          actionId,
          input.title,
          saved.originalFileName,
          saved.storedFileName,
          input.mimeType,
          saved.sizeBytes,
          input.uploadedBy,
          nowIso,
        );

      const row = this.getRawById(Number(res.lastInsertRowid))!;
      return mapEvidenceRow(row);
    } catch (error) {
      this.storage.deleteFile(saved.storedFileName);
      throw error;
    }
  }

  update(id: number, input: UpdateEvidenceInput): ActionEvidence | null {
    const existing = this.getRawById(id);
    if (!existing) return null;

    if (existing.kind === 'file' && input.url !== undefined) {
      throw new HttpError(
        400,
        'VALIDATION_ERROR',
        'Não é possível alterar URL de evidência do tipo arquivo.',
      );
    }

    const nextTitle = input.title ?? existing.title;
    const nextUrl = existing.kind === 'link' ? (input.url ?? existing.url) : existing.url;

    this.db
      .prepare('UPDATE action_evidences SET title = ?, url = ? WHERE id = ?')
      .run(nextTitle, nextUrl, id);

    return mapEvidenceRow(this.getRawById(id)!);
  }

  remove(id: number): boolean {
    const existing = this.getRawById(id);
    if (!existing) return false;

    const res = this.db.prepare('DELETE FROM action_evidences WHERE id = ?').run(id);
    if (Number(res.changes) > 0) {
      if (existing.kind === 'file' && existing.stored_file_name) {
        this.storage.deleteFile(existing.stored_file_name);
      }
      return true;
    }
    return false;
  }
}

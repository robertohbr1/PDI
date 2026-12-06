import express, { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  createFileEvidenceSchema,
  createLinkEvidenceSchema,
  updateEvidenceSchema,
} from '../../shared/learningSchemas.js';
import {
  HttpError,
  parsePositiveIntParam,
} from '../middleware/errorHandler.js';
import { parseBody } from '../middleware/validate.js';
import { EvidenceRepository } from '../repositories/evidenceRepository.js';
import { FileStorageService } from '../services/fileStorage.js';

export function createEvidencesRouter(
  db: DatabaseSync,
  uploadsDir?: string,
): Router {
  const router = Router();
  const storage = new FileStorageService(uploadsDir);
  const repo = new EvidenceRepository(db, storage);

  router.get('/actions/:actionId/evidences', (req, res) => {
    const actionId = parsePositiveIntParam(req.params.actionId, 'actionId');
    res.json(repo.listByAction(actionId));
  });

  router.post('/actions/:actionId/evidences/link', (req, res) => {
    const actionId = parsePositiveIntParam(req.params.actionId, 'actionId');
    const input = parseBody(createLinkEvidenceSchema, req.body);
    const created = repo.addLink(actionId, input);
    if (!created) {
      throw new HttpError(404, 'ACTION_NOT_FOUND', 'Ação não encontrada.');
    }
    res.status(201).json(created);
  });

  // Limite maior específico para upload base64 (5 MB binário ~= 6,8 MB em base64).
  router.post(
    '/actions/:actionId/evidences/file',
    express.json({ limit: '8mb' }),
    (req, res) => {
      const actionId = parsePositiveIntParam(req.params.actionId, 'actionId');
      const input = parseBody(createFileEvidenceSchema, req.body);
      const created = repo.addFile(actionId, input);
      if (!created) {
        throw new HttpError(404, 'ACTION_NOT_FOUND', 'Ação não encontrada.');
      }
      res.status(201).json(created);
    },
  );

  router.get('/evidences/:id/download', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const row = repo.getRawById(id);
    if (!row || row.kind !== 'file' || !storage.exists(row.stored_file_name)) {
      throw new HttpError(404, 'EVIDENCE_NOT_FOUND', 'Arquivo de evidência não encontrado.');
    }

    const filePath = storage.resolveStoredPath(row.stored_file_name);
    res.setHeader(
      'Content-Type',
      row.mime_type || 'application/octet-stream',
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${row.original_file_name || 'evidencia'}"`,
    );
    res.sendFile(filePath);
  });

  router.put('/evidences/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateEvidenceSchema, req.body);
    const updated = repo.update(id, input);
    if (!updated) {
      throw new HttpError(404, 'EVIDENCE_NOT_FOUND', 'Evidência não encontrada.');
    }
    res.json(updated);
  });

  router.delete('/evidences/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!repo.remove(id)) {
      throw new HttpError(404, 'EVIDENCE_NOT_FOUND', 'Evidência não encontrada.');
    }
    res.status(204).send();
  });

  return router;
}

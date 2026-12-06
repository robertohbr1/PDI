import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { personaRoleSchema } from '../../shared/schemas.js';
import type { PersonaRole } from '../../shared/types.js';
import {
  HttpError,
  parsePositiveIntParam,
} from '../middleware/errorHandler.js';
import { parseOptionalString } from '../middleware/validate.js';
import { NotificationRepository } from '../repositories/notificationRepository.js';
import { NotificationService } from '../services/notificationService.js';

function parseOptionalRole(raw: unknown): PersonaRole | undefined {
  const str = parseOptionalString(raw);
  if (!str) return undefined;
  const parsed = personaRoleSchema.safeParse(str);
  return parsed.success ? parsed.data : undefined;
}

export function createNotificationsRouter(db: DatabaseSync): Router {
  const router = Router();
  const repo = new NotificationRepository(db);
  const service = new NotificationService(db);

  router.get('/notifications', (req, res) => {
    const role = parseOptionalRole(req.query.role);
    const recipientName = parseOptionalString(req.query.recipientName);
    const unreadOnly = req.query.unreadOnly === 'true';
    res.json(repo.list({ role, recipientName, unreadOnly }));
  });

  router.post('/notifications/:id/read', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const updated = repo.markRead(id);
    if (!updated) {
      throw new HttpError(404, 'NOTIFICATION_NOT_FOUND', 'Notificação não encontrada.');
    }
    res.json(updated);
  });

  router.post('/notifications/read-all', (req, res) => {
    const role = parseOptionalRole(req.query.role ?? req.body?.role);
    const recipientName = parseOptionalString(
      req.query.recipientName ?? req.body?.recipientName,
    );
    const count = repo.markAllRead({ role, recipientName });
    res.json({ markedRead: count });
  });

  router.post('/notifications/sweep', (_req, res) => {
    res.json(service.runDeadlineSweep());
  });

  router.get('/outbox', (_req, res) => {
    res.json(repo.listOutbox());
  });

  return router;
}

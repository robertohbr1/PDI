import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  convertFeedbackToObjectiveSchema,
  createContinuousFeedbackSchema,
  createFeedbackRequestSchema,
  declineFeedbackRequestSchema,
  feedbackFrameworkSchema,
  feedbackKindSchema,
  feedbackRequestStatusSchema,
  feedbackVisibilitySchema,
  generatePdiFromFeedbacksSchema,
  publishFeedbackSchema,
  respondFeedbackSchema,
  updateContinuousFeedbackSchema,
} from '../../shared/feedbackSchemas.js';
import type {
  FeedbackFramework,
  FeedbackKind,
  FeedbackRequestStatus,
  FeedbackVisibility,
} from '../../shared/feedbackTypes.js';
import { personaRoleSchema } from '../../shared/schemas.js';
import type { PersonaRole } from '../../shared/types.js';
import {
  HttpError,
  parsePositiveIntParam,
} from '../middleware/errorHandler.js';
import {
  parseBody,
  parseOptionalPositiveInt,
  parseOptionalString,
} from '../middleware/validate.js';
import { FeedbackRepository } from '../repositories/feedbackRepository.js';
import { FeedbackToPdiService } from '../services/feedbackToPdiService.js';

export function createFeedbacksRouter(db: DatabaseSync): Router {
  const router = Router();
  const repo = new FeedbackRepository(db);
  const toPdiService = new FeedbackToPdiService(db);

  // Analytics & Motor Feedback -> PDI (declarados antes de /feedbacks/:id)
  router.get('/feedbacks/analytics', (req, res) => {
    const cycleId = parseOptionalPositiveInt(req.query.cycleId);
    const department = parseOptionalString(req.query.department);
    res.json(repo.getAnalytics({ cycleId, department }));
  });

  router.post('/feedbacks/generate-pdi', (req, res) => {
    const input = parseBody(generatePdiFromFeedbacksSchema, req.body);
    res.status(201).json(toPdiService.generatePdiFromFeedbacks(input));
  });

  // Feedbacks 180° Contínuos
  router.get('/feedbacks', (req, res) => {
    const employeeId = parseOptionalPositiveInt(req.query.employeeId);
    const department = parseOptionalString(req.query.department);
    const cycleId = parseOptionalPositiveInt(req.query.cycleId);

    const rawKind = parseOptionalString(req.query.kind);
    let kind: FeedbackKind | undefined;
    if (rawKind) {
      const parsed = feedbackKindSchema.safeParse(rawKind);
      if (!parsed.success) {
        throw new HttpError(400, 'INVALID_FILTER', 'Tipo de feedback inválido.');
      }
      kind = parsed.data;
    }

    const rawFramework = parseOptionalString(req.query.framework);
    let framework: FeedbackFramework | undefined;
    if (rawFramework) {
      const parsed = feedbackFrameworkSchema.safeParse(rawFramework);
      if (!parsed.success) {
        throw new HttpError(400, 'INVALID_FILTER', 'Framework de feedback inválido.');
      }
      framework = parsed.data;
    }

    const rawVisibility = parseOptionalString(req.query.visibility);
    let visibility: FeedbackVisibility | undefined;
    if (rawVisibility) {
      const parsed = feedbackVisibilitySchema.safeParse(rawVisibility);
      if (!parsed.success) {
        throw new HttpError(400, 'INVALID_FILTER', 'Visibilidade de feedback inválida.');
      }
      visibility = parsed.data;
    }

    const rawViewerRole = parseOptionalString(req.query.viewerRole);
    let viewerRole: PersonaRole | undefined;
    if (rawViewerRole) {
      const parsed = personaRoleSchema.safeParse(rawViewerRole);
      if (!parsed.success) {
        throw new HttpError(400, 'INVALID_FILTER', 'Perfil visualizador inválido.');
      }
      viewerRole = parsed.data;
    }

    const pendingPdiOnly = req.query.pendingPdiOnly === 'true';
    const authorName = parseOptionalString(req.query.authorName);

    res.json(
      repo.listFeedbacks({
        employeeId,
        department,
        kind,
        framework,
        visibility,
        cycleId,
        viewerRole,
        pendingPdiOnly,
        authorName,
      }),
    );
  });

  router.post('/feedbacks', (req, res) => {
    const input = parseBody(createContinuousFeedbackSchema, req.body);
    res.status(201).json(repo.createFeedback(input));
  });

  router.put('/feedbacks/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateContinuousFeedbackSchema, req.body);
    const updated = repo.updateFeedback(id, input);
    if (!updated) {
      throw new HttpError(404, 'FEEDBACK_NOT_FOUND', 'Feedback não encontrado.');
    }
    res.json(updated);
  });

  router.post('/feedbacks/:id/publish', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(publishFeedbackSchema, req.body);
    res.json(repo.publishFeedback(id, input.actorName, input.actorRole));
  });

  router.post('/feedbacks/:id/respond', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(respondFeedbackSchema, req.body);
    res.json(repo.respondFeedback(id, input));
  });

  router.post('/feedbacks/:id/convert-to-objective', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(convertFeedbackToObjectiveSchema, req.body);
    res.status(201).json(toPdiService.convertFeedbackToObjective(id, input));
  });

  router.delete('/feedbacks/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!repo.removeFeedback(id)) {
      throw new HttpError(404, 'FEEDBACK_NOT_FOUND', 'Feedback não encontrado.');
    }
    res.status(204).send();
  });

  // Solicitações de Feedback 180° (Pull Feedback)
  router.get('/feedback-requests', (req, res) => {
    const employeeId = parseOptionalPositiveInt(req.query.employeeId);
    const rawStatus = parseOptionalString(req.query.status);
    let status: FeedbackRequestStatus | undefined;
    if (rawStatus) {
      const parsed = feedbackRequestStatusSchema.safeParse(rawStatus);
      if (!parsed.success) {
        throw new HttpError(400, 'INVALID_FILTER', 'Status de solicitação inválido.');
      }
      status = parsed.data;
    }
    const rawRole = parseOptionalString(req.query.responderRole);
    let responderRole: PersonaRole | undefined;
    if (rawRole) {
      const parsed = personaRoleSchema.safeParse(rawRole);
      if (!parsed.success) {
        throw new HttpError(400, 'INVALID_FILTER', 'Perfil de respondente inválido.');
      }
      responderRole = parsed.data;
    }

    res.json(repo.listRequests({ employeeId, status, responderRole }));
  });

  router.post('/feedback-requests', (req, res) => {
    const input = parseBody(createFeedbackRequestSchema, req.body);
    res.status(201).json(repo.createRequest(input));
  });

  router.post('/feedback-requests/:id/decline', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(declineFeedbackRequestSchema, req.body ?? {});
    res.json(repo.declineRequest(id, input.reason));
  });

  router.delete('/feedback-requests/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!repo.removeRequest(id)) {
      throw new HttpError(
        404,
        'FEEDBACK_REQUEST_NOT_FOUND',
        'Solicitação de feedback não encontrada.',
      );
    }
    res.status(204).send();
  });

  // Rastreabilidade: feedbacks que originaram um PDI
  router.get('/pdis/:pdiId/origin-feedbacks', (req, res) => {
    const pdiId = parsePositiveIntParam(req.params.pdiId, 'pdiId');
    res.json(repo.listOriginFeedbacksForPdi(pdiId));
  });

  return router;
}

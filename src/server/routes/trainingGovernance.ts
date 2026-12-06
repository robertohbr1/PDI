import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  createTrainingEvaluationSchema,
  createTrainingRequestSchema,
  decideTrainingRequestSchema,
  evaluateTrainingApplicationSchema,
  trainingRequestStatusSchema,
} from '../../shared/trainingGovernanceSchemas.js';
import type { TrainingRequestStatus } from '../../shared/trainingGovernanceTypes.js';
import {
  HttpError,
  parsePositiveIntParam,
} from '../middleware/errorHandler.js';
import {
  parseBody,
  parseOptionalPositiveInt,
  parseOptionalString,
} from '../middleware/validate.js';
import { TrainingGovernanceRepository } from '../repositories/trainingGovernanceRepository.js';

export function createTrainingGovernanceRouter(db: DatabaseSync): Router {
  const router = Router();
  const repo = new TrainingGovernanceRepository(db);

  // Solicitações e alçadas de treinamento
  router.get('/training-requests', (req, res) => {
    const cycleId = parseOptionalPositiveInt(req.query.cycleId);
    const employeeId = parseOptionalPositiveInt(req.query.employeeId);
    const department = parseOptionalString(req.query.department);
    const rawStatus = parseOptionalString(req.query.status);
    let status: TrainingRequestStatus | undefined;
    if (rawStatus) {
      const parsed = trainingRequestStatusSchema.safeParse(rawStatus);
      if (!parsed.success) {
        throw new HttpError(
          400,
          'INVALID_FILTER',
          'Status de solicitação inválido.',
        );
      }
      status = parsed.data;
    }
    res.json(repo.listRequests({ cycleId, employeeId, department, status }));
  });

  router.post('/training-requests', (req, res) => {
    const input = parseBody(createTrainingRequestSchema, req.body);
    res.status(201).json(repo.createRequest(input));
  });

  router.post('/training-requests/:id/decide', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(decideTrainingRequestSchema, req.body);
    res.json(repo.decideRequest(id, input));
  });

  router.delete('/training-requests/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!repo.removeRequest(id)) {
      throw new HttpError(
        404,
        'TRAINING_REQUEST_NOT_FOUND',
        'Solicitação de treinamento não encontrada.',
      );
    }
    res.status(204).send();
  });

  // Avaliações de eficácia (Kirkpatrick L1 & L3)
  router.get('/training-evaluations/summary', (_req, res) => {
    res.json(repo.listEffectivenessSummaries());
  });

  router.get('/training-evaluations', (req, res) => {
    const trainingId = parseOptionalPositiveInt(req.query.trainingId);
    const employeeId = parseOptionalPositiveInt(req.query.employeeId);
    res.json(repo.listEvaluations({ trainingId, employeeId }));
  });

  router.post('/training-evaluations', (req, res) => {
    const input = parseBody(createTrainingEvaluationSchema, req.body);
    res.status(201).json(repo.createEvaluation(input));
  });

  router.put('/training-evaluations/:id/application', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(evaluateTrainingApplicationSchema, req.body);
    const updated = repo.evaluateApplication(id, input);
    if (!updated) {
      throw new HttpError(
        404,
        'TRAINING_EVALUATION_NOT_FOUND',
        'Avaliação de treinamento não encontrada.',
      );
    }
    res.json(updated);
  });

  return router;
}

import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { generatePdiFromCareerPathSchema } from '../../shared/careerPathSchemas.js';
import {
  HttpError,
  parsePositiveIntParam,
} from '../middleware/errorHandler.js';
import { parseBody, parseOptionalPositiveInt } from '../middleware/validate.js';
import { RecommendationService } from '../services/recommendationService.js';

export function createCareerPathRouter(db: DatabaseSync): Router {
  const router = Router();
  const service = new RecommendationService(db);

  router.get('/employees/:id/career-options', (req, res) => {
    const employeeId = parsePositiveIntParam(req.params.id, 'id');
    res.json(service.listCareerTargetOptions(employeeId));
  });

  router.get('/employees/:id/career-simulation', (req, res) => {
    const employeeId = parsePositiveIntParam(req.params.id, 'id');
    const targetPositionId = parseOptionalPositiveInt(req.query.targetPositionId);
    if (!targetPositionId) {
      throw new HttpError(
        400,
        'VALIDATION_ERROR',
        'Informe o parâmetro targetPositionId para simular a movimentação.',
      );
    }
    const cycleId = parseOptionalPositiveInt(req.query.cycleId);
    res.json(service.simulateCareerPath(employeeId, targetPositionId, cycleId));
  });

  router.post('/employees/:id/career-simulation/generate-pdi', (req, res) => {
    const employeeId = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(generatePdiFromCareerPathSchema, req.body);
    res.status(201).json(service.generatePdiFromCareerPath(employeeId, input));
  });

  router.get('/employees/:id/recommendations', (req, res) => {
    const employeeId = parsePositiveIntParam(req.params.id, 'id');
    const targetPositionId = parseOptionalPositiveInt(req.query.targetPositionId);
    const cycleId = parseOptionalPositiveInt(req.query.cycleId);
    res.json(
      service.getEmployeeRecommendations(employeeId, {
        targetPositionId,
        cycleId,
      }),
    );
  });

  router.get('/pdis/:id/recommendations', (req, res) => {
    const pdiId = parsePositiveIntParam(req.params.id, 'id');
    res.json(service.getPdiRecommendations(pdiId));
  });

  return router;
}

import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  createStrategicOkrSchema,
  updateStrategicOkrSchema,
} from '../../shared/growthSchemas.js';
import {
  HttpError,
  parsePositiveIntParam,
} from '../middleware/errorHandler.js';
import {
  parseBody,
  parseOptionalPositiveInt,
  parseOptionalString,
} from '../middleware/validate.js';
import { GrowthRepository } from '../repositories/growthRepository.js';

export function createGrowthRouter(db: DatabaseSync): Router {
  const router = Router();
  const repo = new GrowthRepository(db);

  // Evolução longitudinal de competências 180° por ciclo
  router.get('/employees/:id/competency-evolution', (req, res) => {
    const employeeId = parsePositiveIntParam(req.params.id, 'id');
    const evolution = repo.getEmployeeCompetencyEvolution(employeeId);
    if (!evolution) {
      throw new HttpError(
        404,
        'EMPLOYEE_NOT_FOUND',
        'Colaborador não encontrado.',
      );
    }
    res.json(evolution);
  });

  // OKRs Estratégicos
  router.get('/okrs', (req, res) => {
    const cycleId = parseOptionalPositiveInt(req.query.cycleId);
    const department = parseOptionalString(req.query.department);
    res.json(repo.listOkrs({ cycleId, department }));
  });

  router.post('/okrs', (req, res) => {
    const input = parseBody(createStrategicOkrSchema, req.body);
    res.status(201).json(repo.createOkr(input));
  });

  router.put('/okrs/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateStrategicOkrSchema, req.body);
    const updated = repo.updateOkr(id, input);
    if (!updated) {
      throw new HttpError(404, 'OKR_NOT_FOUND', 'OKR não encontrado.');
    }
    res.json(updated);
  });

  router.delete('/okrs/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!repo.removeOkr(id)) {
      throw new HttpError(404, 'OKR_NOT_FOUND', 'OKR não encontrado.');
    }
    res.status(204).send();
  });

  return router;
}

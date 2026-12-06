import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  createTrainingSchema,
  updateTrainingSchema,
  upsertDepartmentBudgetSchema,
} from '../../shared/learningSchemas.js';
import {
  HttpError,
  parsePositiveIntParam,
} from '../middleware/errorHandler.js';
import { parseBody, parseOptionalPositiveInt, parseOptionalString } from '../middleware/validate.js';
import { LearningRepository } from '../repositories/learningRepository.js';

export function createLearningRouter(db: DatabaseSync): Router {
  const router = Router();
  const repo = new LearningRepository(db);

  router.get('/trainings', (req, res) => {
    const activeOnly = req.query.activeOnly === 'true';
    res.json(repo.listTrainings(activeOnly));
  });

  router.post('/trainings', (req, res) => {
    const input = parseBody(createTrainingSchema, req.body);
    res.status(201).json(repo.createTraining(input));
  });

  router.put('/trainings/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateTrainingSchema, req.body);
    const updated = repo.updateTraining(id, input);
    if (!updated) {
      throw new HttpError(404, 'TRAINING_NOT_FOUND', 'Treinamento não encontrado.');
    }
    res.json(updated);
  });

  router.delete('/trainings/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!repo.removeTraining(id)) {
      throw new HttpError(404, 'TRAINING_NOT_FOUND', 'Treinamento não encontrado.');
    }
    res.status(204).send();
  });

  router.get('/budgets', (req, res) => {
    const cycleId = parseOptionalPositiveInt(req.query.cycleId);
    res.json(repo.listDepartmentBudgets(cycleId));
  });

  router.put('/budgets', (req, res) => {
    const input = parseBody(upsertDepartmentBudgetSchema, req.body);
    const saved = repo.upsertDepartmentBudget(input);
    if (!saved) {
      throw new HttpError(404, 'CYCLE_NOT_FOUND', 'Ciclo não encontrado.');
    }
    res.json(saved);
  });

  router.delete('/budgets', (req, res) => {
    const cycleId = parsePositiveIntParam(
      typeof req.query.cycleId === 'string' ? req.query.cycleId : undefined,
      'cycleId',
    );
    const department = parseOptionalString(req.query.department);
    if (!department) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Parâmetro "department" é obrigatório.');
    }
    if (!repo.removeDepartmentBudget(cycleId, department)) {
      throw new HttpError(
        404,
        'BUDGET_NOT_FOUND',
        'Orçamento não encontrado para o departamento e ciclo informados.',
      );
    }
    res.status(204).send();
  });

  router.get('/mentors', (_req, res) => {
    res.json(repo.listMentors());
  });

  return router;
}

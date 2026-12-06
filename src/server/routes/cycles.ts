import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { createCycleSchema, updateCycleSchema } from '../../shared/schemas.js';
import {
  HttpError,
  parsePositiveIntParam,
} from '../middleware/errorHandler.js';
import { parseBody } from '../middleware/validate.js';
import { CycleRepository } from '../repositories/cycleRepository.js';

export function createCyclesRouter(db: DatabaseSync): Router {
  const router = Router();
  const repo = new CycleRepository(db);

  router.get('/', (_req, res) => {
    res.json(repo.list());
  });

  router.get('/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const cycle = repo.getById(id);
    if (!cycle) {
      throw new HttpError(404, 'CYCLE_NOT_FOUND', 'Ciclo não encontrado.');
    }
    res.json(cycle);
  });

  router.post('/', (req, res) => {
    const input = parseBody(createCycleSchema, req.body);
    const created = repo.create(input);
    res.status(201).json(created);
  });

  router.put('/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateCycleSchema, req.body);
    const updated = repo.update(id, input);
    if (!updated) {
      throw new HttpError(404, 'CYCLE_NOT_FOUND', 'Ciclo não encontrado.');
    }
    res.json(updated);
  });

  router.delete('/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const removed = repo.remove(id);
    if (!removed) {
      throw new HttpError(404, 'CYCLE_NOT_FOUND', 'Ciclo não encontrado.');
    }
    res.status(204).send();
  });

  return router;
}

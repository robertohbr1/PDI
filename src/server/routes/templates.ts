import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  createPdiTemplateSchema,
  createTemplateFromPdiSchema,
  instantiateTemplateSchema,
  updatePdiTemplateSchema,
} from '../../shared/engagementSchemas.js';
import {
  HttpError,
  parsePositiveIntParam,
} from '../middleware/errorHandler.js';
import { parseBody } from '../middleware/validate.js';
import { TemplateRepository } from '../repositories/templateRepository.js';

export function createTemplatesRouter(db: DatabaseSync): Router {
  const router = Router();
  const repo = new TemplateRepository(db);

  router.get('/templates', (_req, res) => {
    res.json(repo.list());
  });

  router.post('/templates', (req, res) => {
    const input = parseBody(createPdiTemplateSchema, req.body);
    res.status(201).json(repo.create(input));
  });

  router.post('/templates/from-pdi/:pdiId', (req, res) => {
    const pdiId = parsePositiveIntParam(req.params.pdiId, 'pdiId');
    const input = parseBody(createTemplateFromPdiSchema, req.body);
    const created = repo.createFromPdi(pdiId, input);
    if (!created) {
      throw new HttpError(404, 'PDI_NOT_FOUND', 'PDI não encontrado.');
    }
    res.status(201).json(created);
  });

  router.put('/templates/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updatePdiTemplateSchema, req.body);
    const updated = repo.update(id, input);
    if (!updated) {
      throw new HttpError(404, 'TEMPLATE_NOT_FOUND', 'Template não encontrado.');
    }
    res.json(updated);
  });

  router.delete('/templates/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!repo.remove(id)) {
      throw new HttpError(404, 'TEMPLATE_NOT_FOUND', 'Template não encontrado.');
    }
    res.status(204).send();
  });

  router.post('/templates/:id/instantiate', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(instantiateTemplateSchema, req.body);
    const pdi = repo.instantiate(id, input);
    if (!pdi) {
      throw new HttpError(404, 'TEMPLATE_NOT_FOUND', 'Template não encontrado.');
    }
    res.status(201).json(pdi);
  });

  return router;
}

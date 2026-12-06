import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { workflowTransitionSchema } from '../../shared/schemas.js';
import { parsePositiveIntParam } from '../middleware/errorHandler.js';
import { parseBody } from '../middleware/validate.js';
import { WorkflowService } from '../services/workflowService.js';

export function createWorkflowRouter(db: DatabaseSync): Router {
  const router = Router();
  const service = new WorkflowService(db);

  router.post('/pdis/:id/workflow/submit', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(workflowTransitionSchema, req.body);
    res.json(service.transition(id, 'submit', input));
  });

  router.post('/pdis/:id/workflow/approve', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(workflowTransitionSchema, req.body);
    res.json(service.transition(id, 'approve', input));
  });

  router.post('/pdis/:id/workflow/return', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(workflowTransitionSchema, req.body);
    res.json(service.transition(id, 'return', input));
  });

  router.post('/pdis/:id/workflow/reopen', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(workflowTransitionSchema, req.body);
    res.json(service.transition(id, 'reopen', input));
  });

  return router;
}

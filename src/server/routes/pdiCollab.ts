import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  createChangeRequestSchema,
  createPdiCommentSchema,
  createSupportCommitmentSchema,
  decideChangeRequestSchema,
  decidePdiCommentSchema,
  pdiWizardCreateSchema,
  updateSupportCommitmentSchema,
} from '../../shared/journeySchemas.js';
import { HttpError, parsePositiveIntParam } from '../middleware/errorHandler.js';
import { parseBody, parseOptionalPositiveInt } from '../middleware/validate.js';
import { PdiCollabRepository } from '../repositories/pdiCollabRepository.js';
import { PdiWizardService } from '../services/pdiWizardService.js';

export function createPdiCollabRouter(db: DatabaseSync): Router {
  const router = Router();
  const repo = new PdiCollabRepository(db);
  const wizard = new PdiWizardService(db);

  // Wizard guiado de criação do PDI pelo avaliado (antes de rotas /pdis/:id)
  router.post('/pdis/wizard', (req, res) => {
    const input = parseBody(pdiWizardCreateSchema, req.body);
    res.status(201).json(wizard.createFromWizard(input));
  });

  // Comentários e sugestões em thread
  router.get('/pdis/:pdiId/comments', (req, res) => {
    const pdiId = parsePositiveIntParam(req.params.pdiId, 'pdiId');
    res.json(repo.listComments(pdiId));
  });

  router.post('/pdis/:pdiId/comments', (req, res) => {
    const pdiId = parsePositiveIntParam(req.params.pdiId, 'pdiId');
    const input = parseBody(createPdiCommentSchema, req.body);
    res.status(201).json(repo.createComment(pdiId, input));
  });

  router.post('/pdi-comments/:id/decide', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(decidePdiCommentSchema, req.body);
    res.json(repo.decideComment(id, input));
  });

  router.delete('/pdi-comments/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!repo.removeComment(id)) {
      throw new HttpError(404, 'COMMENT_NOT_FOUND', 'Comentário não encontrado.');
    }
    res.status(204).send();
  });

  // Histórico de versões e diff estrutural
  router.get('/pdis/:pdiId/versions', (req, res) => {
    const pdiId = parsePositiveIntParam(req.params.pdiId, 'pdiId');
    res.json(repo.listVersions(pdiId));
  });

  router.get('/pdis/:pdiId/versions/diff', (req, res) => {
    const pdiId = parsePositiveIntParam(req.params.pdiId, 'pdiId');
    const fromVersion = parseOptionalPositiveInt(req.query.fromVersion);
    const toVersion = parseOptionalPositiveInt(req.query.toVersion);
    if (!fromVersion || !toVersion) {
      throw new HttpError(
        400,
        'VALIDATION_ERROR',
        'Informe os parâmetros fromVersion e toVersion positivos.',
      );
    }
    res.json(repo.diffVersions(pdiId, fromVersion, toVersion));
  });

  // Acordos de apoio do avaliador
  router.get('/pdis/:pdiId/support-commitments', (req, res) => {
    const pdiId = parsePositiveIntParam(req.params.pdiId, 'pdiId');
    res.json(repo.listSupportCommitments(pdiId));
  });

  router.post('/pdis/:pdiId/support-commitments', (req, res) => {
    const pdiId = parsePositiveIntParam(req.params.pdiId, 'pdiId');
    const input = parseBody(createSupportCommitmentSchema, req.body);
    res.status(201).json(repo.createSupportCommitment(pdiId, input));
  });

  router.put('/support-commitments/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateSupportCommitmentSchema, req.body);
    const updated = repo.updateSupportCommitment(id, input);
    if (!updated) {
      throw new HttpError(404, 'SUPPORT_COMMITMENT_NOT_FOUND', 'Acordo de apoio não encontrado.');
    }
    res.json(updated);
  });

  router.delete('/support-commitments/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!repo.removeSupportCommitment(id)) {
      throw new HttpError(404, 'SUPPORT_COMMITMENT_NOT_FOUND', 'Acordo de apoio não encontrado.');
    }
    res.status(204).send();
  });

  // Pedidos de revisão do PDI pelo avaliado
  router.get('/pdis/:pdiId/change-requests', (req, res) => {
    const pdiId = parsePositiveIntParam(req.params.pdiId, 'pdiId');
    res.json(repo.listChangeRequests(pdiId));
  });

  router.post('/pdis/:pdiId/change-requests', (req, res) => {
    const pdiId = parsePositiveIntParam(req.params.pdiId, 'pdiId');
    const input = parseBody(createChangeRequestSchema, req.body);
    res.status(201).json(repo.createChangeRequest(pdiId, input));
  });

  router.post('/change-requests/:id/decide', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(decideChangeRequestSchema, req.body);
    res.json(repo.decideChangeRequest(id, input));
  });

  return router;
}

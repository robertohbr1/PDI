import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { buildPdiDetailCsv, buildPdiPortfolioCsv } from '../../shared/csvExport.js';
import {
  acknowledgePdiSchema,
  carryOverPdiSchema,
} from '../../shared/growthSchemas.js';
import {
  createActionSchema,
  createCheckinSchema,
  createObjectiveSchema,
  createPdiSchema,
  pdiPlanTypeSchema,
  pdiStatusSchema,
  updateActionSchema,
  updateObjectiveSchema,
  updatePdiSchema,
} from '../../shared/schemas.js';
import type { PdiPlanType, PdiStatus } from '../../shared/types.js';
import {
  HttpError,
  parsePositiveIntParam,
} from '../middleware/errorHandler.js';
import {
  parseBody,
  parseOptionalPositiveInt,
  parseOptionalString,
} from '../middleware/validate.js';
import { PdiContentRepository } from '../repositories/pdiContentRepository.js';
import { PdiRepository, type PdiListFilters } from '../repositories/pdiRepository.js';

function sanitizeFileSlug(text: string): string {
  return text
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .replaceAll(/^-+|-+$/g, '')
    .slice(0, 48);
}

function extractPdiFilters(query: Record<string, unknown>): PdiListFilters {
  const rawStatus = parseOptionalString(query.status);
  let status: PdiStatus | undefined;
  if (rawStatus) {
    const parsed = pdiStatusSchema.safeParse(rawStatus);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_FILTER', 'Filtro de status do PDI inválido.');
    }
    status = parsed.data;
  }

  const rawPlanType = parseOptionalString(query.planType);
  let planType: PdiPlanType | undefined;
  if (rawPlanType) {
    const parsedPlan = pdiPlanTypeSchema.safeParse(rawPlanType);
    if (!parsedPlan.success) {
      throw new HttpError(400, 'INVALID_FILTER', 'Filtro de modalidade do PDI inválido.');
    }
    planType = parsedPlan.data;
  }

  return {
    search: parseOptionalString(query.search),
    cycleId: parseOptionalPositiveInt(query.cycleId),
    department: parseOptionalString(query.department),
    status,
    planType,
    excludePip: query.excludePip === 'true',
    overdueOnly: query.overdueOnly === 'true',
    employeeId: parseOptionalPositiveInt(query.employeeId),
    managerName: parseOptionalString(query.managerName),
  };
}

export function createPdisRouter(db: DatabaseSync): Router {
  const router = Router();
  const repo = new PdiRepository(db);
  const contentRepo = new PdiContentRepository(db);

  router.get('/pdis', (req, res) => {
    const filters = extractPdiFilters(req.query as Record<string, unknown>);
    res.json(repo.listSummaries(filters));
  });

  router.get('/export/pdis.csv', (req, res) => {
    const filters = extractPdiFilters(req.query as Record<string, unknown>);
    const summaries = repo.listSummaries(filters);
    const csv = buildPdiPortfolioCsv(summaries);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="carteira-pdis.csv"');
    res.send(csv);
  });

  router.get('/pdis/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const detail = repo.getDetail(id);
    if (!detail) {
      throw new HttpError(404, 'PDI_NOT_FOUND', 'PDI não encontrado.');
    }
    res.json(detail);
  });

  router.get('/pdis/:id/export/csv', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const detail = repo.getDetail(id);
    if (!detail) {
      throw new HttpError(404, 'PDI_NOT_FOUND', 'PDI não encontrado.');
    }
    const slug = sanitizeFileSlug(detail.employee.name) || String(id);
    const csv = buildPdiDetailCsv(detail);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="pdi-${id}-${slug}.csv"`);
    res.send(csv);
  });

  router.post('/pdis', (req, res) => {
    const input = parseBody(createPdiSchema, req.body);
    const created = repo.createPdi(input);
    res.status(201).json(created);
  });

  router.put('/pdis/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updatePdiSchema, req.body);
    const updated = repo.updatePdi(id, input);
    if (!updated) {
      throw new HttpError(404, 'PDI_NOT_FOUND', 'PDI não encontrado.');
    }
    res.json(updated);
  });

  router.post('/pdis/:id/acknowledge', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(acknowledgePdiSchema, req.body);
    const updated = repo.acknowledgePdi(id, input);
    if (!updated) {
      throw new HttpError(404, 'PDI_NOT_FOUND', 'PDI não encontrado.');
    }
    res.json(updated);
  });

  router.post('/pdis/:id/carry-over', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(carryOverPdiSchema, req.body);
    res.status(201).json(repo.carryOverPdi(id, input));
  });

  router.delete('/pdis/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const removed = repo.removePdi(id);
    if (!removed) {
      throw new HttpError(404, 'PDI_NOT_FOUND', 'PDI não encontrado.');
    }
    res.status(204).send();
  });

  router.post('/pdis/:pdiId/objectives', (req, res) => {
    const pdiId = parsePositiveIntParam(req.params.pdiId, 'pdiId');
    const input = parseBody(createObjectiveSchema, req.body);
    const created = contentRepo.createObjective(pdiId, input);
    if (!created) {
      throw new HttpError(404, 'PDI_NOT_FOUND', 'PDI não encontrado.');
    }
    res.status(201).json(created);
  });

  router.put('/objectives/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateObjectiveSchema, req.body);
    const updated = contentRepo.updateObjective(id, input);
    if (!updated) {
      throw new HttpError(404, 'OBJECTIVE_NOT_FOUND', 'Objetivo não encontrado.');
    }
    res.json(updated);
  });

  router.delete('/objectives/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const removed = contentRepo.removeObjective(id);
    if (!removed) {
      throw new HttpError(404, 'OBJECTIVE_NOT_FOUND', 'Objetivo não encontrado.');
    }
    res.status(204).send();
  });

  router.post('/objectives/:objectiveId/actions', (req, res) => {
    const objectiveId = parsePositiveIntParam(req.params.objectiveId, 'objectiveId');
    const input = parseBody(createActionSchema, req.body);
    const created = contentRepo.createAction(objectiveId, input);
    if (!created) {
      throw new HttpError(404, 'OBJECTIVE_NOT_FOUND', 'Objetivo não encontrado.');
    }
    res.status(201).json(created);
  });

  router.put('/actions/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateActionSchema, req.body);
    const updated = contentRepo.updateAction(id, input);
    if (!updated) {
      throw new HttpError(404, 'ACTION_NOT_FOUND', 'Ação não encontrada.');
    }
    res.json(updated);
  });

  router.patch('/actions/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateActionSchema, req.body);
    const updated = contentRepo.updateAction(id, input);
    if (!updated) {
      throw new HttpError(404, 'ACTION_NOT_FOUND', 'Ação não encontrada.');
    }
    res.json(updated);
  });

  router.delete('/actions/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const removed = contentRepo.removeAction(id);
    if (!removed) {
      throw new HttpError(404, 'ACTION_NOT_FOUND', 'Ação não encontrada.');
    }
    res.status(204).send();
  });

  router.post('/pdis/:pdiId/checkins', (req, res) => {
    const pdiId = parsePositiveIntParam(req.params.pdiId, 'pdiId');
    const input = parseBody(createCheckinSchema, req.body);
    const created = contentRepo.createCheckin(pdiId, input);
    if (!created) {
      throw new HttpError(404, 'PDI_NOT_FOUND', 'PDI não encontrado.');
    }
    res.status(201).json(created);
  });

  router.delete('/checkins/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const removed = contentRepo.removeCheckin(id);
    if (!removed) {
      throw new HttpError(404, 'CHECKIN_NOT_FOUND', 'Check-in não encontrado.');
    }
    res.status(204).send();
  });

  return router;
}

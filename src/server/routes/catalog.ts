import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  createCareerTrackSchema,
  createCompetencySchema,
  createJobPositionSchema,
  saveAssessmentLevelSchema,
  setPositionCompetenciesSchema,
  updateCareerTrackSchema,
  updateCompetencySchema,
  updateJobPositionSchema,
} from '../../shared/catalogSchemas.js';
import {
  HttpError,
  parsePositiveIntParam,
} from '../middleware/errorHandler.js';
import { parseBody, parseOptionalString } from '../middleware/validate.js';
import { AssessmentRepository } from '../repositories/assessmentRepository.js';
import { CatalogRepository } from '../repositories/catalogRepository.js';

export function createCatalogRouter(db: DatabaseSync): Router {
  const router = Router();
  const catalog = new CatalogRepository(db);
  const assessments = new AssessmentRepository(db);

  // Trilhas de carreira
  router.get('/tracks', (_req, res) => {
    res.json(catalog.listTracks());
  });
  router.post('/tracks', (req, res) => {
    const input = parseBody(createCareerTrackSchema, req.body);
    res.status(201).json(catalog.createTrack(input));
  });
  router.put('/tracks/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateCareerTrackSchema, req.body);
    const updated = catalog.updateTrack(id, input);
    if (!updated) throw new HttpError(404, 'TRACK_NOT_FOUND', 'Trilha não encontrada.');
    res.json(updated);
  });
  router.delete('/tracks/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!catalog.removeTrack(id)) {
      throw new HttpError(404, 'TRACK_NOT_FOUND', 'Trilha não encontrada.');
    }
    res.status(204).send();
  });

  // Cargos
  router.get('/positions', (_req, res) => {
    res.json(catalog.listPositions());
  });
  router.post('/positions', (req, res) => {
    const input = parseBody(createJobPositionSchema, req.body);
    res.status(201).json(catalog.createPosition(input));
  });
  router.put('/positions/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateJobPositionSchema, req.body);
    const updated = catalog.updatePosition(id, input);
    if (!updated) throw new HttpError(404, 'POSITION_NOT_FOUND', 'Cargo não encontrado.');
    res.json(updated);
  });
  router.delete('/positions/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!catalog.removePosition(id)) {
      throw new HttpError(404, 'POSITION_NOT_FOUND', 'Cargo não encontrado.');
    }
    res.status(204).send();
  });
  router.put('/positions/:id/competencies', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(setPositionCompetenciesSchema, req.body);
    const updated = catalog.setPositionCompetencies(id, input);
    if (!updated) throw new HttpError(404, 'POSITION_NOT_FOUND', 'Cargo não encontrado.');
    res.json(updated);
  });

  // Competências
  router.get('/competencies', (_req, res) => {
    res.json(catalog.listCompetencies());
  });
  router.post('/competencies', (req, res) => {
    const input = parseBody(createCompetencySchema, req.body);
    res.status(201).json(catalog.createCompetency(input));
  });
  router.put('/competencies/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateCompetencySchema, req.body);
    const updated = catalog.updateCompetency(id, input);
    if (!updated) {
      throw new HttpError(404, 'COMPETENCY_NOT_FOUND', 'Competência não encontrada.');
    }
    res.json(updated);
  });
  router.delete('/competencies/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!catalog.removeCompetency(id)) {
      throw new HttpError(404, 'COMPETENCY_NOT_FOUND', 'Competência não encontrada.');
    }
    res.status(204).send();
  });

  // Avaliações e lacunas
  router.get('/employees/:id/assessments', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const profile = assessments.getEmployeeGapProfile(id);
    if (!profile) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }
    res.json(profile);
  });
  router.get('/employees/:id/gaps', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const profile = assessments.getEmployeeGapProfile(id);
    if (!profile) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }
    res.json(profile);
  });
  router.put('/employees/:id/assessments/self', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(saveAssessmentLevelSchema, req.body);
    const updated = assessments.saveAssessmentLevel(id, 'self', input);
    if (!updated) {
      throw new HttpError(
        404,
        'ASSESSMENT_TARGET_NOT_FOUND',
        'Colaborador ou competência não encontrado.',
      );
    }
    res.json(updated);
  });
  router.put('/employees/:id/assessments/manager', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(saveAssessmentLevelSchema, req.body);
    const updated = assessments.saveAssessmentLevel(id, 'manager', input);
    if (!updated) {
      throw new HttpError(
        404,
        'ASSESSMENT_TARGET_NOT_FOUND',
        'Colaborador ou competência não encontrado.',
      );
    }
    res.json(updated);
  });
  router.delete('/employees/:id/assessments/:competencyId', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const competencyId = parsePositiveIntParam(req.params.competencyId, 'competencyId');
    const rawScope = parseOptionalString(req.query.scope) ?? 'all';
    if (rawScope !== 'self' && rawScope !== 'manager' && rawScope !== 'all') {
      throw new HttpError(400, 'INVALID_FILTER', 'Escopo de limpeza inválido.');
    }
    const updated = assessments.clearAssessmentLevel(id, competencyId, rawScope);
    if (!updated) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }
    res.json(updated);
  });
  router.get('/gaps/departments', (req, res) => {
    const department = parseOptionalString(req.query.department);
    res.json(assessments.getDepartmentGapMap(department));
  });

  return router;
}

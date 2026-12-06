import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  createSuccessionCandidateSchema,
  updateSuccessionCandidateSchema,
  upsertPerformanceReviewSchema,
} from '../../shared/catalogSchemas.js';
import {
  calibrateReviewSchema,
  calibrationStatusSchema,
  generateSuccessionPdiSchema,
  releaseCycleCalibrationSchema,
  upsertRetentionRiskSchema,
} from '../../shared/talentGovernanceSchemas.js';
import type { RetentionAlertLevel } from '../../shared/talentGovernanceTypes.js';
import {
  HttpError,
  parsePositiveIntParam,
} from '../middleware/errorHandler.js';
import {
  parseBody,
  parseOptionalPositiveInt,
  parseOptionalString,
} from '../middleware/validate.js';
import { RetentionRiskRepository } from '../repositories/retentionRiskRepository.js';
import { PdiRepository } from '../repositories/pdiRepository.js';
import { TalentRepository } from '../repositories/talentRepository.js';
import { RecommendationService } from '../services/recommendationService.js';

export function createTalentRouter(db: DatabaseSync): Router {
  const router = Router();
  const repo = new TalentRepository(db);
  const retentionRepo = new RetentionRiskRepository(db);
  const recommendations = new RecommendationService(db);

  router.get('/performance-reviews', (req, res) => {
    const cycleId = parseOptionalPositiveInt(req.query.cycleId);
    const department = parseOptionalString(req.query.department);
    const employeeId = parseOptionalPositiveInt(req.query.employeeId);
    const rawCalStatus = parseOptionalString(req.query.calibrationStatus);
    const releasedOnly = req.query.releasedOnly === 'true';

    let calibrationStatus = undefined;
    if (rawCalStatus) {
      const parsed = calibrationStatusSchema.safeParse(rawCalStatus);
      if (!parsed.success) {
        throw new HttpError(
          400,
          'INVALID_FILTER',
          'Status de calibração inválido.',
        );
      }
      calibrationStatus = parsed.data;
    }

    res.json(
      repo.listPerformanceReviews({
        cycleId,
        department,
        employeeId,
        calibrationStatus,
        releasedOnly,
      }),
    );
  });

  router.get('/performance-reviews/calibration-summary', (req, res) => {
    const cycleId = parseOptionalPositiveInt(req.query.cycleId);
    const department = parseOptionalString(req.query.department);
    res.json(repo.getCalibrationSummary({ cycleId, department }));
  });

  router.post('/performance-reviews/release-cycle', (req, res) => {
    const input = parseBody(releaseCycleCalibrationSchema, req.body);
    res.json(repo.releaseCalibratedCycle(input));
  });

  router.post('/performance-reviews', (req, res) => {
    const input = parseBody(upsertPerformanceReviewSchema, req.body);
    res.status(201).json(repo.upsertPerformanceReview(input));
  });

  router.get('/performance-reviews/:id/calibration-events', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    res.json(repo.listCalibrationEvents(id));
  });

  router.post('/performance-reviews/:id/calibrate', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(calibrateReviewSchema, req.body);
    res.json(repo.calibratePerformanceReview(id, input));
  });

  router.delete('/performance-reviews/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!repo.removePerformanceReview(id)) {
      throw new HttpError(404, 'REVIEW_NOT_FOUND', 'Avaliação não encontrada.');
    }
    res.status(204).send();
  });

  // Sucessão
  router.get('/succession', (_req, res) => {
    res.json(repo.listCriticalSuccession());
  });

  router.post('/succession/candidates', (req, res) => {
    const input = parseBody(createSuccessionCandidateSchema, req.body);
    res.status(201).json(repo.addSuccessionCandidate(input));
  });

  router.put('/succession/candidates/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateSuccessionCandidateSchema, req.body);
    const updated = repo.updateSuccessionCandidate(id, input);
    if (!updated) {
      throw new HttpError(404, 'CANDIDATE_NOT_FOUND', 'Sucessor não encontrado.');
    }
    res.json(updated);
  });

  router.post('/succession/candidates/:id/generate-pdi', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const candidate = repo.getSuccessionCandidateById(id);
    if (!candidate) {
      throw new HttpError(404, 'CANDIDATE_NOT_FOUND', 'Sucessor não encontrado.');
    }

    const input = parseBody(generateSuccessionPdiSchema, req.body);
    const pdi = recommendations.generatePdiFromCareerPath(
      candidate.employeeId,
      {
        targetPositionId: candidate.positionId,
        cycleId: input.cycleId,
        title: `PDI de Sucessão: ${candidate.positionName}`,
        careerGoal: `Preparar ${candidate.employeeName} para assumir o cargo crítico de ${candidate.positionName}.`,
        startDate: input.startDate,
        maxObjectives: 3,
        includeBudgetFriendlyOnly: false,
        actorName: input.actorName,
        actorRole: input.actorRole,
      },
    );

    const updatedCandidate = repo.linkSuccessionCandidatePdi(id, pdi.id);
    const updatedPdi =
      new PdiRepository(db).updatePdi(pdi.id, { planType: 'succession' }) ?? pdi;
    res.status(201).json({ candidate: updatedCandidate, pdi: updatedPdi });
  });

  router.delete('/succession/candidates/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!repo.removeSuccessionCandidate(id)) {
      throw new HttpError(
        404,
        'CANDIDATE_NOT_FOUND',
        'Sucessor não encontrado.',
      );
    }
    res.status(204).send();
  });

  // Matriz de Risco de Retenção
  router.get('/retention-risks', (req, res) => {
    const department = parseOptionalString(req.query.department);
    const rawAlert = parseOptionalString(req.query.alertLevel);
    const validAlerts = new Set(['critical', 'elevated', 'moderate', 'low']);
    if (rawAlert && !validAlerts.has(rawAlert)) {
      throw new HttpError(400, 'INVALID_FILTER', 'Nível de alerta inválido.');
    }
    res.json(
      retentionRepo.list({
        department,
        alertLevel: rawAlert as RetentionAlertLevel | undefined,
      }),
    );
  });

  router.put('/employees/:id/retention-risk', (req, res) => {
    const employeeId = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(upsertRetentionRiskSchema, req.body);
    const saved = retentionRepo.upsert(employeeId, input);
    if (!saved) {
      throw new HttpError(
        404,
        'EMPLOYEE_NOT_FOUND',
        'Colaborador não encontrado.',
      );
    }
    res.json(saved);
  });

  router.delete('/employees/:id/retention-risk', (req, res) => {
    const employeeId = parsePositiveIntParam(req.params.id, 'id');
    if (!retentionRepo.remove(employeeId)) {
      throw new HttpError(
        404,
        'RETENTION_RISK_NOT_FOUND',
        'Avaliação de risco de retenção não encontrada.',
      );
    }
    res.status(204).send();
  });

  return router;
}

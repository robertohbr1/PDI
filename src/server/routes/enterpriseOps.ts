import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  bulkAssignTemplateSchema,
  complianceCategorySchema,
  createComplianceRequirementSchema,
  createMentorshipRequestSchema,
  createMentorshipSessionSchema,
  decideMentorshipRequestSchema,
  importEmployeesCsvSchema,
  updateComplianceRequirementSchema,
  upsertEmployeeCertificationSchema,
} from '../../shared/enterpriseOpsSchemas.js';
import type {
  AuditEntityType,
  CertificationValidityStatus,
  MentorshipRequestStatus,
} from '../../shared/enterpriseOpsTypes.js';
import {
  HttpError,
  parsePositiveIntParam,
} from '../middleware/errorHandler.js';
import {
  parseBody,
  parseOptionalPositiveInt,
  parseOptionalString,
} from '../middleware/validate.js';
import { AuditRepository } from '../repositories/auditRepository.js';
import { BulkOperationsRepository } from '../repositories/bulkOperationsRepository.js';
import { ComplianceRepository } from '../repositories/complianceRepository.js';
import { MentorshipRepository } from '../repositories/mentorshipRepository.js';

export function createEnterpriseOpsRouter(db: DatabaseSync): Router {
  const router = Router();
  const mentorship = new MentorshipRepository(db);
  const compliance = new ComplianceRepository(db);
  const bulk = new BulkOperationsRepository(db);
  const audit = new AuditRepository(db);

  // Mentoria estruturada (capacidade, solicitação/aceite e sessões)
  router.get('/mentorship/requests', (req, res) => {
    const mentorEmployeeId = parseOptionalPositiveInt(req.query.mentorEmployeeId);
    const menteeEmployeeId = parseOptionalPositiveInt(req.query.menteeEmployeeId);
    const rawStatus = parseOptionalString(req.query.status);
    const validStatuses = new Set(['pending', 'accepted', 'declined', 'completed']);
    if (rawStatus && !validStatuses.has(rawStatus)) {
      throw new HttpError(400, 'INVALID_FILTER', 'Status de mentoria inválido.');
    }
    res.json(
      mentorship.listRequests({
        mentorEmployeeId,
        menteeEmployeeId,
        status: rawStatus as MentorshipRequestStatus | undefined,
      }),
    );
  });

  router.post('/mentorship/requests', (req, res) => {
    const input = parseBody(createMentorshipRequestSchema, req.body);
    res.status(201).json(mentorship.createRequest(input));
  });

  router.post('/mentorship/requests/:id/decide', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(decideMentorshipRequestSchema, req.body);
    res.json(mentorship.decideRequest(id, input));
  });

  router.get('/mentorship/requests/:id/sessions', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    res.json(mentorship.listSessions(id));
  });

  router.post('/mentorship/requests/:id/sessions', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(createMentorshipSessionSchema, req.body);
    res.status(201).json(mentorship.addSession(id, input));
  });

  router.delete('/mentorship/sessions/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!mentorship.removeSession(id)) {
      throw new HttpError(
        404,
        'MENTORSHIP_SESSION_NOT_FOUND',
        'Sessão de mentoria não encontrada.',
      );
    }
    res.status(204).send();
  });

  // Compliance & Certificações obrigatórias
  router.get('/compliance/overview', (_req, res) => {
    res.json(compliance.getOverview());
  });

  router.get('/compliance/requirements', (req, res) => {
    const activeOnly = req.query.activeOnly === 'true';
    res.json(compliance.listRequirements(activeOnly));
  });

  router.post('/compliance/requirements', (req, res) => {
    const input = parseBody(createComplianceRequirementSchema, req.body);
    const parsedCat = complianceCategorySchema.safeParse(input.category);
    if (!parsedCat.success) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Categoria inválida.');
    }
    res.status(201).json(compliance.createRequirement(input));
  });

  router.put('/compliance/requirements/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateComplianceRequirementSchema, req.body);
    const updated = compliance.updateRequirement(id, input);
    if (!updated) {
      throw new HttpError(
        404,
        'COMPLIANCE_REQUIREMENT_NOT_FOUND',
        'Requisito obrigatório não encontrado.',
      );
    }
    res.json(updated);
  });

  router.delete('/compliance/requirements/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!compliance.removeRequirement(id)) {
      throw new HttpError(
        404,
        'COMPLIANCE_REQUIREMENT_NOT_FOUND',
        'Requisito obrigatório não encontrado.',
      );
    }
    res.status(204).send();
  });

  router.get('/compliance/certifications', (req, res) => {
    const employeeId = parseOptionalPositiveInt(req.query.employeeId);
    const requirementId = parseOptionalPositiveInt(req.query.requirementId);
    const department = parseOptionalString(req.query.department);
    const rawStatus = parseOptionalString(req.query.status);
    const validStatuses = new Set(['valid', 'expiring_soon', 'expired']);
    if (rawStatus && !validStatuses.has(rawStatus)) {
      throw new HttpError(400, 'INVALID_FILTER', 'Status de validade inválido.');
    }
    res.json(
      compliance.listCertifications({
        employeeId,
        requirementId,
        department,
        status: rawStatus as CertificationValidityStatus | undefined,
      }),
    );
  });

  router.put('/compliance/certifications', (req, res) => {
    const input = parseBody(upsertEmployeeCertificationSchema, req.body);
    res.json(compliance.upsertCertification(input));
  });

  router.delete('/compliance/certifications/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!compliance.removeCertification(id)) {
      throw new HttpError(
        404,
        'CERTIFICATION_NOT_FOUND',
        'Certificação não encontrada.',
      );
    }
    res.status(204).send();
  });

  // Operações em lote (HRIS CSV & Atribuição em massa de templates)
  router.post('/operations/employees/import-csv', (req, res) => {
    const input = parseBody(importEmployeesCsvSchema, req.body);
    res.status(201).json(bulk.importEmployeesCsv(input));
  });

  router.post('/operations/templates/:id/bulk-assign', (req, res) => {
    const templateId = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(bulkAssignTemplateSchema, req.body);
    res.status(201).json(bulk.bulkAssignTemplate(templateId, input));
  });

  // Trilha de Auditoria Global
  router.get('/audit-logs', (req, res) => {
    const rawEntity = parseOptionalString(req.query.entityType);
    const validEntities = new Set([
      'employee',
      'pdi',
      'template',
      'calibration',
      'retention_risk',
      'training_request',
      'mentorship',
      'compliance',
      'bulk_operation',
      'feedback',
    ]);
    if (rawEntity && !validEntities.has(rawEntity)) {
      throw new HttpError(400, 'INVALID_FILTER', 'Tipo de entidade inválido.');
    }
    const search = parseOptionalString(req.query.search);
    const limit = parseOptionalPositiveInt(req.query.limit);
    res.json(
      audit.list({
        entityType: rawEntity as AuditEntityType | undefined,
        search,
        limit,
      }),
    );
  });

  return router;
}

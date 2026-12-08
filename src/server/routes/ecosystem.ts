import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  addApplicationToPdiSchema,
  aiRefineSmartSchema,
  aiRewriteFeedbackSchema,
  aiSuggestAgendaSchema,
  aiSummarizeFeedbacksSchema,
  applyOpportunitySchema,
  createKudosPostSchema,
  createOpportunitySchema,
  decideApplicationSchema,
  integrationProviderSchema,
  lmsSyncSchema,
  opportunityKindSchema,
  opportunityStatusSchema,
  testIntegrationSchema,
  toggleKudosReactionSchema,
  updateIntegrationConfigSchema,
  updateOpportunitySchema,
} from '../../shared/ecosystemSchemas.js';
import type { OpportunityKind, OpportunityStatus } from '../../shared/ecosystemTypes.js';
import { generateIcsCalendarEvent } from '../../shared/icsGenerator.js';
import { HttpError, parsePositiveIntParam } from '../middleware/errorHandler.js';
import {
  parseBody,
  parseOptionalPositiveInt,
  parseOptionalString,
} from '../middleware/validate.js';
import { IntegrationRepository } from '../repositories/integrationRepository.js';
import { KudosRepository } from '../repositories/kudosRepository.js';
import { MarketplaceRepository } from '../repositories/marketplaceRepository.js';
import { AiAssistantService } from '../services/aiAssistantService.js';
import { IntegrationService } from '../services/integrationService.js';

export function createEcosystemRouter(db: DatabaseSync): Router {
  const router = Router();
  const marketplace = new MarketplaceRepository(db);
  const kudos = new KudosRepository(db);
  const integrationsRepo = new IntegrationRepository(db);
  const integrationsService = new IntegrationService(db);
  const ai = new AiAssistantService(db);

  // --- Marketplace Interno de Oportunidades (70%) ---
  router.get('/opportunities', (req, res) => {
    const rawKind = parseOptionalString(req.query.kind);
    let kind: OpportunityKind | undefined;
    if (rawKind) {
      const parsed = opportunityKindSchema.safeParse(rawKind);
      if (!parsed.success) {
        throw new HttpError(400, 'INVALID_FILTER', 'Tipo de oportunidade inválido.');
      }
      kind = parsed.data;
    }

    const rawStatus = parseOptionalString(req.query.status);
    let status: OpportunityStatus | undefined;
    if (rawStatus) {
      const parsed = opportunityStatusSchema.safeParse(rawStatus);
      if (!parsed.success) {
        throw new HttpError(400, 'INVALID_FILTER', 'Status de oportunidade inválido.');
      }
      status = parsed.data;
    }

    const department = parseOptionalString(req.query.department);
    const employeeId = parseOptionalPositiveInt(req.query.employeeId);
    res.json(marketplace.listOpportunities({ kind, status, department, employeeId }));
  });

  router.post('/opportunities', (req, res) => {
    const input = parseBody(createOpportunitySchema, req.body);
    res.status(201).json(marketplace.createOpportunity(input));
  });

  router.put('/opportunities/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateOpportunitySchema, req.body);
    const updated = marketplace.updateOpportunity(id, input);
    if (!updated) {
      throw new HttpError(404, 'OPPORTUNITY_NOT_FOUND', 'Oportunidade interna não encontrada.');
    }
    res.json(updated);
  });

  router.delete('/opportunities/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!marketplace.removeOpportunity(id)) {
      throw new HttpError(404, 'OPPORTUNITY_NOT_FOUND', 'Oportunidade interna não encontrada.');
    }
    res.status(204).send();
  });

  router.post('/opportunities/:id/apply', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(applyOpportunitySchema, req.body);
    res.status(201).json(marketplace.apply(id, input));
  });

  router.get('/opportunity-applications', (req, res) => {
    const employeeId = parseOptionalPositiveInt(req.query.employeeId);
    const opportunityId = parseOptionalPositiveInt(req.query.opportunityId);
    res.json(marketplace.listApplications({ employeeId, opportunityId }));
  });

  router.post('/opportunity-applications/:id/decide', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(decideApplicationSchema, req.body);
    res.json(marketplace.decideApplication(id, input));
  });

  router.post('/opportunity-applications/:id/add-to-pdi', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(addApplicationToPdiSchema, req.body);
    res.status(201).json(marketplace.addApplicationToPdi(id, input));
  });

  // --- Mural de Reconhecimento (Kudos) ---
  router.get('/kudos', (req, res) => {
    const culturalValue = parseOptionalString(req.query.culturalValue);
    const department = parseOptionalString(req.query.department);
    const toEmployeeId = parseOptionalPositiveInt(req.query.toEmployeeId);
    res.json(kudos.listPosts({ culturalValue, department, toEmployeeId }));
  });

  router.post('/kudos', (req, res) => {
    const input = parseBody(createKudosPostSchema, req.body);
    const created = kudos.createPost(input);
    const slackConfig = integrationsRepo.getConfig('slack');
    if (slackConfig.enabled) {
      void integrationsService.dispatchWebhookOrSimulate('slack', 'kudos_published', {
        title: `Novo Kudos (${created.culturalValue})`,
        message: `${created.fromName} reconheceu ${created.toEmployeeName}: "${created.message}"`,
      });
    }
    res.status(201).json(created);
  });

  router.post('/kudos/:id/react', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(toggleKudosReactionSchema, req.body);
    res.json(kudos.toggleReaction(id, input));
  });

  router.delete('/kudos/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!kudos.removePost(id)) {
      throw new HttpError(404, 'KUDOS_NOT_FOUND', 'Reconhecimento não encontrado.');
    }
    res.status(204).send();
  });

  // --- Assistente IA Governado ---
  router.get('/ai/interactions', (req, res) => {
    const limit = parseOptionalPositiveInt(req.query.limit) ?? 50;
    res.json(integrationsRepo.listAiInteractions(limit));
  });

  router.post('/ai/refine-smart', async (req, res) => {
    const input = parseBody(aiRefineSmartSchema, req.body);
    res.json(await ai.refineSmart(input));
  });

  router.post('/ai/summarize-feedbacks', async (req, res) => {
    const input = parseBody(aiSummarizeFeedbacksSchema, req.body);
    res.json(await ai.summarizeFeedbacks(input));
  });

  router.post('/ai/suggest-one-on-one-agenda', async (req, res) => {
    const input = parseBody(aiSuggestAgendaSchema, req.body);
    res.json(await ai.suggestAgenda(input));
  });

  router.post('/ai/rewrite-feedback', async (req, res) => {
    const input = parseBody(aiRewriteFeedbackSchema, req.body);
    res.json(await ai.rewriteFeedback(input));
  });

  // --- Integrações & LMS Sync (rotas estáticas antes de :provider) ---
  router.get('/integrations', (_req, res) => {
    res.json(integrationsRepo.listConfigs());
  });

  router.get('/integrations/events', (req, res) => {
    const limit = parseOptionalPositiveInt(req.query.limit) ?? 50;
    res.json(integrationsRepo.listEvents(limit));
  });

  router.post('/integrations/lms-sync', (req, res) => {
    const input = parseBody(lmsSyncSchema, req.body);
    res.json(integrationsService.syncLmsCompletions(input));
  });

  router.put('/integrations/:provider', (req, res) => {
    const parsed = integrationProviderSchema.safeParse(req.params.provider);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_PROVIDER', 'Provedor de integração inválido.');
    }
    const input = parseBody(updateIntegrationConfigSchema, req.body);
    res.json(integrationsRepo.updateConfig(parsed.data, input));
  });

  router.post('/integrations/:provider/test', async (req, res) => {
    const parsed = integrationProviderSchema.safeParse(req.params.provider);
    if (!parsed.success) {
      throw new HttpError(400, 'INVALID_PROVIDER', 'Provedor de integração inválido.');
    }
    const input = parseBody(testIntegrationSchema, req.body ?? {});
    res.json(
      await integrationsService.dispatchWebhookOrSimulate(parsed.data, 'manual_test', input),
    );
  });

  // --- Exportação .ics para sessão de mentoria (20%) ---
  router.get('/mentorship/sessions/:id/ics', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const row = db
      .prepare(`
        SELECT
          s.id, s.session_date, s.duration_minutes, s.topics, s.action_items,
          mentor.name AS mentor_name,
          mentee.name AS mentee_name
        FROM mentorship_sessions s
        INNER JOIN mentorship_requests r ON r.id = s.request_id
        INNER JOIN employees mentor ON mentor.id = r.mentor_employee_id
        INNER JOIN employees mentee ON mentee.id = r.mentee_employee_id
        WHERE s.id = ?
      `)
      .get(id) as
      | {
          id: number;
          session_date: string;
          duration_minutes: number;
          topics: string;
          action_items: string;
          mentor_name: string;
          mentee_name: string;
        }
      | undefined;

    if (!row) {
      throw new HttpError(
        404,
        'MENTORSHIP_SESSION_NOT_FOUND',
        'Sessão de mentoria não encontrada.',
      );
    }

    const ics = generateIcsCalendarEvent({
      uid: `mentorship-session-${row.id}`,
      title: `Mentoria (20%) — ${row.mentor_name} & ${row.mentee_name}`,
      description: `Tópicos: ${row.topics}\nPróximos passos: ${row.action_items}`,
      startIso: `${row.session_date}T14:00:00`,
      durationMinutes: row.duration_minutes,
      organizerName: row.mentor_name,
      attendeeName: row.mentee_name,
    });
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="mentoria-${row.id}.ics"`,
    );
    res.send(ics);
  });

  return router;
}

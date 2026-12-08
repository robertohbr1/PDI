import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { generateIcsCalendarEvent } from '../../shared/icsGenerator.js';
import {
  backlogStatusSchema,
  convertAgendaItemToActionSchema,
  createAgendaItemSchema,
  createBacklogItemSchema,
  createOneOnOneSchema,
  createPulseCheckinSchema,
  createReflectionEntrySchema,
  updateAgendaItemSchema,
  updateBacklogItemSchema,
  updateOneOnOneSchema,
  updateReflectionEntrySchema,
} from '../../shared/journeySchemas.js';
import type { BacklogItemStatus, ReflectionEntryType } from '../../shared/journeyTypes.js';
import { HttpError, parsePositiveIntParam } from '../middleware/errorHandler.js';
import {
  parseBody,
  parseOptionalPositiveInt,
  parseOptionalString,
} from '../middleware/validate.js';
import { EmployeeJourneyRepository } from '../repositories/employeeJourneyRepository.js';
import { JourneyService } from '../services/journeyService.js';

export function createEmployeeJourneyRouter(db: DatabaseSync): Router {
  const router = Router();
  const repo = new EmployeeJourneyRepository(db);
  const service = new JourneyService(db);

  // Home "Minha Jornada"
  router.get('/employees/:id/journey', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    res.json(service.getEmployeeJourneyOverview(id));
  });

  // Backlog de Desenvolvimento
  router.get('/backlog', (req, res) => {
    const employeeId = parseOptionalPositiveInt(req.query.employeeId);
    const rawStatus = parseOptionalString(req.query.status);
    let status: BacklogItemStatus | undefined;
    if (rawStatus) {
      const parsed = backlogStatusSchema.safeParse(rawStatus);
      if (!parsed.success) {
        throw new HttpError(400, 'INVALID_FILTER', 'Status de backlog inválido.');
      }
      status = parsed.data;
    }
    res.json(repo.listBacklog({ employeeId, status }));
  });

  router.post('/backlog', (req, res) => {
    const input = parseBody(createBacklogItemSchema, req.body);
    res.status(201).json(repo.createBacklogItem(input));
  });

  router.put('/backlog/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateBacklogItemSchema, req.body);
    const updated = repo.updateBacklogItem(id, input);
    if (!updated) {
      throw new HttpError(404, 'BACKLOG_ITEM_NOT_FOUND', 'Item de backlog não encontrado.');
    }
    res.json(updated);
  });

  router.delete('/backlog/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!repo.removeBacklogItem(id)) {
      throw new HttpError(404, 'BACKLOG_ITEM_NOT_FOUND', 'Item de backlog não encontrado.');
    }
    res.status(204).send();
  });

  // Diário de Aprendizagem & Brag Document
  router.get('/reflections', (req, res) => {
    const employeeId = parseOptionalPositiveInt(req.query.employeeId);
    const cycleId = parseOptionalPositiveInt(req.query.cycleId);
    const rawType = parseOptionalString(req.query.entryType);
    let entryType: ReflectionEntryType | undefined;
    if (rawType === 'learning_reflection' || rawType === 'brag_achievement') {
      entryType = rawType;
    }
    res.json(repo.listReflections({ employeeId, entryType, cycleId }));
  });

  router.post('/reflections', (req, res) => {
    const input = parseBody(createReflectionEntrySchema, req.body);
    res.status(201).json(repo.createReflection(input));
  });

  router.put('/reflections/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateReflectionEntrySchema, req.body);
    const updated = repo.updateReflection(id, input);
    if (!updated) {
      throw new HttpError(404, 'REFLECTION_NOT_FOUND', 'Registro de reflexão não encontrado.');
    }
    res.json(updated);
  });

  router.delete('/reflections/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!repo.removeReflection(id)) {
      throw new HttpError(404, 'REFLECTION_NOT_FOUND', 'Registro de reflexão não encontrado.');
    }
    res.status(204).send();
  });

  // Pulso Semanal Assíncrono
  router.get('/pulses', (req, res) => {
    const employeeId = parseOptionalPositiveInt(req.query.employeeId);
    res.json(repo.listPulses(employeeId));
  });

  router.post('/pulses', (req, res) => {
    const input = parseBody(createPulseCheckinSchema, req.body);
    res.status(201).json(service.createPulseWithAlerts(input));
  });

  // Pautas e itens de 1:1 (rotas específicas antes de /one-on-ones/:id)
  router.put('/one-on-ones/agenda-items/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateAgendaItemSchema, req.body);
    const updated = repo.updateAgendaItem(id, input);
    if (!updated) {
      throw new HttpError(404, 'AGENDA_ITEM_NOT_FOUND', 'Tópico de pauta não encontrado.');
    }
    res.json(updated);
  });

  router.delete('/one-on-ones/agenda-items/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!repo.removeAgendaItem(id)) {
      throw new HttpError(404, 'AGENDA_ITEM_NOT_FOUND', 'Tópico de pauta não encontrado.');
    }
    res.status(204).send();
  });

  router.post('/one-on-ones/agenda-items/:id/convert-to-action', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(convertAgendaItemToActionSchema, req.body);
    res.status(201).json(repo.convertAgendaItemToAction(id, input));
  });

  router.get('/one-on-ones', (req, res) => {
    const employeeId = parseOptionalPositiveInt(req.query.employeeId);
    const managerName = parseOptionalString(req.query.managerName);
    res.json(repo.listOneOnOnes({ employeeId, managerName }));
  });

  router.post('/one-on-ones', (req, res) => {
    const input = parseBody(createOneOnOneSchema, req.body);
    res.status(201).json(repo.createOneOnOne(input));
  });

  router.put('/one-on-ones/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(updateOneOnOneSchema, req.body);
    const updated = repo.updateOneOnOne(id, input);
    if (!updated) {
      throw new HttpError(404, 'ONE_ON_ONE_NOT_FOUND', 'Reunião 1:1 não encontrada.');
    }
    res.json(updated);
  });

  router.delete('/one-on-ones/:id', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    if (!repo.removeOneOnOne(id)) {
      throw new HttpError(404, 'ONE_ON_ONE_NOT_FOUND', 'Reunião 1:1 não encontrada.');
    }
    res.status(204).send();
  });

  router.post('/one-on-ones/:id/agenda-items', (req, res) => {
    const meetingId = parsePositiveIntParam(req.params.id, 'id');
    const input = parseBody(createAgendaItemSchema, req.body);
    res.status(201).json(repo.addAgendaItem(meetingId, input));
  });

  router.get('/one-on-ones/:id/ics', (req, res) => {
    const id = parsePositiveIntParam(req.params.id, 'id');
    const meeting = repo.getOneOnOneById(id);
    if (!meeting) {
      throw new HttpError(404, 'ONE_ON_ONE_NOT_FOUND', 'Reunião 1:1 não encontrada.');
    }
    const agendaSummary =
      meeting.agendaItems.length > 0
        ? meeting.agendaItems.map((i, idx) => `${idx + 1}. ${i.title}`).join('\n')
        : 'Pauta aberta de desenvolvimento.';
    const ics = generateIcsCalendarEvent({
      uid: `one-on-one-${meeting.id}`,
      title: `1:1 Desenvolvimento — ${meeting.employeeName} & ${meeting.managerName}`,
      description: `${meeting.summaryNotes}\n\nPauta:\n${agendaSummary}`,
      startIso: meeting.scheduledAt,
      durationMinutes: meeting.durationMinutes,
      organizerName: meeting.managerName,
      attendeeName: meeting.employeeName,
    });
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="1on1-${meeting.id}.ics"`);
    res.send(ics);
  });

  return router;
}

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/server/app.js';
import { openDatabase } from '../src/server/db/connection.js';
import { initializeDatabase } from '../src/server/db/schema.js';
import { seedIfEmpty } from '../src/server/db/seed.js';
import { seedCatalogIfEmpty } from '../src/server/db/seedCatalog.js';
import { seedV7IfEmpty } from '../src/server/db/seedV7.js';

describe('API v7 — Jornada Autoral do Avaliado, Co-criação, 1:1, Pulso e Ecossistema', () => {
  let db: DatabaseSync;
  let uploadsDir: string;

  beforeEach(() => {
    db = openDatabase(':memory:');
    initializeDatabase(db);
    uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdi-v7-uploads-'));
  });

  afterEach(() => {
    db.close();
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  });

  it('executa fluxo completo: backlog -> Wizard SMART -> co-criação -> versões/diff -> pedido de revisão', async () => {
    seedIfEmpty(db, '2026-12-08');
    seedCatalogIfEmpty(db, '2026-12-08');
    seedV7IfEmpty(db, '2026-12-08');
    const app = createApp(db, { uploadsDir });

    const empsRes = await request(app).get('/api/employees');
    const cyclesRes = await request(app).get('/api/cycles');
    const compsRes = await request(app).get('/api/competencies');

    const mariana = empsRes.body.find((e: { name: string }) => e.name.includes('Mariana'));
    const activeCycle = cyclesRes.body.find((c: { status: string }) => c.status === 'active');
    const comp = compsRes.body[0];

    // 1. Cria item de backlog
    const backlogRes = await request(app).post('/api/backlog').send({
      employeeId: mariana.id,
      sourceType: 'self_reflection',
      competencyId: comp.id,
      title: 'Conduzir revisão de arquitetura distribuída',
      priority: 'high',
    });
    expect(backlogRes.status).toBe(201);

    // 2. Cria PDI via Wizard já enviando para validação
    const wizardRes = await request(app).post('/api/pdis/wizard').send({
      employeeId: mariana.id,
      cycleId: activeCycle.id,
      title: 'PDI Autoral Q1',
      careerGoal: 'Liderar decisões técnicas no squad de pagamentos',
      careerAspirations: 'Tech Lead em 12 meses',
      motivators: 'Autonomia técnica e mentoria',
      energyDrainers: 'Reuniões sem pauta',
      strengths: 'Arquitetura backend',
      improvementAreas: 'Comunicação executiva',
      actorName: mariana.name,
      actorRole: 'employee',
      backlogItemIds: [backlogRes.body.id],
      supportCommitments: [
        { category: 'time', description: 'Reservar 4h/semana para estudos aplicados' },
      ],
      objectives: [
        {
          title: 'Liderar 2 RFCs de arquitetura distribuída',
          competency: comp.name,
          competencyId: comp.id,
          category: 'technical',
          successIndicator: '2 RFCs aprovados até 2026-12-30',
          priority: 'high',
          actions: [
            {
              title: 'Conduzir RFC do novo barramento de eventos',
              model702010: '70_experience',
              dueDate: '2026-12-30',
            },
            {
              title: 'Curso de Arquitetura Orientada a Eventos',
              model702010: '10_formal',
              dueDate: '2026-12-25',
            },
          ],
        },
      ],
      submitAfterCreate: true,
    });
    expect(wizardRes.status).toBe(201);
    const pdiId = wizardRes.body.pdi.id;
    expect(wizardRes.body.pdi.status).toBe('submitted');
    expect(wizardRes.body.pdi.createdByRole).toBe('employee');

    // Backlog deve estar marcado como convertido
    const convertedBacklog = await request(app).get(`/api/backlog?employeeId=${mariana.id}`);
    const item = convertedBacklog.body.find((b: { id: number }) => b.id === backlogRes.body.id);
    expect(item.status).toBe('converted_to_pdi');

    // 3. Co-criação: comentário/sugestão do gestor -> aceite pelo avaliado
    const commentRes = await request(app).post(`/api/pdis/${pdiId}/comments`).send({
      objectiveId: wizardRes.body.pdi.objectives[0].id,
      authorName: mariana.managerName,
      authorRole: 'manager',
      commentType: 'suggestion',
      content: 'Incluir meta de latência p99 no indicador',
      suggestedText: '2 RFCs aprovados e p99 <= 120ms',
    });
    expect(commentRes.status).toBe(201);

    const decideCommentRes = await request(app)
      .post(`/api/pdi-comments/${commentRes.body.id}/decide`)
      .send({ decision: 'accepted', actorName: mariana.name });
    expect(decideCommentRes.status).toBe(200);
    expect(decideCommentRes.body.status).toBe('accepted');

    // 4. Gestor aprova PDI -> gera v3 (wizard v1 -> submit v2 -> approve v3) e diff
    const approveRes = await request(app)
      .post(`/api/pdis/${pdiId}/workflow/approve`)
      .send({ actorName: mariana.managerName, actorRole: 'manager', comment: 'Pactuado!' });
    expect(approveRes.status).toBe(200);

    const versionsRes = await request(app).get(`/api/pdis/${pdiId}/versions`);
    expect(versionsRes.status).toBe(200);
    expect(versionsRes.body.length).toBeGreaterThanOrEqual(3);

    const diffRes = await request(app).get(
      `/api/pdis/${pdiId}/versions/diff?fromVersion=1&toVersion=3`,
    );
    expect(diffRes.status).toBe(200);
    expect(diffRes.body.totalChanges).toBeGreaterThanOrEqual(1);

    // 5. Pedido de revisão pelo avaliado + aprovação do gestor reabrindo para ajustes
    const chgRes = await request(app).post(`/api/pdis/${pdiId}/change-requests`).send({
      requestedByEmployeeId: mariana.id,
      requestedByName: mariana.name,
      reason: 'Mudança de escopo do squad no Q1',
      proposedChanges: 'Trocar ação 10% para foco em Kubernetes',
    });
    expect(chgRes.status).toBe(201);

    const decChg = await request(app)
      .post(`/api/change-requests/${chgRes.body.id}/decide`)
      .send({
        decision: 'approved',
        decisionByName: mariana.managerName,
        decisionNotes: 'De acordo com o ajuste',
      });
    expect(decChg.status).toBe(200);
    expect(decChg.body.status).toBe('approved');

    const pdiAfterReopen = await request(app).get(`/api/pdis/${pdiId}`);
    expect(pdiAfterReopen.body.status).toBe('returned');
  });

  it('cobre jornada (pulso com alerta, diário/brag, 1:1 + .ics + conversão) e ecossistema (marketplace, kudos, IA com PII, LMS sync e analytics)', async () => {
    seedIfEmpty(db, '2026-12-08');
    seedCatalogIfEmpty(db, '2026-12-08');
    seedV7IfEmpty(db, '2026-12-08');
    const app = createApp(db, { uploadsDir });

    const empsRes = await request(app).get('/api/employees');
    const lucas = empsRes.body.find((e: { name: string }) => e.name.includes('Lucas'));
    const mariana = empsRes.body.find((e: { name: string }) => e.name.includes('Mariana'));

    // Pulso com 2 notas baixas dispara alerta ao gestor
    await request(app).post('/api/pulses').send({
      employeeId: lucas.id,
      weekStart: '2026-12-01',
      moodScore: 2,
      confidenceScore: 2,
      progressNote: 'Pouco tempo protegido',
      blockers: 'Urgências de suporte',
    });
    const pulse2 = await request(app).post('/api/pulses').send({
      employeeId: lucas.id,
      weekStart: '2026-12-08',
      moodScore: 2,
      confidenceScore: 2,
      progressNote: 'Ainda bloqueado pelas urgências',
      blockers: 'Falta de triagem',
    });
    expect(pulse2.status).toBe(201);
    expect(pulse2.body.alertTriggered).toBe(true);

    // Diário / Brag
    const refRes = await request(app).post('/api/reflections').send({
      employeeId: lucas.id,
      entryType: 'brag_achievement',
      title: 'Painel executivo lançado',
      whatLearned: 'Alinhei métricas de retenção com Produto e Dados.',
      impactSummary: '+20% de adoção',
      tags: ['Produto'],
    });
    expect(refRes.status).toBe(201);

    // 1:1 com item recorrente, .ics e conversão em ação
    const lucasPdis = await request(app).get(`/api/pdis?employeeId=${lucas.id}`);
    const targetPdi = await request(app).get(`/api/pdis/${lucasPdis.body[0].id}`);

    const m1 = await request(app).post('/api/one-on-ones').send({
      employeeId: lucas.id,
      managerName: lucas.managerName,
      pdiId: targetPdi.body.id,
      scheduledAt: '2026-12-12T10:00',
      durationMinutes: 45,
      initialAgendaItems: [
        {
          title: 'Revisar experimentos A/B do trimestre',
          proposedByRole: 'employee',
          proposedByName: lucas.name,
          recurring: true,
        },
      ],
    });
    expect(m1.status).toBe(201);

    const icsRes = await request(app).get(`/api/one-on-ones/${m1.body.id}/ics`);
    expect(icsRes.status).toBe(200);
    expect(icsRes.text).toContain('BEGIN:VCALENDAR');

    const convertAgenda = await request(app)
      .post(`/api/one-on-ones/agenda-items/${m1.body.agendaItems[0].id}/convert-to-action`)
      .send({
        objectiveId: targetPdi.body.objectives[0].id,
        dueDate: '2026-12-30',
        model702010: '70_experience',
      });
    expect(convertAgenda.status).toBe(201);

    // Home Minha Jornada
    const journeyRes = await request(app).get(`/api/employees/${lucas.id}/journey`);
    expect(journeyRes.status).toBe(200);
    expect(journeyRes.body.nudges.length).toBeGreaterThan(0);

    // Marketplace 70%: matching + candidatura + aceite + incluir no PDI
    const oppsRes = await request(app).get(`/api/opportunities?employeeId=${lucas.id}`);
    expect(oppsRes.status).toBe(200);
    expect(oppsRes.body[0].matchScore).toBeTypeOf('number');

    const applyRes = await request(app)
      .post(`/api/opportunities/${oppsRes.body[0].id}/apply`)
      .send({ employeeId: lucas.id, motivation: 'Desenvolver visão transversal' });
    expect(applyRes.status).toBe(201);

    await request(app)
      .post(`/api/opportunity-applications/${applyRes.body.id}/decide`)
      .send({ decision: 'accepted' });

    const addOppPdi = await request(app)
      .post(`/api/opportunity-applications/${applyRes.body.id}/add-to-pdi`)
      .send({ objectiveId: targetPdi.body.objectives[0].id, dueDate: '2026-12-31' });
    expect(addOppPdi.status).toBe(201);

    // Mural de Kudos + reação
    const kudosRes = await request(app).post('/api/kudos').send({
      fromName: lucas.name,
      fromRole: 'employee',
      toEmployeeId: mariana.id,
      culturalValue: 'Ownership',
      message: 'Excelente apoio na integração de eventos!',
    });
    expect(kudosRes.status).toBe(201);

    const reactRes = await request(app)
      .post(`/api/kudos/${kudosRes.body.id}/react`)
      .send({ reaction: 'rocket', actorName: lucas.name });
    expect(reactRes.status).toBe(200);
    expect(reactRes.body.reactions.rocket).toBe(1);

    // IA com PII Masking + Auditoria
    const aiRes = await request(app).post('/api/ai/rewrite-feedback').send({
      actorName: lucas.name,
      actorRole: 'employee',
      optIn: true,
      situation: 'Na call com mariana.costa@empresa.com.br ontem',
      behavior: 'Ele sempre interrompia durante o alinhamento',
      impact: 'Atrasou a decisão do roadmap',
      feedforward: '',
    });
    expect(aiRes.status).toBe(200);
    expect(aiRes.body.piiRedactionsCount).toBe(1);

    const aiLogs = await request(app).get('/api/ai/interactions');
    expect(aiLogs.status).toBe(200);
    expect(aiLogs.body.length).toBeGreaterThanOrEqual(1);

    // Integrações + LMS Sync concluindo ação 10_formal
    const testInt = await request(app).post('/api/integrations/teams/test').send({});
    expect(testInt.status).toBe(200);

    const lmsRes = await request(app).post('/api/integrations/lms-sync').send({
      completions: [
        {
          employeeEmail: mariana.email,
          trainingTitle: 'Arquitetura',
          completedAt: '2026-12-08',
          certificateUrl: 'https://lms.local/cert/1',
        },
      ],
    });
    expect(lmsRes.status).toBe(200);
    expect(lmsRes.body.processed).toBe(1);

    // People Analytics do PDI Autoral
    const analyticsRes = await request(app).get('/api/reports/employee-driven-analytics');
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.totalPdis).toBeGreaterThan(0);
    expect(analyticsRes.body.headers).toBeUndefined();
  });
});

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

describe('API v4 — Evolução Longitudinal, Feedback SBI, OKRs, Ciência/Carry-over e Alçadas/Kirkpatrick', () => {
  let db: DatabaseSync;
  let uploadsDir: string;

  beforeEach(() => {
    db = openDatabase(':memory:');
    initializeDatabase(db);
    uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdi-v4-uploads-'));
  });

  afterEach(() => {
    db.close();
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  });

  it('retorna evolução longitudinal por ciclo, registra feedback SBI e converte em objetivo de PDI alinhado a OKR', async () => {
    seedIfEmpty(db, '2026-12-05');
    seedCatalogIfEmpty(db, '2026-12-05');
    const app = createApp(db, { uploadsDir });

    const empsRes = await request(app).get('/api/employees');
    const mariana = empsRes.body.find((e: { name: string }) =>
      e.name.includes('Mariana'),
    );

    const evoRes = await request(app).get(
      `/api/employees/${mariana.id}/competency-evolution`,
    );
    expect(evoRes.status).toBe(200);
    expect(evoRes.body.items.length).toBeGreaterThan(0);
    expect(evoRes.body.items[0].snapshots.length).toBeGreaterThanOrEqual(2);

    // OKR estratégico
    const cyclesRes = await request(app).get('/api/cycles');
    const activeCycle = cyclesRes.body.find(
      (c: { status: string }) => c.status === 'active',
    );
    const okrRes = await request(app).post('/api/okrs').send({
      cycleId: activeCycle.id,
      department: 'Engenharia',
      title: 'Zero incidentes críticos de pagamento no Q4',
      keyResults: 'MTTR < 15 min e cobertura de tracing 100%',
      ownerName: 'Rafael Almeida',
      progress: 40,
      status: 'on_track',
    });
    expect(okrRes.status).toBe(201);

    // Feedback SBI + conversão em objetivo do PDI da Mariana
    const compsRes = await request(app).get('/api/competencies');
    const fbRes = await request(app).post('/api/feedbacks').send({
      employeeId: mariana.id,
      authorName: 'Rafael Almeida',
      authorRole: 'manager',
      kind: 'constructive',
      competencyId: compsRes.body[0].id,
      situation: 'Durante o pós-mortem do incidente de terça-feira.',
      behavior: 'Faltou validar métricas de latência antes do rollback.',
      impact: 'Aumentou o tempo de diagnóstico em 20 minutos.',
    });
    expect(fbRes.status).toBe(201);

    const pdisRes = await request(app).get(
      `/api/pdis?employeeId=${mariana.id}`,
    );
    const pdiId = pdisRes.body[0].id as number;

    const convRes = await request(app)
      .post(`/api/feedbacks/${fbRes.body.id}/convert-to-objective`)
      .send({ pdiId, priority: 'high' });
    expect(convRes.status).toBe(201);
    expect(convRes.body.feedback.convertedPdiId).toBe(pdiId);
    expect(convRes.body.objective.pdiId).toBe(pdiId);

    // Vincular objetivo ao OKR criado
    const updObjRes = await request(app)
      .put(`/api/objectives/${convRes.body.objective.id}`)
      .send({ okrId: okrRes.body.id });
    expect(updObjRes.status).toBe(200);
    expect(updObjRes.body.okrId).toBe(okrRes.body.id);
    expect(updObjRes.body.okrTitle).toBe(okrRes.body.title);
  });

  it('suporta modalidades de plano, ciência formal e carry-over de pendências entre ciclos', async () => {
    seedIfEmpty(db, '2026-12-05');
    seedCatalogIfEmpty(db, '2026-12-05');
    const app = createApp(db, { uploadsDir });

    const empsRes = await request(app).get('/api/employees');
    const cyclesRes = await request(app).get('/api/cycles');
    const lucas = empsRes.body.find((e: { name: string }) =>
      e.name.includes('Lucas'),
    );
    const activeCycle = cyclesRes.body.find(
      (c: { status: string }) => c.status === 'active',
    );
    const plannedCycle = cyclesRes.body.find(
      (c: { status: string }) => c.status === 'planned',
    );

    const pdiRes = await request(app).post('/api/pdis').send({
      employeeId: lucas.id,
      cycleId: activeCycle.id,
      title: 'Onboarding Executivo PM',
      careerGoal: 'Assumir portfólio enterprise',
      planType: 'onboarding_30_60_90',
      actorName: 'Camila Nogueira',
      actorRole: 'manager',
    });
    expect(pdiRes.status).toBe(201);
    expect(pdiRes.body.planType).toBe('onboarding_30_60_90');

    const objRes = await request(app)
      .post(`/api/pdis/${pdiRes.body.id}/objectives`)
      .send({
        title: 'Consolidar métricas de NRR',
        competency: 'Analytics de Produto',
        category: 'business',
        successIndicator: 'Painel publicado',
        priority: 'high',
      });
    expect(objRes.status).toBe(201);

    await request(app)
      .post(`/api/objectives/${objRes.body.id}/actions`)
      .send({
        title: 'Ação já concluída',
        model702010: '70_experience',
        dueDate: '2026-12-15',
        status: 'completed',
        progress: 100,
      });
    await request(app)
      .post(`/api/objectives/${objRes.body.id}/actions`)
      .send({
        title: 'Ação pendente para carry-over',
        model702010: '20_social',
        dueDate: '2026-12-20',
        status: 'in_progress',
        progress: 40,
      });

    // Ciência formal
    const ackEmp = await request(app)
      .post(`/api/pdis/${pdiRes.body.id}/acknowledge`)
      .send({ role: 'employee', actorName: lucas.name });
    expect(ackEmp.status).toBe(200);
    expect(ackEmp.body.employeeAcknowledgedAt).toBeTruthy();

    const ackMgr = await request(app)
      .post(`/api/pdis/${pdiRes.body.id}/acknowledge`)
      .send({ role: 'manager', actorName: lucas.managerName });
    expect(ackMgr.status).toBe(200);
    expect(ackMgr.body.managerAcknowledgedAt).toBeTruthy();

    // Carry-over para ciclo planejado: deve copiar apenas a ação pendente
    const carryRes = await request(app)
      .post(`/api/pdis/${pdiRes.body.id}/carry-over`)
      .send({
        targetCycleId: plannedCycle.id,
        actorName: 'Camila Nogueira',
        actorRole: 'manager',
      });
    expect(carryRes.status).toBe(201);
    expect(carryRes.body.carriedFromPdiId).toBe(pdiRes.body.id);
    expect(carryRes.body.cycle.id).toBe(plannedCycle.id);
    expect(carryRes.body.objectives[0].actions).toHaveLength(1);
    expect(carryRes.body.objectives[0].actions[0].title).toBe(
      'Ação pendente para carry-over',
    );
    expect(carryRes.body.objectives[0].actions[0].status).toBe('not_started');
  });

  it('executa alçada dupla de solicitação de treinamento e avaliação Kirkpatrick L1 + L3', async () => {
    seedIfEmpty(db, '2026-12-05');
    seedCatalogIfEmpty(db, '2026-12-05');
    const app = createApp(db, { uploadsDir });

    const empsRes = await request(app).get('/api/employees');
    const cyclesRes = await request(app).get('/api/cycles');
    const trainingsRes = await request(app).get('/api/trainings');

    const mariana = empsRes.body.find((e: { name: string }) =>
      e.name.includes('Mariana'),
    );
    const activeCycle = cyclesRes.body.find(
      (c: { status: string }) => c.status === 'active',
    );
    const training = trainingsRes.body[0];

    // Solicitação acima de R$ 1.500 -> dupla alçada
    const reqRes = await request(app).post('/api/training-requests').send({
      employeeId: mariana.id,
      cycleId: activeCycle.id,
      trainingId: training.id,
      estimatedCost: 2800,
      justification: 'Capacitação crítica para arquitetura de observabilidade.',
    });
    expect(reqRes.status).toBe(201);
    expect(reqRes.body.status).toBe('pending_manager');
    expect(reqRes.body.requiresHrApproval).toBe(true);

    // Gestor aprova -> vai para pending_hr
    const mgrDecide = await request(app)
      .post(`/api/training-requests/${reqRes.body.id}/decide`)
      .send({
        decision: 'approve',
        actorName: 'Rafael Almeida',
        actorRole: 'manager',
        notes: 'Alinhado ao PDI.',
      });
    expect(mgrDecide.status).toBe(200);
    expect(mgrDecide.body.status).toBe('pending_hr');

    // Gestor tentando aprovar segunda etapa deve falhar (409)
    const mgrSecondTry = await request(app)
      .post(`/api/training-requests/${reqRes.body.id}/decide`)
      .send({
        decision: 'approve',
        actorName: 'Rafael Almeida',
        actorRole: 'manager',
      });
    expect(mgrSecondTry.status).toBe(409);

    // RH aprova -> approved
    const hrDecide = await request(app)
      .post(`/api/training-requests/${reqRes.body.id}/decide`)
      .send({
        decision: 'approve',
        actorName: 'RH / People',
        actorRole: 'hr',
        notes: 'Verba aprovada.',
      });
    expect(hrDecide.status).toBe(200);
    expect(hrDecide.body.status).toBe('approved');

    // Avaliação Kirkpatrick L1 + L3
    const evalRes = await request(app).post('/api/training-evaluations').send({
      trainingId: training.id,
      employeeId: mariana.id,
      reactionScore: 5,
      npsScore: 10,
      wouldRecommend: true,
      reactionNotes: 'Excelente profundidade prática.',
    });
    expect(evalRes.status).toBe(201);

    const appRes = await request(app)
      .put(`/api/training-evaluations/${evalRes.body.id}/application`)
      .send({
        applicationScore: 5,
        applicationNotes: 'Implementou SLOs e alertas de latência em produção.',
        evaluatedBy: 'Rafael Almeida',
      });
    expect(appRes.status).toBe(200);
    expect(appRes.body.applicationScore).toBe(5);

    const sumRes = await request(app).get('/api/training-evaluations/summary');
    expect(sumRes.status).toBe(200);
    expect(sumRes.body.length).toBeGreaterThan(0);
  });
});

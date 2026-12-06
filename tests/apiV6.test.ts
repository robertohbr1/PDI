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

describe('API v6 — Feedback Moderno 180°, Pull Feedback, Coach e Motor Feedback -> PDI', () => {
  let db: DatabaseSync;
  let uploadsDir: string;

  beforeEach(() => {
    db = openDatabase(':memory:');
    initializeDatabase(db);
    uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdi-v6-uploads-'));
  });

  afterEach(() => {
    db.close();
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  });

  it('executa fluxo de Pull Feedback 180°, rascunho privado, publicação, ciência e resposta', async () => {
    seedIfEmpty(db, '2026-12-05');
    seedCatalogIfEmpty(db, '2026-12-05');
    const app = createApp(db, { uploadsDir });

    const empsRes = await request(app).get('/api/employees');
    const cyclesRes = await request(app).get('/api/cycles');
    const compsRes = await request(app).get('/api/competencies');

    const mariana = empsRes.body.find((e: { name: string }) =>
      e.name.includes('Mariana'),
    );
    const activeCycle = cyclesRes.body.find(
      (c: { status: string }) => c.status === 'active',
    );
    const comp = compsRes.body[0];

    // 1. Pull Feedback: Mariana solicita feedback ao gestor
    const reqRes = await request(app).post('/api/feedback-requests').send({
      requesterEmployeeId: mariana.id,
      responderName: mariana.managerName,
      responderRole: 'manager',
      cycleId: activeCycle.id,
      competencyId: comp.id,
      context: 'Liderança da arquitetura de pagamentos na sprint atual.',
      questions: 'Onde devo focar no próximo ciclo?',
      dueDate: '2020-01-10', // propositalmente vencida para testar sweep depois ou validar fluxo
    });
    expect(reqRes.status).toBe(201);
    expect(reqRes.body.status).toBe('pending');

    // 2. Gestor responde como rascunho vinculado à solicitação
    const draftRes = await request(app).post('/api/feedbacks').send({
      employeeId: mariana.id,
      authorName: mariana.managerName,
      authorRole: 'manager',
      kind: 'feedforward',
      framework: 'feedforward',
      visibility: 'draft',
      severity: 'high',
      competencyId: comp.id,
      cycleId: activeCycle.id,
      requestId: reqRes.body.id,
      situation: 'Durante a revisão técnica do gateway de pagamentos na sprint 14.',
      behavior: 'Conduziu a solução central, mas não documentou plano de contingência com pares.',
      impact: 'Aumentou a dependência operacional na entrega em produção.',
      feedforward: 'Elaborar runbook de contingência e revisar com SRE antes do deploy.',
      valuesTags: ['Ownership', 'Excelência Técnica'],
    });
    expect(draftRes.status).toBe(201);
    expect(draftRes.body.visibility).toBe('draft');
    expect(draftRes.body.qualityScore).toBeGreaterThanOrEqual(75);

    // Solicitação deve estar marcada como fulfilled
    const reqsAfter = await request(app).get('/api/feedback-requests');
    const fulfilledReq = reqsAfter.body.find(
      (r: { id: number }) => r.id === reqRes.body.id,
    );
    expect(fulfilledReq.status).toBe('fulfilled');
    expect(fulfilledReq.fulfilledFeedbackId).toBe(draftRes.body.id);

    // Colaboradora não enxerga rascunho nem anotação privada
    const empViewBefore = await request(app).get(
      `/api/feedbacks?employeeId=${mariana.id}&viewerRole=employee`,
    );
    expect(
      empViewBefore.body.some(
        (f: { id: number }) => f.id === draftRes.body.id,
      ),
    ).toBe(false);

    // 3. Publicar rascunho
    const pubRes = await request(app)
      .post(`/api/feedbacks/${draftRes.body.id}/publish`)
      .send({ actorName: mariana.managerName, actorRole: 'manager' });
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.visibility).toBe('shared');

    const empViewAfter = await request(app).get(
      `/api/feedbacks?employeeId=${mariana.id}&viewerRole=employee`,
    );
    expect(
      empViewAfter.body.some((f: { id: number }) => f.id === draftRes.body.id),
    ).toBe(true);

    // 4. Colaboradora confirma ciência, responde e avalia utilidade
    const respRes = await request(app)
      .post(`/api/feedbacks/${draftRes.body.id}/respond`)
      .send({
        actorName: mariana.name,
        acknowledge: true,
        response: 'Ciente! Vou incluir o runbook como ação no meu próximo PDI.',
        helpfulRating: 5,
      });
    expect(respRes.status).toBe(200);
    expect(respRes.body.acknowledgedAt).toBeTruthy();
    expect(respRes.body.helpfulRating).toBe(5);
    expect(respRes.body.employeeResponse).toContain('runbook');
  });

  it('gera PDI completo a partir de múltiplos feedbacks com 70-20-10, OKR, rastreabilidade e auditoria', async () => {
    seedIfEmpty(db, '2026-12-05');
    seedCatalogIfEmpty(db, '2026-12-05');
    const app = createApp(db, { uploadsDir });

    const empsRes = await request(app).get('/api/employees');
    const cyclesRes = await request(app).get('/api/cycles');
    const compsRes = await request(app).get('/api/competencies');
    const okrsRes = await request(app).get('/api/okrs');

    const lucas = empsRes.body.find((e: { name: string }) =>
      e.name.includes('Lucas'),
    );
    const activeCycle = cyclesRes.body.find(
      (c: { status: string }) => c.status === 'active',
    );
    const plannedCycle = cyclesRes.body.find(
      (c: { status: string }) => c.status === 'planned',
    );
    const comp1 = compsRes.body[0];
    const comp2 = compsRes.body[1] ?? compsRes.body[0];
    const okr = okrsRes.body[0];

    // Reconhecimento para compor Pontos Fortes
    const recRes = await request(app).post('/api/feedbacks').send({
      employeeId: lucas.id,
      authorName: lucas.managerName,
      authorRole: 'manager',
      kind: 'recognition',
      framework: 'sbi',
      visibility: 'shared',
      competencyId: comp1.id,
      cycleId: activeCycle.id,
      situation: 'Na descoberta do módulo de expansão enterprise nesta semana.',
      behavior: 'Conduziu 8 entrevistas estruturadas com clientes e sintetizou padrões claros.',
      impact: 'Destravou o roadmap trimestral com priorização baseada em evidências.',
      valuesTags: ['Foco no Cliente'],
    });
    expect(recRes.status).toBe(201);

    // Dois feedbacks construtivos/feedforward da mesma ou diferentes competências
    const fb1Res = await request(app).post('/api/feedbacks').send({
      employeeId: lucas.id,
      authorName: lucas.managerName,
      authorRole: 'manager',
      kind: 'feedforward',
      framework: 'feedforward',
      visibility: 'shared',
      severity: 'high',
      competencyId: comp1.id,
      cycleId: activeCycle.id,
      situation: 'Na apresentação executiva do roadmap financeiro.',
      behavior: 'Deixou as premissas de margem implícitas nos anexos.',
      impact: 'Diretoria solicitou nova rodada de revisão em 10 dias.',
      feedforward: 'Abrir apresentações executivas com painel de sensibilidade de margem.',
    });
    expect(fb1Res.status).toBe(201);

    const fb2Res = await request(app).post('/api/feedbacks').send({
      employeeId: lucas.id,
      authorName: 'RH / People',
      authorRole: 'hr',
      kind: 'constructive',
      framework: 'cnv',
      visibility: 'shared',
      severity: 'medium',
      competencyId: comp2.id,
      cycleId: activeCycle.id,
      situation: 'Nos alinhamentos cross-funcionais com Engenharia.',
      behavior: 'Faltou validar dependências técnicas antes de fechar datas comerciais.',
      impact: 'Gerou pressão adicional no sprint de fechamento.',
      feedforward: 'Realizar ritual semanal de alinhamento técnico-comercial.',
    });
    expect(fb2Res.status).toBe(201);

    const genRes = await request(app).post('/api/feedbacks/generate-pdi').send({
      employeeId: lucas.id,
      cycleId: plannedCycle.id,
      feedbackIds: [fb1Res.body.id, fb2Res.body.id],
      okrId: okr?.id ?? null,
      autoGenerate702010: true,
      includeBudgetFriendlyOnly: true,
      includeRecognitionsAsStrengths: true,
      actorName: lucas.managerName,
      actorRole: 'manager',
    });

    expect(genRes.status).toBe(201);
    expect(genRes.body.status).toBe('draft');
    expect(genRes.body.employee.id).toBe(lucas.id);
    expect(genRes.body.strengths.length).toBeGreaterThan(10);
    expect(genRes.body.objectives.length).toBeGreaterThanOrEqual(1);
    expect(genRes.body.objectives[0].actions).toHaveLength(3);
    expect(genRes.body.objectives[0].actions[0].model702010).toBe('70_experience');
    expect(genRes.body.objectives[0].actions[1].model702010).toBe('20_social');
    expect(genRes.body.objectives[0].actions[2].model702010).toBe('10_formal');

    // Rastreabilidade bidirecional no PDI
    const originsRes = await request(app).get(
      `/api/pdis/${genRes.body.id}/origin-feedbacks`,
    );
    expect(originsRes.status).toBe(200);
    expect(originsRes.body.length).toBe(2);

    // Auditoria global registrada
    const auditRes = await request(app).get(
      '/api/audit-logs?entityType=pdi&search=feedback',
    );
    expect(auditRes.status).toBe(200);
    expect(
      auditRes.body.some(
        (log: { action: string; entityId: number }) =>
          log.action === 'feedback_pdi_generated' &&
          log.entityId === genRes.body.id,
      ),
    ).toBe(true);

    // Analytics de Feedback reflete a conversão
    const analyticsRes = await request(app).get('/api/feedbacks/analytics');
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.convertedToPdiCount).toBeGreaterThanOrEqual(2);
    expect(analyticsRes.body.averageQualityScore).toBeGreaterThan(0);
  });

  it('converte feedback individual com ações 70-20-10 automáticas e mantém sweep idempotente', async () => {
    seedIfEmpty(db, '2026-12-05');
    seedCatalogIfEmpty(db, '2026-12-05');
    const app = createApp(db, { uploadsDir });

    const empsRes = await request(app).get('/api/employees');
    const compsRes = await request(app).get('/api/competencies');
    const mariana = empsRes.body.find((e: { name: string }) =>
      e.name.includes('Mariana'),
    );
    const pdisRes = await request(app).get(
      `/api/pdis?employeeId=${mariana.id}`,
    );
    const pdiId = pdisRes.body[0].id as number;

    const fbRes = await request(app).post('/api/feedbacks').send({
      employeeId: mariana.id,
      authorName: mariana.managerName,
      authorRole: 'manager',
      kind: 'constructive',
      framework: 'start_stop_continue',
      competencyId: compsRes.body[0].id,
      situation: 'Durante o pós-mortem da sprint de observabilidade.',
      behavior: 'Parar de adiar documentação pós-incidente; começar revisão em 24h.',
      impact: 'Evita repetição de falhas similares entre squads.',
      feedforward: 'Publicar relatório pós-mortem padronizado em até 24h.',
    });
    expect(fbRes.status).toBe(201);

    const convRes = await request(app)
      .post(`/api/feedbacks/${fbRes.body.id}/convert-to-objective`)
      .send({ pdiId, priority: 'high', autoGenerate702010: true });
    expect(convRes.status).toBe(201);
    expect(convRes.body.objective.actions).toHaveLength(3);

    // Solicitação vencida deve gerar alerta na 1ª varredura e 0 na 2ª
    await request(app).post('/api/feedback-requests').send({
      requesterEmployeeId: mariana.id,
      responderName: mariana.managerName,
      responderRole: 'manager',
      context: 'Feedback urgente sobre entrega de observabilidade.',
      dueDate: '2020-01-01',
    });

    const sweep1 = await request(app).post('/api/notifications/sweep').send({});
    expect(sweep1.status).toBe(200);
    expect(sweep1.body.createdCount).toBeGreaterThan(0);

    const sweep2 = await request(app).post('/api/notifications/sweep').send({});
    expect(sweep2.status).toBe(200);
    expect(sweep2.body.createdCount).toBe(0);
  });
});

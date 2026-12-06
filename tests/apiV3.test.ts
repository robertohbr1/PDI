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

describe('API v3 — Simulador de Carreira, Recomendações 70-20-10, Calibração 9-Box e Retenção/Sucessão', () => {
  let db: DatabaseSync;
  let uploadsDir: string;

  beforeEach(() => {
    db = openDatabase(':memory:');
    initializeDatabase(db);
    uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdi-v3-uploads-'));
  });

  afterEach(() => {
    db.close();
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  });

  it('simula carreira, entrega recomendações 70-20-10 e gera rascunho de PDI completo', async () => {
    seedIfEmpty(db, '2026-12-05');
    seedCatalogIfEmpty(db, '2026-12-05');
    const app = createApp(db, { uploadsDir });

    const empsRes = await request(app).get('/api/employees');
    const positionsRes = await request(app).get('/api/positions');
    const cyclesRes = await request(app).get('/api/cycles');

    const mariana = empsRes.body.find(
      (e: { name: string }) => e.name.includes('Mariana'),
    );
    const staffPos = positionsRes.body.find(
      (p: { name: string }) => p.name === 'Staff Software Engineer',
    );
    const activeCycle = cyclesRes.body.find(
      (c: { status: string }) => c.status === 'active',
    );

    const optionsRes = await request(app).get(
      `/api/employees/${mariana.id}/career-options`,
    );
    expect(optionsRes.status).toBe(200);
    expect(optionsRes.body.length).toBeGreaterThanOrEqual(5);

    const simRes = await request(app).get(
      `/api/employees/${mariana.id}/career-simulation?targetPositionId=${staffPos.id}`,
    );
    expect(simRes.status).toBe(200);
    expect(simRes.body.simulation.moveType).toBe('vertical');
    expect(simRes.body.simulation.gapCount).toBeGreaterThan(0);
    expect(simRes.body.recommendations.length).toBeGreaterThan(0);

    const genRes = await request(app)
      .post(`/api/employees/${mariana.id}/career-simulation/generate-pdi`)
      .send({
        targetPositionId: staffPos.id,
        cycleId: activeCycle.id,
        maxObjectives: 2,
        actorName: mariana.name,
        actorRole: 'employee',
      });
    expect(genRes.status).toBe(201);
    expect(genRes.body.status).toBe('draft');
    expect(genRes.body.objectives.length).toBeGreaterThanOrEqual(1);
    expect(genRes.body.objectives[0].actions.length).toBe(3);

    const pdiRecsRes = await request(app).get(
      `/api/pdis/${genRes.body.id}/recommendations`,
    );
    expect(pdiRecsRes.status).toBe(200);
    expect(pdiRecsRes.body.breakdown.totalActions).toBeGreaterThanOrEqual(3);

    const empRecsRes = await request(app).get(
      `/api/employees/${mariana.id}/recommendations`,
    );
    expect(empRecsRes.status).toBe(200);
    expect(empRecsRes.body.recommendations.length).toBeGreaterThan(0);
  });

  it('executa fluxo completo do Comitê de Calibração 9-Box, bloqueio, justificativa e liberação', async () => {
    seedIfEmpty(db, '2026-12-05');
    seedCatalogIfEmpty(db, '2026-12-05');
    const app = createApp(db, { uploadsDir });

    const reviewsRes = await request(app).get('/api/performance-reviews');
    expect(reviewsRes.status).toBe(200);

    const draftReview = reviewsRes.body.find(
      (r: { calibrationStatus: string }) => r.calibrationStatus === 'draft',
    );
    expect(draftReview).toBeDefined();

    // Gestor envia avaliação em rascunho ao comitê
    const submitCalRes = await request(app)
      .post(`/api/performance-reviews/${draftReview.id}/calibrate`)
      .send({
        action: 'submitted_for_calibration',
        actorName: draftReview.reviewerName,
        actorRole: 'manager',
      });
    expect(submitCalRes.status).toBe(200);
    expect(submitCalRes.body.calibrationStatus).toBe('in_calibration');

    // Mudar quadrante sem justificativa falha (400)
    const missingJustRes = await request(app)
      .post(`/api/performance-reviews/${draftReview.id}/calibrate`)
      .send({
        action: 'calibrated',
        performance: 3,
        potential: 3,
        actorName: 'Comitê RH',
        actorRole: 'hr',
        justification: '',
      });
    expect(missingJustRes.status).toBe(400);

    // Calibração pelo RH com justificativa válida
    const calibratedRes = await request(app)
      .post(`/api/performance-reviews/${draftReview.id}/calibrate`)
      .send({
        action: 'calibrated',
        performance: 3,
        potential: 3,
        actorName: 'Comitê RH',
        actorRole: 'hr',
        justification: 'Entrega consistente em People Analytics para diretoria.',
      });
    expect(calibratedRes.status).toBe(200);
    expect(calibratedRes.body.calibrationStatus).toBe('calibrated');
    expect(calibratedRes.body.wasAdjustedInCalibration).toBe(true);
    expect(calibratedRes.body.initialPerformance).toBe(2);
    expect(calibratedRes.body.performance).toBe(3);

    // Upsert direto após calibrado deve retornar 409 REVIEW_LOCKED_FOR_CALIBRATION
    const lockedUpsertRes = await request(app)
      .post('/api/performance-reviews')
      .send({
        employeeId: draftReview.employeeId,
        cycleId: draftReview.cycleId,
        performance: 1,
        potential: 1,
        reviewerName: 'Gestor',
        notes: 'Tentativa pós-calibração',
      });
    expect(lockedUpsertRes.status).toBe(409);
    expect(lockedUpsertRes.body.error.code).toBe('REVIEW_LOCKED_FOR_CALIBRATION');

    // Trilha de auditoria gravada
    const eventsRes = await request(app).get(
      `/api/performance-reviews/${draftReview.id}/calibration-events`,
    );
    expect(eventsRes.status).toBe(200);
    expect(eventsRes.body.length).toBe(2);

    // Resumo de distribuição
    const summaryRes = await request(app).get(
      `/api/performance-reviews/calibration-summary?cycleId=${draftReview.cycleId}`,
    );
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.totalReviews).toBeGreaterThanOrEqual(4);

    // Liberação em lote para o ciclo
    const releaseCycleRes = await request(app)
      .post('/api/performance-reviews/release-cycle')
      .send({
        cycleId: draftReview.cycleId,
        actorName: 'Comitê RH',
        actorRole: 'hr',
      });
    expect(releaseCycleRes.status).toBe(200);
    expect(releaseCycleRes.body.releasedCount).toBeGreaterThanOrEqual(1);

    // Filtro releasedOnly=true retorna apenas liberadas
    const releasedOnlyRes = await request(app).get(
      `/api/performance-reviews?employeeId=${draftReview.employeeId}&releasedOnly=true`,
    );
    expect(releasedOnlyRes.status).toBe(200);
    expect(releasedOnlyRes.body.length).toBe(1);
    expect(releasedOnlyRes.body[0].calibrationStatus).toBe('released');
  });

  it('gerencia risco de retenção, calcula cobertura de sucessão e gera PDI de sucessão vinculado', async () => {
    seedIfEmpty(db, '2026-12-05');
    seedCatalogIfEmpty(db, '2026-12-05');
    const app = createApp(db, { uploadsDir });

    const empsRes = await request(app).get('/api/employees');
    const cyclesRes = await request(app).get('/api/cycles');
    const thiago = empsRes.body.find((e: { name: string }) =>
      e.name.includes('Thiago'),
    );
    const activeCycle = cyclesRes.body.find(
      (c: { status: string }) => c.status === 'active',
    );

    const putRiskRes = await request(app)
      .put(`/api/employees/${thiago.id}/retention-risk`)
      .send({
        flightRisk: 'high',
        impactOfLoss: 'high',
        riskFactors: 'Ofertas externas frequentes.',
        mitigationPlan: 'Envolver em projetos de arquitetura de dados.',
        assessedBy: 'RH / People',
      });
    expect(putRiskRes.status).toBe(200);
    expect(putRiskRes.body.alertLevel).toBe('critical');

    const risksRes = await request(app).get(
      '/api/retention-risks?alertLevel=critical',
    );
    expect(risksRes.status).toBe(200);
    expect(
      risksRes.body.some(
        (r: { employeeId: number }) => r.employeeId === thiago.id,
      ),
    ).toBe(true);

    const succRes = await request(app).get('/api/succession');
    expect(succRes.status).toBe(200);
    expect(succRes.body[0].benchStrength).toBeDefined();
    const firstCand = succRes.body
      .flatMap((p: { candidates: Array<{ id: number }> }) => p.candidates)[0];
    expect(firstCand).toBeDefined();

    const genSuccPdiRes = await request(app)
      .post(`/api/succession/candidates/${firstCand.id}/generate-pdi`)
      .send({
        cycleId: activeCycle.id,
        actorName: 'RH / People',
        actorRole: 'hr',
      });
    expect(genSuccPdiRes.status).toBe(201);
    expect(genSuccPdiRes.body.candidate.developmentPdiId).toBe(
      genSuccPdiRes.body.pdi.id,
    );

    const delRiskRes = await request(app).delete(
      `/api/employees/${thiago.id}/retention-risk`,
    );
    expect(delRiskRes.status).toBe(204);
  });
});

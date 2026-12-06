import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import { createApp } from '../src/server/app.js';
import { openDatabase } from '../src/server/db/connection.js';
import { initializeDatabase } from '../src/server/db/schema.js';
import { seedIfEmpty } from '../src/server/db/seed.js';

describe('API de Gestão de PDIs', () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = openDatabase(':memory:');
    initializeDatabase(db);
  });

  afterEach(() => {
    db.close();
  });

  it('responde healthcheck e executa ciclo completo de cadastro, 70-20-10, check-in, dashboard e CSV', async () => {
    const app = createApp(db);

    const healthRes = await request(app).get('/api/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body.status).toBe('ok');

    // 1. Cadastrar colaborador e validar e-mail duplicado (409)
    const empRes = await request(app).post('/api/employees').send({
      name: 'Ana Beatriz Silva',
      email: 'ana.silva@empresa.com.br',
      role: 'Tech Lead',
      department: 'Engenharia',
      managerName: 'Carlos Eduardo',
      hireDate: '2023-05-10',
      active: true,
    });
    expect(empRes.status).toBe(201);
    const employeeId = empRes.body.id as number;

    const dupEmpRes = await request(app).post('/api/employees').send({
      name: 'Ana Duplicada',
      email: 'ana.silva@empresa.com.br',
      role: 'Dev',
      department: 'Engenharia',
      managerName: 'Carlos Eduardo',
      hireDate: '2024-01-10',
    });
    expect(dupEmpRes.status).toBe(409);

    // 2. Validar datas inválidas no ciclo (400) e criar ciclo válido (201)
    const badCycleRes = await request(app).post('/api/cycles').send({
      name: 'Ciclo Inválido',
      startDate: '2026-12-01',
      endDate: '2026-01-01',
      status: 'planned',
    });
    expect(badCycleRes.status).toBe(400);

    const cycleRes = await request(app).post('/api/cycles').send({
      name: 'Ciclo 2026.2',
      startDate: '2026-07-01',
      endDate: '2026-12-31',
      status: 'active',
      description: 'Ciclo semestral',
    });
    expect(cycleRes.status).toBe(201);
    const cycleId = cycleRes.body.id as number;

    // 3. Criar PDI
    const pdiRes = await request(app).post('/api/pdis').send({
      employeeId,
      cycleId,
      title: 'Evolução para Engineering Manager',
      careerGoal: 'Liderar 2 squads até o final de 2026',
      strengths: 'Visão técnica e empatia',
      improvementAreas: 'Gestão orçamentária',
      status: 'active',
    });
    expect(pdiRes.status).toBe(201);
    const pdiId = pdiRes.body.id as number;

    // Impedir exclusão de ciclo com PDI vinculado (409)
    const delCycleRes = await request(app).delete(`/api/cycles/${cycleId}`);
    expect(delCycleRes.status).toBe(409);

    // 4. Criar Objetivo
    const objRes = await request(app).post(`/api/pdis/${pdiId}/objectives`).send({
      title: 'Desenvolver gestão de pessoas e feedbacks',
      competency: 'Liderança Situacional',
      category: 'leadership',
      successIndicator: '100% dos 1:1s quinzenais conduzidos',
      priority: 'high',
    });
    expect(objRes.status).toBe(201);
    const objectiveId = objRes.body.id as number;

    // 5. Criar Ações no modelo 70-20-10 (incluindo uma atrasada e uma concluída)
    const act1Res = await request(app)
      .post(`/api/objectives/${objectiveId}/actions`)
      .send({
        title: 'Conduzir avaliação de desempenho do squad',
        model702010: '70_experience',
        dueDate: '2020-01-15',
        status: 'in_progress',
        progress: 50,
      });
    expect(act1Res.status).toBe(201);
    const action1Id = act1Res.body.id as number;

    const act2Res = await request(app)
      .post(`/api/objectives/${objectiveId}/actions`)
      .send({
        title: 'Mentoria com Diretora de Engenharia',
        model702010: '20_social',
        dueDate: '2099-01-15',
        status: 'completed',
        progress: 40, // deve normalizar para 100
      });
    expect(act2Res.status).toBe(201);
    expect(act2Res.body.progress).toBe(100);

    // Atualizar ação 1 para concluída via PATCH
    const patchRes = await request(app)
      .patch(`/api/actions/${action1Id}`)
      .send({ status: 'completed' });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.progress).toBe(100);

    // Voltar ação 1 para in_progress (progresso normaliza para 50) para testar alerta no dashboard
    const revertRes = await request(app)
      .patch(`/api/actions/${action1Id}`)
      .send({ status: 'in_progress' });
    expect(revertRes.status).toBe(200);
    expect(revertRes.body.progress).toBe(50);

    // 6. Registrar Check-in
    const checkinRes = await request(app).post(`/api/pdis/${pdiId}/checkins`).send({
      checkinDate: '2026-12-01',
      authorName: 'Carlos Eduardo',
      authorRole: 'manager',
      summary: 'Excelente evolução nos rituais do squad.',
      achievements: 'Conduziu 3 feedbacks estruturados.',
      blockers: 'Sobrecarga em incidentes.',
      nextSteps: 'Delegar plantão nível 1.',
      sentiment: 'on_track',
    });
    expect(checkinRes.status).toBe(201);

    // 7. Consultar detalhe do PDI
    const detailRes = await request(app).get(`/api/pdis/${pdiId}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.progress).toBe(75); // (50 + 100) / 2
    expect(detailRes.body.overdueActions).toBe(1);
    expect(detailRes.body.checkins).toHaveLength(1);
    expect(detailRes.body.model702010.experience70.percent).toBe(50);
    expect(detailRes.body.model702010.social20.percent).toBe(50);

    // 8. Consultar dashboard
    const dashRes = await request(app).get('/api/dashboard');
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.kpis.totalPdis).toBe(1);
    expect(dashRes.body.kpis.overdueActions).toBe(1);
    expect(dashRes.body.alerts).toHaveLength(1);
    expect(dashRes.body.alerts[0].alertType).toBe('overdue');

    // 9. Exportar CSV individual e consolidado
    const pdiCsvRes = await request(app).get(`/api/pdis/${pdiId}/export/csv`);
    expect(pdiCsvRes.status).toBe(200);
    expect(pdiCsvRes.headers['content-type']).toContain('text/csv');
    expect(pdiCsvRes.text).toContain('Ana Beatriz Silva');
    expect(pdiCsvRes.text).toContain('Conduzir avaliação de desempenho do squad');

    const portfolioCsvRes = await request(app).get('/api/export/pdis.csv');
    expect(portfolioCsvRes.status).toBe(200);
    expect(portfolioCsvRes.text).toContain('Evolução para Engineering Manager');
  });

  it('executa seed inicial idempotente quando banco está vazio', async () => {
    const first = seedIfEmpty(db, '2026-12-05');
    const second = seedIfEmpty(db, '2026-12-05');
    expect(first).toBe(true);
    expect(second).toBe(false);

    const app = createApp(db);
    const pdisRes = await request(app).get('/api/pdis');
    expect(pdisRes.status).toBe(200);
    expect(pdisRes.body.length).toBe(4);
  });
});

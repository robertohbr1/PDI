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
import { NotificationService } from '../src/server/services/notificationService.js';

describe('API v5 — Mentoria Estruturada, Compliance, Operações em Lote e Auditoria Global', () => {
  let db: DatabaseSync;
  let uploadsDir: string;

  beforeEach(() => {
    db = openDatabase(':memory:');
    initializeDatabase(db);
    uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdi-v5-uploads-'));
  });

  afterEach(() => {
    db.close();
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  });

  it('controla capacidade de mentores (max_mentees), aceite e sessões de mentoria', async () => {
    seedIfEmpty(db, '2026-12-05');
    seedCatalogIfEmpty(db, '2026-12-05');
    const app = createApp(db, { uploadsDir });

    const empsRes = await request(app).get('/api/employees');
    const lucas = empsRes.body.find((e: { name: string }) =>
      e.name.includes('Lucas'),
    );
    const mariana = empsRes.body.find((e: { name: string }) =>
      e.name.includes('Mariana'),
    );
    const thiago = empsRes.body.find((e: { name: string }) =>
      e.name.includes('Thiago'),
    );

    // Define capacidade máxima de Lucas para 1 mentorado
    const updCapRes = await request(app)
      .put(`/api/employees/${lucas.id}`)
      .send({ maxMentees: 1 });
    expect(updCapRes.status).toBe(200);
    expect(updCapRes.body.maxMentees).toBe(1);

    // Solicitação 1 (Thiago -> Lucas) e Solicitação 2 (Mariana -> Lucas)
    const req1 = await request(app).post('/api/mentorship/requests').send({
      mentorEmployeeId: lucas.id,
      menteeEmployeeId: thiago.id,
      goal: 'Aprender discovery contínuo e métricas B2B.',
    });
    expect(req1.status).toBe(201);

    const req2 = await request(app).post('/api/mentorship/requests').send({
      mentorEmployeeId: lucas.id,
      menteeEmployeeId: mariana.id,
      goal: 'Alinhar roadmap técnico com métricas de negócio.',
    });
    expect(req2.status).toBe(201);

    // Aceita req1 -> sucesso
    const accept1 = await request(app)
      .post(`/api/mentorship/requests/${req1.body.id}/decide`)
      .send({ action: 'accept', actorName: lucas.name, actorRole: 'employee' });
    expect(accept1.status).toBe(200);
    expect(accept1.body.status).toBe('accepted');

    // Tentar aceitar req2 deve bloquear por capacidade máxima (409 MENTOR_CAPACITY_REACHED)
    const accept2 = await request(app)
      .post(`/api/mentorship/requests/${req2.body.id}/decide`)
      .send({ action: 'accept', actorName: lucas.name, actorRole: 'employee' });
    expect(accept2.status).toBe(409);
    expect(accept2.body.error.code).toBe('MENTOR_CAPACITY_REACHED');

    // Registrar sessão na mentoria ativa
    const sessRes = await request(app)
      .post(`/api/mentorship/requests/${req1.body.id}/sessions`)
      .send({
        sessionDate: '2026-12-05',
        durationMinutes: 45,
        topics: 'Estruturação de árvore de oportunidades',
        actionItems: 'Trazer 3 hipóteses de experimento na próxima sessão',
        recordedBy: lucas.name,
      });
    expect(sessRes.status).toBe(201);

    const listSessRes = await request(app).get(
      `/api/mentorship/requests/${req1.body.id}/sessions`,
    );
    expect(listSessRes.status).toBe(200);
    expect(listSessRes.body).toHaveLength(1);
  });

  it('gerencia requisitos de compliance, validades e dispara alertas na varredura', async () => {
    seedIfEmpty(db, '2026-12-05');
    seedCatalogIfEmpty(db, '2026-12-05');
    const app = createApp(db, { uploadsDir });

    const reqCreate = await request(app)
      .post('/api/compliance/requirements')
      .send({
        title: 'NR-17 Ergonomia Corporativa',
        category: 'regulatory',
        department: 'Todos',
        validityMonths: 12,
        description: 'Prevenção ergonômica em trabalho remoto e presencial.',
      });
    expect(reqCreate.status).toBe(201);

    const empsRes = await request(app).get('/api/employees');
    const thiago = empsRes.body.find((e: { name: string }) =>
      e.name.includes('Thiago'),
    );

    const certPut = await request(app)
      .put('/api/compliance/certifications')
      .send({
        employeeId: thiago.id,
        requirementId: reqCreate.body.id,
        completedAt: '2026-12-01',
        credentialCode: 'NR17-2026',
        recordedBy: 'RH / People',
      });
    expect(certPut.status).toBe(200);
    expect(certPut.body.expiresAt).toBe('2027-12-01');
    expect(certPut.body.validityStatus).toBe('valid');

    const overviewRes = await request(app).get('/api/compliance/overview');
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.expiredCount).toBeGreaterThanOrEqual(1);
    expect(overviewRes.body.expiringSoonCount).toBeGreaterThanOrEqual(1);

    // Varredura deve gerar notificações para certificações vencidas/vencendo em breve e deduplicar na segunda chamada
    const sweepService = new NotificationService(db);
    const sweep1 = sweepService.runDeadlineSweep('2026-12-05');
    const sweep2 = sweepService.runDeadlineSweep('2026-12-05');
    expect(sweep1.createdCount).toBeGreaterThan(0);
    expect(sweep2.createdCount).toBe(0);

    const notifsRes = await request(app).get('/api/notifications');
    expect(
      notifsRes.body.some(
        (n: { kind: string }) =>
          n.kind === 'compliance_expired' ||
          n.kind === 'compliance_expiring_soon',
      ),
    ).toBe(true);
  });

  it('importa colaboradores via CSV, atribui template em lote e registra auditoria global', async () => {
    seedIfEmpty(db, '2026-12-05');
    seedCatalogIfEmpty(db, '2026-12-05');
    const app = createApp(db, { uploadsDir });

    const importRes = await request(app)
      .post('/api/operations/employees/import-csv')
      .send({
        csvText: [
          'nome;email;cargo;departamento;gestor;admissao',
          'Mariana Duplicada;mariana.costa@empresa.com.br;Eng;Engenharia;Rafael;2025-01-01',
          'Renato Alves;renato.alves@empresa.com.br;Analista QA;Qualidade;Rafael Almeida;2026-10-01',
          'Sofia Castro;sofia.castro@empresa.com.br;QA Lead;Qualidade;Rafael Almeida;2026-10-05',
        ].join('\n'),
        actorName: 'RH / People',
        actorRole: 'hr',
      });
    expect(importRes.status).toBe(201);
    expect(importRes.body.createdCount).toBe(2);
    expect(importRes.body.skippedEmails).toContain(
      'mariana.costa@empresa.com.br',
    );

    const templatesRes = await request(app).get('/api/templates');
    const cyclesRes = await request(app).get('/api/cycles');
    const activeCycle = cyclesRes.body.find(
      (c: { status: string }) => c.status === 'active',
    );

    const bulkRes = await request(app)
      .post(`/api/operations/templates/${templatesRes.body[0].id}/bulk-assign`)
      .send({
        cycleId: activeCycle.id,
        department: 'Qualidade',
        skipIfHasPdiInCycle: true,
        actorName: 'RH / People',
        actorRole: 'hr',
      });
    expect(bulkRes.status).toBe(201);
    expect(bulkRes.body.createdCount).toBe(2);

    // Segunda execução ignorando existentes deve pular ambos
    const bulkSkipRes = await request(app)
      .post(`/api/operations/templates/${templatesRes.body[0].id}/bulk-assign`)
      .send({
        cycleId: activeCycle.id,
        department: 'Qualidade',
        skipIfHasPdiInCycle: true,
        actorName: 'RH / People',
        actorRole: 'hr',
      });
    expect(bulkSkipRes.status).toBe(201);
    expect(bulkSkipRes.body.createdCount).toBe(0);
    expect(bulkSkipRes.body.skippedCount).toBe(2);

    const auditRes = await request(app).get(
      '/api/audit-logs?entityType=bulk_operation',
    );
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.length).toBeGreaterThanOrEqual(2);
  });
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';
import { createApp } from '../src/server/app.js';
import { openDatabase } from '../src/server/db/connection.js';
import { initializeDatabase } from '../src/server/db/schema.js';
import { seedIfEmpty } from '../src/server/db/seed.js';
import { seedCatalogIfEmpty } from '../src/server/db/seedCatalog.js';
import { NotificationService } from '../src/server/services/notificationService.js';

describe('API v2 — Workflow, Catálogo, Evidências, Notificações, Templates e Relatórios', () => {
  let db: DatabaseSync;
  let uploadsDir: string;

  beforeEach(() => {
    db = openDatabase(':memory:');
    initializeDatabase(db);
    uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdi-uploads-'));
  });

  afterEach(() => {
    db.close();
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  });

  it('executa fluxo de criação pelo colaborador, devolução obrigando comentário, bloqueio e aprovação', async () => {
    seedIfEmpty(db, '2026-12-05');
    seedCatalogIfEmpty(db, '2026-12-05');
    const app = createApp(db, { uploadsDir });

    const empsRes = await request(app).get('/api/employees');
    const cyclesRes = await request(app).get('/api/cycles');
    const employeeId = empsRes.body[0].id as number;
    const cycleId = cyclesRes.body[0].id as number;

    // Colaborador cria PDI em rascunho
    const pdiRes = await request(app).post('/api/pdis').send({
      employeeId,
      cycleId,
      title: 'PDI Proposto pelo Colaborador',
      careerGoal: 'Consolidar liderança técnica',
      actorName: empsRes.body[0].name,
      actorRole: 'employee',
    });
    expect(pdiRes.status).toBe(201);
    expect(pdiRes.body.status).toBe('draft');
    const pdiId = pdiRes.body.id as number;

    // Não pode enviar sem objetivo/ação
    const emptySubmitRes = await request(app)
      .post(`/api/pdis/${pdiId}/workflow/submit`)
      .send({ actorName: empsRes.body[0].name, actorRole: 'employee', comment: '' });
    expect(emptySubmitRes.status).toBe(400);

    // Adiciona objetivo e ação 10% (gerará aviso não-bloqueante 70-20-10 no envio)
    const objRes = await request(app).post(`/api/pdis/${pdiId}/objectives`).send({
      title: 'Aprender Observabilidade',
      competency: 'Observabilidade e Confiabilidade (SRE)',
      category: 'technical',
      successIndicator: 'Painel publicado',
      priority: 'high',
    });
    expect(objRes.status).toBe(201);
    const objectiveId = objRes.body.id as number;

    const actRes = await request(app).post(`/api/objectives/${objectiveId}/actions`).send({
      title: 'Curso de SRE',
      model702010: '10_formal',
      dueDate: '2027-01-15',
      estimatedCost: 1500,
    });
    expect(actRes.status).toBe(201);

    // Envia para validação
    const submitRes = await request(app)
      .post(`/api/pdis/${pdiId}/workflow/submit`)
      .send({ actorName: empsRes.body[0].name, actorRole: 'employee', comment: 'Pronto' });
    expect(submitRes.status).toBe(200);
    expect(submitRes.body.pdi.status).toBe('submitted');
    expect(submitRes.body.warnings.length).toBe(1);

    // Edição bloqueada enquanto aguardando validação (409)
    const lockedAddRes = await request(app).post(`/api/pdis/${pdiId}/objectives`).send({
      title: 'Tentativa bloqueada',
      competency: 'SRE',
      successIndicator: 'Teste',
    });
    expect(lockedAddRes.status).toBe(409);

    // Gestor tenta devolver sem comentário (400)
    const badReturnRes = await request(app)
      .post(`/api/pdis/${pdiId}/workflow/return`)
      .send({ actorName: empsRes.body[0].managerName, actorRole: 'manager', comment: '' });
    expect(badReturnRes.status).toBe(400);

    // Gestor devolve com comentário (200)
    const returnRes = await request(app)
      .post(`/api/pdis/${pdiId}/workflow/return`)
      .send({
        actorName: empsRes.body[0].managerName,
        actorRole: 'manager',
        comment: 'Inclua uma ação prática (70%).',
      });
    expect(returnRes.status).toBe(200);
    expect(returnRes.body.pdi.status).toBe('returned');

    // Colaborador adiciona ação 70% e reenvia
    const act2Res = await request(app).post(`/api/objectives/${objectiveId}/actions`).send({
      title: 'Implementar alertas p95 em produção',
      model702010: '70_experience',
      dueDate: '2027-01-20',
    });
    expect(act2Res.status).toBe(201);

    const resubmitRes = await request(app)
      .post(`/api/pdis/${pdiId}/workflow/submit`)
      .send({ actorName: empsRes.body[0].name, actorRole: 'employee', comment: 'Ajustado' });
    expect(resubmitRes.status).toBe(200);

    // Gestor aprova -> status active
    const approveRes = await request(app)
      .post(`/api/pdis/${pdiId}/workflow/approve`)
      .send({
        actorName: empsRes.body[0].managerName,
        actorRole: 'manager',
        comment: 'Excelente equilíbrio!',
      });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.pdi.status).toBe('active');
    expect(approveRes.body.pdi.workflowEvents.length).toBe(5);

    // Notificações e e-mails gerados na caixa de saída
    const outboxRes = await request(app).get('/api/outbox');
    expect(outboxRes.status).toBe(200);
    expect(outboxRes.body.length).toBeGreaterThanOrEqual(4);
  });

  it('gerencia upload/download/exclusão de evidências e rejeita arquivos inválidos', async () => {
    seedIfEmpty(db, '2026-12-05');
    const app = createApp(db, { uploadsDir });
    const pdisRes = await request(app).get('/api/pdis');
    const pdiDetail = await request(app).get(`/api/pdis/${pdisRes.body[0].id}`);
    const actionId = pdiDetail.body.objectives[0].actions[0].id as number;

    // Upload válido
    const content = Buffer.from('Certificado oficial de conclusão', 'utf8');
    const uploadRes = await request(app)
      .post(`/api/actions/${actionId}/evidences/file`)
      .send({
        title: 'Certificado.pdf',
        fileName: 'certificado.pdf',
        mimeType: 'application/pdf',
        contentBase64: content.toString('base64'),
        uploadedBy: 'Mariana Costa',
      });
    expect(uploadRes.status).toBe(201);
    const evidenceId = uploadRes.body.id as number;

    // Download íntegro
    const dlRes = await request(app).get(`/api/evidences/${evidenceId}/download`);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['content-disposition']).toContain('certificado.pdf');
    expect(Buffer.compare(dlRes.body as Buffer, content)).toBe(0);

    // Extensão inválida -> 400
    const badExtRes = await request(app)
      .post(`/api/actions/${actionId}/evidences/file`)
      .send({
        title: 'Script',
        fileName: 'script.exe',
        mimeType: 'application/octet-stream',
        contentBase64: content.toString('base64'),
        uploadedBy: 'Mariana Costa',
      });
    expect(badExtRes.status).toBe(400);

    // Link válido + exclusão
    const linkRes = await request(app)
      .post(`/api/actions/${actionId}/evidences/link`)
      .send({
        title: 'RFC no Confluence',
        url: 'https://wiki.empresa.com.br/rfc-014',
        uploadedBy: 'Mariana Costa',
      });
    expect(linkRes.status).toBe(201);

    const delRes = await request(app).delete(`/api/evidences/${evidenceId}`);
    expect(delRes.status).toBe(204);
    expect(fs.readdirSync(uploadsDir)).toHaveLength(0);
  });

  it('cobre catálogo, lacunas, 9-Box, sucessão, treinamentos, orçamento, templates, varredura e relatórios', async () => {
    seedIfEmpty(db, '2026-12-05');
    seedCatalogIfEmpty(db, '2026-12-05');
    const app = createApp(db, { uploadsDir });

    const compsRes = await request(app).get('/api/competencies');
    expect(compsRes.status).toBe(200);
    expect(compsRes.body.length).toBeGreaterThanOrEqual(8);

    const empsRes = await request(app).get('/api/employees');
    const empId = empsRes.body[0].id as number;
    const compId = compsRes.body[0].id as number;

    const selfRes = await request(app)
      .put(`/api/employees/${empId}/assessments/self`)
      .send({ competencyId: compId, level: 2 });
    expect(selfRes.status).toBe(200);

    const mgrRes = await request(app)
      .put(`/api/employees/${empId}/assessments/manager`)
      .send({ competencyId: compId, level: 3 });
    expect(mgrRes.status).toBe(200);

    const gapMapRes = await request(app).get('/api/gaps/departments');
    expect(gapMapRes.status).toBe(200);
    expect(gapMapRes.body.length).toBeGreaterThan(0);

    const nineBoxRes = await request(app).get('/api/performance-reviews');
    expect(nineBoxRes.status).toBe(200);
    expect(nineBoxRes.body.length).toBeGreaterThan(0);

    const succRes = await request(app).get('/api/succession');
    expect(succRes.status).toBe(200);
    expect(succRes.body.length).toBe(3);

    const trRes = await request(app).get('/api/trainings');
    expect(trRes.status).toBe(200);
    expect(trRes.body.length).toBeGreaterThanOrEqual(5);

    const budRes = await request(app).get('/api/budgets');
    expect(budRes.status).toBe(200);
    expect(budRes.body.length).toBeGreaterThan(0);

    const mentorsRes = await request(app).get('/api/mentors');
    expect(mentorsRes.status).toBe(200);
    expect(mentorsRes.body.length).toBeGreaterThanOrEqual(2);

    // Instanciar template em PDI
    const tplRes = await request(app).get('/api/templates');
    expect(tplRes.status).toBe(200);
    const tplId = tplRes.body[0].id as number;
    const cyclesRes = await request(app).get('/api/cycles');
    const instRes = await request(app)
      .post(`/api/templates/${tplId}/instantiate`)
      .send({
        employeeId: empId,
        cycleId: cyclesRes.body[0].id,
      });
    expect(instRes.status).toBe(201);
    expect(instRes.body.status).toBe('draft');
    expect(instRes.body.objectives.length).toBeGreaterThan(0);

    // Varredura deduplicada com data fixa
    const notifService = new NotificationService(db);
    const sweep1 = notifService.runDeadlineSweep('2026-12-05');
    const sweep2 = notifService.runDeadlineSweep('2026-12-05');
    expect(sweep1.createdCount).toBeGreaterThan(0);
    expect(sweep2.createdCount).toBe(0);

    // Relatórios executivos JSON e CSV
    const repRes = await request(app).get('/api/reports/executive');
    expect(repRes.status).toBe(200);
    expect(repRes.body.adherencePercent).toBeGreaterThan(0);

    const repCsvRes = await request(app).get('/api/reports/executive.csv');
    expect(repCsvRes.status).toBe(200);
    expect(repCsvRes.headers['content-type']).toContain('text/csv');
  });

  it('permite editar sucessor, atualizar evidências, excluir orçamento e limpar avaliações de competência', async () => {
    seedIfEmpty(db, '2026-12-05');
    seedCatalogIfEmpty(db, '2026-12-05');
    const app = createApp(db, { uploadsDir });

    // 1. Editar candidato a sucessor
    const succRes = await request(app).get('/api/succession');
    const firstCandidate = succRes.body[0].candidates[0];
    const updCandRes = await request(app)
      .put(`/api/succession/candidates/${firstCandidate.id}`)
      .send({ readiness: 'ready_now', notes: 'Pronto após revisão de comitê' });
    expect(updCandRes.status).toBe(200);
    expect(updCandRes.body.readiness).toBe('ready_now');
    expect(updCandRes.body.notes).toBe('Pronto após revisão de comitê');

    const badCandRes = await request(app)
      .put('/api/succession/candidates/99999')
      .send({ readiness: 'ready_now' });
    expect(badCandRes.status).toBe(404);

    // 2. Excluir orçamento departamental
    const cyclesRes = await request(app).get('/api/cycles');
    const cycleId = cyclesRes.body[0].id as number;
    const putBudgetRes = await request(app)
      .put('/api/budgets')
      .send({ department: 'Inovação', cycleId, amount: 12000 });
    expect(putBudgetRes.status).toBe(200);
    expect(putBudgetRes.body.hasBudgetRecord).toBe(true);

    const delBudgetMissingDept = await request(app).delete(`/api/budgets?cycleId=${cycleId}`);
    expect(delBudgetMissingDept.status).toBe(400);

    const delBudgetRes = await request(app).delete(
      `/api/budgets?cycleId=${cycleId}&department=${encodeURIComponent('Inovação')}`,
    );
    expect(delBudgetRes.status).toBe(204);

    const delBudgetAgainRes = await request(app).delete(
      `/api/budgets?cycleId=${cycleId}&department=${encodeURIComponent('Inovação')}`,
    );
    expect(delBudgetAgainRes.status).toBe(404);

    // 3. Editar evidência (link e arquivo)
    const pdisRes = await request(app).get('/api/pdis');
    const pdiDetail = await request(app).get(`/api/pdis/${pdisRes.body[0].id}`);
    const actionId = pdiDetail.body.objectives[0].actions[0].id as number;

    const linkRes = await request(app)
      .post(`/api/actions/${actionId}/evidences/link`)
      .send({
        title: 'Artigo inicial',
        url: 'https://exemplo.com/a1',
        uploadedBy: 'RH / People',
      });
    expect(linkRes.status).toBe(201);

    const updLinkRes = await request(app)
      .put(`/api/evidences/${linkRes.body.id}`)
      .send({ title: 'Artigo atualizado', url: 'https://exemplo.com/a2' });
    expect(updLinkRes.status).toBe(200);
    expect(updLinkRes.body.title).toBe('Artigo atualizado');
    expect(updLinkRes.body.url).toBe('https://exemplo.com/a2');

    const fileRes = await request(app)
      .post(`/api/actions/${actionId}/evidences/file`)
      .send({
        title: 'Certificado.pdf',
        fileName: 'cert.pdf',
        mimeType: 'application/pdf',
        contentBase64: Buffer.from('%PDF-1.4').toString('base64'),
        uploadedBy: 'RH / People',
      });
    expect(fileRes.status).toBe(201);

    const badFileUrlRes = await request(app)
      .put(`/api/evidences/${fileRes.body.id}`)
      .send({ url: 'https://exemplo.com/nao-permitido' });
    expect(badFileUrlRes.status).toBe(400);

    const updFileTitleRes = await request(app)
      .put(`/api/evidences/${fileRes.body.id}`)
      .send({ title: 'Certificado Oficial AWS' });
    expect(updFileTitleRes.status).toBe(200);
    expect(updFileTitleRes.body.title).toBe('Certificado Oficial AWS');

    const missingEvidenceRes = await request(app)
      .put('/api/evidences/99999')
      .send({ title: 'Inexistente' });
    expect(missingEvidenceRes.status).toBe(404);

    // 4. Limpar avaliações de competência por escopo
    const empsRes = await request(app).get('/api/employees');
    const compsRes = await request(app).get('/api/competencies');
    const empId = empsRes.body[0].id as number;
    const compId = compsRes.body[compsRes.body.length - 1].id as number;

    await request(app)
      .put(`/api/employees/${empId}/assessments/self`)
      .send({ competencyId: compId, level: 3 });
    await request(app)
      .put(`/api/employees/${empId}/assessments/manager`)
      .send({ competencyId: compId, level: 4 });

    const clearSelfRes = await request(app).delete(
      `/api/employees/${empId}/assessments/${compId}?scope=self`,
    );
    expect(clearSelfRes.status).toBe(200);
    const afterSelf = clearSelfRes.body.items.find(
      (i: { competencyId: number }) => i.competencyId === compId,
    );
    expect(afterSelf.selfLevel).toBeNull();
    expect(afterSelf.managerLevel).toBe(4);

    const clearMgrRes = await request(app).delete(
      `/api/employees/${empId}/assessments/${compId}?scope=manager`,
    );
    expect(clearMgrRes.status).toBe(200);
    const afterMgr = clearMgrRes.body.items.find(
      (i: { competencyId: number }) => i.competencyId === compId,
    );
    if (afterMgr) {
      expect(afterMgr.managerLevel).toBeNull();
    }

    const missingEmpRes = await request(app).delete(
      `/api/employees/99999/assessments/${compId}`,
    );
    expect(missingEmpRes.status).toBe(404);
  });
});

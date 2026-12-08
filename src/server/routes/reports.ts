import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { buildExecutiveReportCsv } from '../../shared/csvExport.js';
import { parseOptionalPositiveInt } from '../middleware/validate.js';
import { ReportRepository } from '../repositories/reportRepository.js';

export function createReportsRouter(db: DatabaseSync): Router {
  const router = Router();
  const repo = new ReportRepository(db);

  router.get('/reports/executive', (req, res) => {
    const cycleId = parseOptionalPositiveInt(req.query.cycleId);
    res.json(repo.getExecutiveReport(cycleId));
  });

  router.get('/reports/employee-driven-analytics', (req, res) => {
    const cycleId = parseOptionalPositiveInt(req.query.cycleId);
    res.json(repo.getEmployeeDrivenAnalytics(cycleId));
  });

  router.get('/reports/executive.csv', (req, res) => {
    const cycleId = parseOptionalPositiveInt(req.query.cycleId);
    const report = repo.getExecutiveReport(cycleId);
    const csv = buildExecutiveReportCsv(report);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="relatorio-executivo-pdi.csv"');
    res.send(csv);
  });

  return router;
}

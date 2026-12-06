import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {
  parseOptionalPositiveInt,
  parseOptionalString,
} from '../middleware/validate.js';
import { DashboardRepository } from '../repositories/dashboardRepository.js';

export function createDashboardRouter(db: DatabaseSync): Router {
  const router = Router();
  const repo = new DashboardRepository(db);

  router.get('/', (req, res) => {
    const cycleId = parseOptionalPositiveInt(req.query.cycleId);
    const department = parseOptionalString(req.query.department);
    const employeeId = parseOptionalPositiveInt(req.query.employeeId);
    const managerName = parseOptionalString(req.query.managerName);
    res.json(repo.getDashboardData({ cycleId, department, employeeId, managerName }));
  });

  return router;
}

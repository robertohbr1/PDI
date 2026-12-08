import fs from 'node:fs';
import path from 'node:path';
import express, { type Express } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { errorHandler } from './middleware/errorHandler.js';
import { securityHeaders } from './middleware/securityHeaders.js';
import { createCareerPathRouter } from './routes/careerPath.js';
import { createCatalogRouter } from './routes/catalog.js';
import { createCyclesRouter } from './routes/cycles.js';
import { createDashboardRouter } from './routes/dashboard.js';
import { createEcosystemRouter } from './routes/ecosystem.js';
import { createEmployeeJourneyRouter } from './routes/employeeJourney.js';
import { createEmployeesRouter } from './routes/employees.js';
import { createEnterpriseOpsRouter } from './routes/enterpriseOps.js';
import { createEvidencesRouter } from './routes/evidences.js';
import { createFeedbacksRouter } from './routes/feedbacks.js';
import { createGrowthRouter } from './routes/growth.js';
import { createLearningRouter } from './routes/learning.js';
import { createNotificationsRouter } from './routes/notifications.js';
import { createPdiCollabRouter } from './routes/pdiCollab.js';
import { createPdisRouter } from './routes/pdis.js';
import { createReportsRouter } from './routes/reports.js';
import { createTalentRouter } from './routes/talent.js';
import { createTemplatesRouter } from './routes/templates.js';
import { createTrainingGovernanceRouter } from './routes/trainingGovernance.js';
import { createWorkflowRouter } from './routes/workflow.js';

export interface CreateAppOptions {
  staticDir?: string;
  uploadsDir?: string;
}

export function createApp(db: DatabaseSync, options: CreateAppOptions = {}): Express {
  const app = express();
  app.use(securityHeaders);
  app.use('/api/actions/:actionId/evidences/file', express.json({ limit: '8mb' }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use('/api/dashboard', createDashboardRouter(db));
  app.use('/api/employees', createEmployeesRouter(db));
  app.use('/api/cycles', createCyclesRouter(db));
  app.use('/api', createWorkflowRouter(db));
  app.use('/api', createPdiCollabRouter(db));
  app.use('/api', createPdisRouter(db));
  app.use('/api', createEmployeeJourneyRouter(db));
  app.use('/api', createEcosystemRouter(db));
  app.use('/api', createCatalogRouter(db));
  app.use('/api', createCareerPathRouter(db));
  app.use('/api', createTalentRouter(db));
  app.use('/api', createLearningRouter(db));
  app.use('/api', createTrainingGovernanceRouter(db));
  app.use('/api', createGrowthRouter(db));
  app.use('/api', createFeedbacksRouter(db));
  app.use('/api', createEnterpriseOpsRouter(db));
  app.use('/api', createEvidencesRouter(db, options.uploadsDir));
  app.use('/api', createNotificationsRouter(db));
  app.use('/api', createTemplatesRouter(db));
  app.use('/api', createReportsRouter(db));

  if (options.staticDir && fs.existsSync(options.staticDir)) {
    const indexHtmlPath = path.join(options.staticDir, 'index.html');
    app.use(express.static(options.staticDir));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/api') && fs.existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
        return;
      }
      next();
    });
  }

  app.use(errorHandler);
  return app;
}

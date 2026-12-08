# Referência da API HTTP

Todos os endpoints são servidos sob o prefixo `/api` pelo Express 5 (`src/server/app.ts`).

## Convenções Gerais

- **Formato padrão**: `application/json` (limite padrão de corpo: `1mb`).
- **Upload de arquivos**: `POST /api/actions/:actionId/evidences/file` aceita `application/json` com payload em Base64 até **`8mb`** (comportando arquivos binários de até `5 MB`).
- **Exportação CSV**: retornam `Content-Type: text/csv; charset=utf-8` e `Content-Disposition: attachment; filename="..."` (UTF-8 com BOM e delimitador `;`).
- **Healthcheck**: `GET /api/health` -> `200 { "status": "ok", "timestamp": "..." }`.

### Personas e Autorização (Protótipo)

Atualmente o sistema **não possui middleware de autenticação JWT/sessão**. A simulação de perfis (`employee`, `manager`, `hr`) ocorre via `PersonaContext` no frontend, que envia:
- Filtros de escopo em listagens (`employeeId`, `managerName`, `role`, `recipientName`).
- Identificação de autoria no corpo de criação/workflow (`actorRole`, `actorName`).

> **Ponto de extensão**: caso o sistema evolua para autenticação real, recomenda-se injetar um middleware de sessão/RBAC em `src/server/app.ts` derivando `actorRole`/`employeeId` no servidor em vez de confiar nos parâmetros enviados pelo cliente.

## Contrato Padronizado de Erros

Tratado centralmente por `src/server/middleware/errorHandler.ts`:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Dados inválidos na requisição. Verifique os campos informados.",
    "details": [
      { "path": "title", "message": "Título do PDI é obrigatório" }
    ]
  }
}
```

| HTTP | Código (`error.code`) | Quando ocorre |
| --- | --- | --- |
| `400` | `VALIDATION_ERROR` | Falha de validação Zod no corpo ou faixa de datas de ciclo inválida |
| `400` | `INVALID_ID` | Parâmetro de rota (`:id`, `:pdiId`, etc.) não é inteiro positivo |
| `400` | `INVALID_FILTER` | Valor inválido no query param `status` de `/api/pdis` |
| `400` | `COMMENT_REQUIRED` | Devolução de PDI (`/workflow/return`) sem comentário com pelo menos 3 caracteres |
| `400` | `PDI_INCOMPLETE_FOR_SUBMISSION` | Envio de PDI (`/workflow/submit`) sem objetivo ou com objetivo sem ações |
| `400` | `INVALID_EVIDENCE_FILE` | Extensão não permitida, arquivo vazio ou maior que 5 MB |
| `400` | `JUSTIFICATION_REQUIRED` | Alteração de nota ou reabertura de calibração 9-Box sem justificativa mínima (5 caracteres) |
| `400` | `NO_PENDING_ACTIONS_TO_CARRY_OVER` | Tentativa de executar carry-over em PDI sem ações pendentes |
| `400` | `FEEDBACK_EMPLOYEE_MISMATCH` | Tentativa de gerar PDI agrupando feedback de outro colaborador |
| `400` | `AI_OPT_IN_REQUIRED` | Chamada ao assistente de IA sem consentimento explícito (`optIn: true`) |
| `400` | `INVALID_PROVIDER` | Provedor de integração inválido em `/api/integrations/:provider` |
| `404` | `*_NOT_FOUND` | Recurso não encontrado (`EMPLOYEE_NOT_FOUND`, `CYCLE_NOT_FOUND`, `PDI_NOT_FOUND`, `OBJECTIVE_NOT_FOUND`, `ACTION_NOT_FOUND`, `CHECKIN_NOT_FOUND`, `TRACK_NOT_FOUND`, `POSITION_NOT_FOUND`, `COMPETENCY_NOT_FOUND`, `ASSESSMENT_TARGET_NOT_FOUND`, `REVIEW_NOT_FOUND`, `CANDIDATE_NOT_FOUND`, `RETENTION_RISK_NOT_FOUND`, `FEEDBACK_NOT_FOUND`, `FEEDBACK_REQUEST_NOT_FOUND`, `OKR_NOT_FOUND`, `TRAINING_NOT_FOUND`, `TRAINING_REQUEST_NOT_FOUND`, `TRAINING_EVALUATION_NOT_FOUND`, `MENTOR_NOT_FOUND`, `MENTORSHIP_REQUEST_NOT_FOUND`, `MENTORSHIP_SESSION_NOT_FOUND`, `COMPLIANCE_REQUIREMENT_NOT_FOUND`, `CERTIFICATION_NOT_FOUND`, `BUDGET_NOT_FOUND`, `EVIDENCE_NOT_FOUND`, `NOTIFICATION_NOT_FOUND`, `TEMPLATE_NOT_FOUND`, `COMMENT_NOT_FOUND`, `VERSION_NOT_FOUND`, `SUPPORT_COMMITMENT_NOT_FOUND`, `CHANGE_REQUEST_NOT_FOUND`, `BACKLOG_ITEM_NOT_FOUND`, `REFLECTION_NOT_FOUND`, `ONE_ON_ONE_NOT_FOUND`, `AGENDA_ITEM_NOT_FOUND`, `OPPORTUNITY_NOT_FOUND`, `APPLICATION_NOT_FOUND`, `KUDOS_NOT_FOUND`) |
| `409` | `DUPLICATE_EMAIL` | Tentativa de cadastrar/atualizar colaborador com e-mail já existente |
| `409` | `DUPLICATE_RECORD` | Violação de restrição `UNIQUE` no SQLite |
| `409` | `REFERENTIAL_CONFLICT` | Violação de `FOREIGN KEY` (ex.: excluir colaborador/ciclo com PDI vinculado) |
| `409` | `INVALID_WORKFLOW_TRANSITION` | Papel sem permissão ou transição de status inválida no workflow |
| `409` | `INVALID_CALIBRATION_TRANSITION` | Papel sem permissão ou transição inválida no comitê de calibração |
| `409` | `INVALID_TRAINING_REQUEST_TRANSITION` | Papel sem permissão ou transição inválida na alçada de treinamento |
| `409` | `INVALID_MENTORSHIP_TRANSITION` | Transição inválida em solicitação/sessão de mentoria |
| `409` | `MENTOR_CAPACITY_REACHED` | Mentor atingiu o limite máximo de mentorias ativas (`maxMentees`) |
| `409` | `FEEDBACK_NOT_SHARED` | Tentativa de registrar ciência/resposta em feedback ainda privado ou em rascunho |
| `409` | `FEEDBACK_DRAFT_CANNOT_CONVERT` | Tentativa de converter rascunho de feedback em objetivo antes da publicação |
| `409` | `FEEDBACK_DRAFT_CANNOT_GENERATE_PDI` | Tentativa de gerar PDI incluindo feedback em rascunho |
| `409` | `FEEDBACK_REQUEST_ALREADY_FULFILLED` | Tentativa de recusar solicitação de feedback que já foi respondida |
| `409` | `PDI_LOCKED_FOR_REVIEW` | Tentativa de editar objetivos, ações ou check-ins enquanto `status = 'submitted'` |
| `409` | `REVIEW_LOCKED_FOR_CALIBRATION` | Tentativa de sobrescrever avaliação 9-Box já calibrada ou liberada via upsert direto |
| `409` | `CHANGE_REQUEST_ALREADY_DECIDED` | Tentativa de decidir pedido de revisão já aprovado ou recusado |
| `409` | `OPPORTUNITY_CLOSED` | Tentativa de candidatura em oportunidade interna já encerrada |
| `500` | `INTERNAL_SERVER_ERROR` | Erro inesperado (detalhes gravados em log JSON estruturado, sem vazar ao cliente) |

---

## Catálogo de Endpoints

### Dashboard (`src/server/routes/dashboard.ts`)

| Método e Rota | Query Params | Retorno |
| --- | --- | --- |
| `GET /api/dashboard` | `cycleId`, `department`, `employeeId`, `managerName` | `200` `DashboardData` (KPIs, distribuição 70-20-10, status, departamentos, ações atrasadas e check-ins recentes) |

### Colaboradores (`src/server/routes/employees.ts`)

| Método e Rota | Query / Body | Retorno |
| --- | --- | --- |
| `GET /api/employees` | Query: `search`, `department`, `activeOnly=true` | `200` `Employee[]` |
| `GET /api/employees/:id` | — | `200` `Employee` / `404` |
| `POST /api/employees` | `createEmployeeSchema` | `201` `Employee` / `409 DUPLICATE_EMAIL` |
| `PUT /api/employees/:id` | `updateEmployeeSchema` | `200` `Employee` / `404` |
| `DELETE /api/employees/:id` | — | `204` / `404` / `409 REFERENTIAL_CONFLICT` |

### Ciclos (`src/server/routes/cycles.ts`)

| Método e Rota | Body | Retorno |
| --- | --- | --- |
| `GET /api/cycles` | — | `200` `Cycle[]` |
| `GET /api/cycles/:id` | — | `200` `Cycle` / `404` |
| `POST /api/cycles` | `createCycleSchema` | `201` `Cycle` |
| `PUT /api/cycles/:id` | `updateCycleSchema` | `200` `Cycle` / `404` |
| `DELETE /api/cycles/:id` | — | `204` / `404` / `409 REFERENTIAL_CONFLICT` |

### PDIs, Objetivos, Ações, Check-ins e Exportação (`src/server/routes/pdis.ts`)

| Método e Rota | Query / Body | Retorno |
| --- | --- | --- |
| `GET /api/pdis` | Query: `search`, `cycleId`, `department`, `status`, `planType`, `excludePip=true`, `overdueOnly=true`, `employeeId`, `managerName` | `200` `PdiSummary[]` |
| `GET /api/export/pdis.csv` | Mesmos filtros de `GET /api/pdis` | `200` CSV `carteira-pdis.csv` |
| `GET /api/pdis/:id` | — | `200` `PdiDetail` / `404` |
| `GET /api/pdis/:id/export/csv` | — | `200` CSV `pdi-<id>-<slug>.csv` / `404` |
| `POST /api/pdis` | `createPdiSchema` | `201` `PdiDetail` |
| `PUT /api/pdis/:id` | `updatePdiSchema` | `200` `PdiDetail` / `404` |
| `POST /api/pdis/:id/acknowledge` | `acknowledgePdiSchema` | `200` `PdiDetail` (registra ciência formal de colaborador ou gestor) |
| `POST /api/pdis/:id/carry-over` | `carryOverPdiSchema` | `201` `PdiDetail` / `400 NO_PENDING_ACTIONS_TO_CARRY_OVER` |
| `DELETE /api/pdis/:id` | — | `204` / `404` |
| `POST /api/pdis/:pdiId/objectives` | `createObjectiveSchema` | `201` `PdiObjectiveWithActions` / `404` / `409 PDI_LOCKED_FOR_REVIEW` |
| `PUT /api/objectives/:id` | `updateObjectiveSchema` | `200` `PdiObjectiveWithActions` / `404` / `409` |
| `DELETE /api/objectives/:id` | — | `204` / `404` / `409` |
| `POST /api/objectives/:objectiveId/actions` | `createActionSchema` | `201` `PdiAction` / `404` / `409` |
| `PUT /api/actions/:id` | `updateActionSchema` | `200` `PdiAction` / `404` / `409` |
| `PATCH /api/actions/:id` | `updateActionSchema` | `200` `PdiAction` / `404` / `409` |
| `DELETE /api/actions/:id` | — | `204` / `404` / `409` |
| `POST /api/pdis/:pdiId/checkins` | `createCheckinSchema` | `201` `PdiCheckin` / `404` / `409` |
| `DELETE /api/checkins/:id` | — | `204` / `404` / `409` |

### Workflow de Aprovação (`src/server/routes/workflow.ts`)

Todos recebem `workflowTransitionSchema` (`{ actorName, actorRole, comment? }`) e retornam `200 { pdi: PdiDetail, warnings: string[] }`.

| Método e Rota | Perfis permitidos | Transição |
| --- | --- | --- |
| `POST /api/pdis/:id/workflow/submit` | `employee`, `hr` | `draft` ou `returned` -> `submitted` (notifica gestor) |
| `POST /api/pdis/:id/workflow/approve` | `manager`, `hr` | `submitted` -> `active` (notifica colaborador) |
| `POST /api/pdis/:id/workflow/return` | `manager`, `hr` | `submitted` -> `returned` (exige `comment` >= 3 chars; notifica colaborador) |
| `POST /api/pdis/:id/workflow/reopen` | `hr` | Qualquer status != `draft` -> `draft` |

### Trilhas, Cargos, Competências e Lacunas (`src/server/routes/catalog.ts`)

| Método e Rota | Query / Body | Retorno |
| --- | --- | --- |
| `GET /api/tracks` | — | `200` `CareerTrack[]` |
| `POST /api/tracks` | `createCareerTrackSchema` | `201` `CareerTrack` |
| `PUT /api/tracks/:id` | `updateCareerTrackSchema` | `200` `CareerTrack` / `404` |
| `DELETE /api/tracks/:id` | — | `204` / `404` |
| `GET /api/positions` | — | `200` `JobPosition[]` |
| `POST /api/positions` | `createJobPositionSchema` | `201` `JobPosition` |
| `PUT /api/positions/:id` | `updateJobPositionSchema` | `200` `JobPosition` / `404` |
| `DELETE /api/positions/:id` | — | `204` / `404` |
| `PUT /api/positions/:id/competencies` | `setPositionCompetenciesSchema` | `200` `JobPosition` / `404` |
| `GET /api/competencies` | — | `200` `Competency[]` |
| `POST /api/competencies` | `createCompetencySchema` | `201` `Competency` |
| `PUT /api/competencies/:id` | `updateCompetencySchema` | `200` `Competency` / `404` |
| `DELETE /api/competencies/:id` | — | `204` / `404` |
| `GET /api/employees/:id/assessments` | — | `200` `EmployeeGapProfile` / `404` |
| `GET /api/employees/:id/gaps` | — | `200` `EmployeeGapProfile` / `404` |
| `PUT /api/employees/:id/assessments/self` | `saveAssessmentLevelSchema` | `200` `EmployeeGapProfile` / `404` |
| `PUT /api/employees/:id/assessments/manager` | `saveAssessmentLevelSchema` | `200` `EmployeeGapProfile` / `404` |
| `DELETE /api/employees/:id/assessments/:competencyId` | Query: `scope` (`self` \| `manager` \| `all`, padrão `all`) | `200` `EmployeeGapProfile` / `404` |
| `GET /api/gaps/departments` | Query: `department` | `200` `DepartmentGapSummary[]` |

### Simulador de Carreira e Recomendações 70-20-10 (`src/server/routes/careerPath.ts`)

| Método e Rota | Query / Body | Retorno |
| --- | --- | --- |
| `GET /api/employees/:id/career-options` | — | `200 CareerTargetOption[]` / `404 EMPLOYEE_NOT_FOUND` |
| `GET /api/employees/:id/career-simulation` | Query: `targetPositionId` (obrigatório), `cycleId` (opcional) | `200 CareerSimulationResponse` / `400` / `404` |
| `POST /api/employees/:id/career-simulation/generate-pdi` | `generatePdiFromCareerPathSchema` | `201 PdiDetail` (rascunho 70-20-10 gerado automaticamente) |
| `GET /api/employees/:id/recommendations` | Query: `targetPositionId`, `cycleId` | `200 EmployeeRecommendationBundle` |
| `GET /api/pdis/:id/recommendations` | — | `200 PdiRecommendationBundle` / `404 PDI_NOT_FOUND` |

### Desempenho 9-Box, Calibração, Sucessão e Retenção (`src/server/routes/talent.ts`)

| Método e Rota | Query / Body | Retorno |
| --- | --- | --- |
| `GET /api/performance-reviews` | Query: `cycleId`, `department`, `employeeId`, `calibrationStatus`, `releasedOnly=true` | `200` `PerformanceReview[]` |
| `GET /api/performance-reviews/calibration-summary` | Query: `cycleId`, `department` | `200` `NineBoxDistributionSummary` |
| `POST /api/performance-reviews/release-cycle` | `releaseCycleCalibrationSchema` | `200 { releasedCount: number }` |
| `POST /api/performance-reviews` | `upsertPerformanceReviewSchema` | `201` `PerformanceReview` / `409 REVIEW_LOCKED_FOR_CALIBRATION` |
| `GET /api/performance-reviews/:id/calibration-events` | — | `200` `CalibrationEvent[]` |
| `POST /api/performance-reviews/:id/calibrate` | `calibrateReviewSchema` | `200` `PerformanceReview` / `400 JUSTIFICATION_REQUIRED` / `409 INVALID_CALIBRATION_TRANSITION` |
| `DELETE /api/performance-reviews/:id` | — | `204` / `404` |
| `GET /api/succession` | — | `200` `CriticalPositionSuccession[]` (inclui `benchStrength`, `coverageAlert` e riscos dos ocupantes) |
| `POST /api/succession/candidates` | `createSuccessionCandidateSchema` | `201` `SuccessionCandidate` |
| `PUT /api/succession/candidates/:id` | `updateSuccessionCandidateSchema` | `200` `SuccessionCandidate` / `404` |
| `POST /api/succession/candidates/:id/generate-pdi` | `generateSuccessionPdiSchema` | `201 { candidate: SuccessionCandidate, pdi: PdiDetail }` |
| `DELETE /api/succession/candidates/:id` | — | `204` / `404` |
| `GET /api/retention-risks` | Query: `department`, `alertLevel` | `200` `EmployeeRetentionRisk[]` |
| `PUT /api/employees/:id/retention-risk` | `upsertRetentionRiskSchema` | `200` `EmployeeRetentionRisk` / `404 EMPLOYEE_NOT_FOUND` |
| `DELETE /api/employees/:id/retention-risk` | — | `204` / `404 RETENTION_RISK_NOT_FOUND` |

### Treinamentos, Orçamento e Mentoria (`src/server/routes/learning.ts`)

| Método e Rota | Query / Body | Retorno |
| --- | --- | --- |
| `GET /api/trainings` | Query: `activeOnly=true` | `200` `Training[]` |
| `POST /api/trainings` | `createTrainingSchema` | `201` `Training` |
| `PUT /api/trainings/:id` | `updateTrainingSchema` | `200` `Training` / `404` |
| `DELETE /api/trainings/:id` | — | `204` / `404` |
| `GET /api/budgets` | Query: `cycleId` | `200` `DepartmentBudgetSummary[]` |
| `PUT /api/budgets` | `upsertDepartmentBudgetSchema` | `200` `DepartmentBudgetSummary` / `404 CYCLE_NOT_FOUND` |
| `DELETE /api/budgets` | Query: `cycleId` (obrigatório), `department` (obrigatório) | `204` / `400` / `404 BUDGET_NOT_FOUND` |
| `GET /api/mentors` | — | `200` `MentorProfile[]` |

### Evolução Longitudinal e OKRs (`src/server/routes/growth.ts`)

| Método e Rota | Query / Body | Retorno |
| --- | --- | --- |
| `GET /api/employees/:id/competency-evolution` | — | `200` `EmployeeCompetencyEvolution` / `404 EMPLOYEE_NOT_FOUND` |
| `GET /api/okrs` | Query: `cycleId`, `department` | `200` `StrategicOkr[]` |
| `POST /api/okrs` | `createStrategicOkrSchema` | `201` `StrategicOkr` |
| `PUT /api/okrs/:id` | `updateStrategicOkrSchema` | `200` `StrategicOkr` / `404` |
| `DELETE /api/okrs/:id` | — | `204` / `404` |

### Feedback Moderno 180°, Pull Feedback e Motor Feedback → PDI (`src/server/routes/feedbacks.ts`)

| Método e Rota | Query / Body | Retorno |
| --- | --- | --- |
| `GET /api/feedbacks/analytics` | Query: `cycleId`, `department` | `200` `FeedbackAnalytics` |
| `GET /api/feedbacks` | Query: `employeeId`, `department`, `kind`, `framework`, `visibility`, `cycleId`, `viewerRole`, `pendingPdiOnly`, `authorName` | `200` `ContinuousFeedback[]` |
| `POST /api/feedbacks` | `createContinuousFeedbackSchema` | `201` `ContinuousFeedback` |
| `PUT /api/feedbacks/:id` | `updateContinuousFeedbackSchema` | `200` `ContinuousFeedback` / `404` |
| `POST /api/feedbacks/:id/publish` | `publishFeedbackSchema` | `200` `ContinuousFeedback` |
| `POST /api/feedbacks/:id/respond` | `respondFeedbackSchema` | `200` `ContinuousFeedback` / `409 FEEDBACK_NOT_SHARED` |
| `POST /api/feedbacks/:id/convert-to-objective` | `convertFeedbackToObjectiveSchema` (`okrId`, `autoGenerate702010`) | `201 { feedback, objective }` |
| `POST /api/feedbacks/generate-pdi` | `generatePdiFromFeedbacksSchema` | `201` `PdiDetail` / `400 FEEDBACK_EMPLOYEE_MISMATCH` / `409 FEEDBACK_DRAFT_CANNOT_GENERATE_PDI` |
| `DELETE /api/feedbacks/:id` | — | `204` / `404` |
| `GET /api/feedback-requests` | Query: `employeeId`, `status`, `responderRole` | `200` `FeedbackRequest[]` |
| `POST /api/feedback-requests` | `createFeedbackRequestSchema` | `201` `FeedbackRequest` |
| `POST /api/feedback-requests/:id/decline` | `declineFeedbackRequestSchema` | `200` `FeedbackRequest` / `409 FEEDBACK_REQUEST_ALREADY_FULFILLED` |
| `DELETE /api/feedback-requests/:id` | — | `204` / `404` |
| `GET /api/pdis/:pdiId/origin-feedbacks` | — | `200` `FeedbackPdiOriginItem[]` |

### Alçadas de Treinamento e Eficácia Kirkpatrick (`src/server/routes/trainingGovernance.ts`)

| Método e Rota | Query / Body | Retorno |
| --- | --- | --- |
| `GET /api/training-requests` | Query: `cycleId`, `employeeId`, `department`, `status` | `200` `TrainingRequest[]` |
| `POST /api/training-requests` | `createTrainingRequestSchema` | `201` `TrainingRequest` |
| `POST /api/training-requests/:id/decide` | `decideTrainingRequestSchema` | `200` `TrainingRequest` / `409 INVALID_TRAINING_REQUEST_TRANSITION` |
| `DELETE /api/training-requests/:id` | — | `204` / `404` |
| `GET /api/training-evaluations` | Query: `trainingId`, `employeeId` | `200` `TrainingEvaluation[]` |
| `GET /api/training-evaluations/summary` | — | `200` `TrainingEffectivenessSummary[]` |
| `POST /api/training-evaluations` | `createTrainingEvaluationSchema` | `201` `TrainingEvaluation` |
| `PUT /api/training-evaluations/:id/application` | `evaluateTrainingApplicationSchema` | `200` `TrainingEvaluation` / `404` |

### Evidências (`src/server/routes/evidences.ts`)

| Método e Rota | Body | Retorno |
| --- | --- | --- |
| `GET /api/actions/:actionId/evidences` | — | `200` `ActionEvidence[]` |
| `POST /api/actions/:actionId/evidences/link` | `createLinkEvidenceSchema` | `201` `ActionEvidence` / `404 ACTION_NOT_FOUND` |
| `POST /api/actions/:actionId/evidences/file` | `createFileEvidenceSchema` (Base64, limite `8mb`) | `201` `ActionEvidence` / `400` / `404` |
| `GET /api/evidences/:id/download` | — | `200` stream binário do arquivo / `404` |
| `PUT /api/evidences/:id` | `updateEvidenceSchema` | `200` `ActionEvidence` / `400` / `404` |
| `DELETE /api/evidences/:id` | — | `204` / `404` |

### Notificações e Outbox (`src/server/routes/notifications.ts`)

| Método e Rota | Query / Body | Retorno |
| --- | --- | --- |
| `GET /api/notifications` | Query: `role`, `recipientName`, `unreadOnly=true` | `200` `NotificationItem[]` |
| `POST /api/notifications/:id/read` | — | `200` `NotificationItem` / `404` |
| `POST /api/notifications/read-all` | Query ou Body: `role`, `recipientName` | `200 { markedRead: number }` |
| `POST /api/notifications/sweep` | — | `200 { createdCount: number, checkedAt: string }` |
| `GET /api/outbox` | — | `200` `EmailOutboxItem[]` |

### Templates de PDI (`src/server/routes/templates.ts`)

| Método e Rota | Body | Retorno |
| --- | --- | --- |
| `GET /api/templates` | — | `200` `PdiTemplate[]` |
| `POST /api/templates` | `createPdiTemplateSchema` | `201` `PdiTemplate` |
| `POST /api/templates/from-pdi/:pdiId` | `createTemplateFromPdiSchema` | `201` `PdiTemplate` / `404 PDI_NOT_FOUND` |
| `PUT /api/templates/:id` | `updatePdiTemplateSchema` | `200` `PdiTemplate` / `404` |
| `DELETE /api/templates/:id` | — | `204` / `404` |
| `POST /api/templates/:id/instantiate` | `instantiateTemplateSchema` | `201` `PdiDetail` / `404 TEMPLATE_NOT_FOUND` |

### Relatórios Executivos (`src/server/routes/reports.ts`)

| Método e Rota | Query Params | Retorno |
| --- | --- | --- |
| `GET /api/reports/executive` | `cycleId` | `200` `ExecutiveReportData` |
| `GET /api/reports/executive.csv` | `cycleId` | `200` CSV `relatorio-executivo-pdi.csv` |

### Mentoria Estruturada, Compliance, Operações em Lote e Auditoria (`src/server/routes/enterpriseOps.ts`)

| Método e Rota | Query / Body | Retorno |
| --- | --- | --- |
| `GET /api/mentorship/requests` | Query: `mentorEmployeeId`, `menteeEmployeeId`, `status` | `200` `MentorshipRequest[]` |
| `POST /api/mentorship/requests` | `createMentorshipRequestSchema` | `201` `MentorshipRequest` |
| `POST /api/mentorship/requests/:id/decide` | `decideMentorshipRequestSchema` | `200` `MentorshipRequest` / `409 MENTOR_CAPACITY_REACHED` |
| `GET /api/mentorship/requests/:id/sessions` | — | `200` `MentorshipSession[]` |
| `POST /api/mentorship/requests/:id/sessions` | `createMentorshipSessionSchema` | `201` `MentorshipSession` |
| `DELETE /api/mentorship/sessions/:id` | — | `204` / `404` |
| `GET /api/compliance/overview` | — | `200` `ComplianceOverview` |
| `GET /api/compliance/requirements` | Query: `activeOnly=true` | `200` `ComplianceRequirement[]` |
| `POST /api/compliance/requirements` | `createComplianceRequirementSchema` | `201` `ComplianceRequirement` |
| `PUT /api/compliance/requirements/:id` | `updateComplianceRequirementSchema` | `200` `ComplianceRequirement` / `404` |
| `DELETE /api/compliance/requirements/:id` | — | `204` / `404` |
| `GET /api/compliance/certifications` | Query: `employeeId`, `requirementId`, `department`, `status` | `200` `EmployeeCertification[]` |
| `PUT /api/compliance/certifications` | `upsertEmployeeCertificationSchema` | `200` `EmployeeCertification` |
| `DELETE /api/compliance/certifications/:id` | — | `204` / `404` |
| `POST /api/operations/employees/import-csv` | `importEmployeesCsvSchema` | `201` `CsvImportResult` |
| `POST /api/operations/templates/:id/bulk-assign` | `bulkAssignTemplateSchema` | `201` `BulkAssignTemplateResult` |
| `GET /api/audit-logs` | Query: `entityType`, `search`, `limit` | `200` `GlobalAuditLog[]` |

---

### Jornada Autoral, Wizard SMART e Co-criação (`v7` — `src/server/routes/pdiCollab.ts`, `src/server/routes/employeeJourney.ts`)

| Método e Rota | Query / Body | Retorno |
| --- | --- | --- |
| `POST /api/pdis/wizard` | `pdiWizardCreateSchema` | `201 { pdi: PdiDetail, warnings: string[] }` |
| `GET /api/pdis/:pdiId/comments` | — | `200 PdiComment[]` |
| `POST /api/pdis/:pdiId/comments` | `createPdiCommentSchema` | `201 PdiComment` |
| `POST /api/pdi-comments/:id/decide` | `decidePdiCommentSchema` | `200 PdiComment` |
| `DELETE /api/pdi-comments/:id` | — | `204` |
| `GET /api/pdis/:pdiId/versions` | — | `200 PdiVersion[]` |
| `GET /api/pdis/:pdiId/versions/diff` | Query: `fromVersion`, `toVersion` | `200 PdiVersionDiffResult` |
| `GET /api/pdis/:pdiId/support-commitments` | — | `200 PdiSupportCommitment[]` |
| `POST /api/pdis/:pdiId/support-commitments` | `createSupportCommitmentSchema` | `201 PdiSupportCommitment` |
| `PUT /api/support-commitments/:id` | `updateSupportCommitmentSchema` | `200 PdiSupportCommitment` |
| `DELETE /api/support-commitments/:id` | — | `204` |
| `GET /api/pdis/:pdiId/change-requests` | — | `200 PdiChangeRequest[]` |
| `POST /api/pdis/:pdiId/change-requests` | `createChangeRequestSchema` | `201 PdiChangeRequest` |
| `POST /api/change-requests/:id/decide` | `decideChangeRequestSchema` | `200 PdiChangeRequest` |
| `GET /api/employees/:id/journey` | — | `200 EmployeeJourneyOverview` |
| `GET/POST /api/backlog`, `PUT/DELETE /api/backlog/:id` | `createBacklogItemSchema` / `updateBacklogItemSchema` | `DevelopmentBacklogItem` |
| `GET/POST /api/reflections`, `PUT/DELETE /api/reflections/:id` | `createReflectionEntrySchema` / `updateReflectionEntrySchema` | `ReflectionEntry` |
| `GET/POST /api/pulses` | `createPulseCheckinSchema` | `201 { pulse, trendStatus, alertTriggered }` |
| `GET/POST /api/one-on-ones`, `PUT/DELETE /api/one-on-ones/:id` | `createOneOnOneSchema` / `updateOneOnOneSchema` | `OneOnOneMeeting` |
| `GET /api/one-on-ones/:id/ics` | — | `200 text/calendar` |
| `POST /api/one-on-ones/:id/agenda-items`, `PUT/DELETE /api/one-on-ones/agenda-items/:id` | `createAgendaItemSchema` / `updateAgendaItemSchema` | `OneOnOneAgendaItem` |
| `POST /api/one-on-ones/agenda-items/:id/convert-to-action` | `convertAgendaItemToActionSchema` | `201 { agendaItem, action }` |

### Ecossistema: Marketplace 70%, Kudos, IA Governada, Integrações e Analytics Autoral (`v7` — `src/server/routes/ecosystem.ts`, `src/server/routes/reports.ts`)

| Método e Rota | Query / Body | Retorno |
| --- | --- | --- |
| `GET/POST /api/opportunities`, `PUT/DELETE /api/opportunities/:id` | Query `employeeId` calcula `matchScore` | `InternalOpportunity` |
| `POST /api/opportunities/:id/apply`, `GET /api/opportunity-applications` | `applyOpportunitySchema` | `OpportunityApplication` |
| `POST /api/opportunity-applications/:id/decide`, `POST /api/opportunity-applications/:id/add-to-pdi` | `decideApplicationSchema` / `addApplicationToPdiSchema` | `OpportunityApplication` / `{ application, action }` |
| `GET/POST /api/kudos`, `POST /api/kudos/:id/react`, `DELETE /api/kudos/:id` | `createKudosPostSchema` / `toggleKudosReactionSchema` | `KudosPost` |
| `GET /api/ai/interactions` | Query: `limit` | `200 AiInteractionLog[]` |
| `POST /api/ai/refine-smart`, `/summarize-feedbacks`, `/suggest-one-on-one-agenda`, `/rewrite-feedback` | `optIn: true` + dados (mascaramento PII automático) | Resultado IA + `piiRedactionsCount` |
| `GET /api/integrations`, `PUT /api/integrations/:provider`, `POST /api/integrations/:provider/test`, `GET /api/integrations/events` | `updateIntegrationConfigSchema` / `testIntegrationSchema` | `IntegrationConfig` / `IntegrationEventLog` |
| `POST /api/integrations/lms-sync` | `lmsSyncSchema` | `200 LmsSyncResult` |
| `GET /api/mentorship/sessions/:id/ics` | — | `200 text/calendar` |
| `GET /api/reports/employee-driven-analytics` | Query: `cycleId` | `200 EmployeeDrivenAnalytics` |

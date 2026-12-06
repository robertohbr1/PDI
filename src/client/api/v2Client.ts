import type {
  CreateCareerTrackInput,
  CreateCompetencyInput,
  CreateJobPositionInput,
  CreateSuccessionCandidateInput,
  SaveAssessmentLevelInput,
  SetPositionCompetenciesInput,
  UpdateCareerTrackInput,
  UpdateCompetencyInput,
  UpdateJobPositionInput,
  UpdateSuccessionCandidateInput,
  UpsertPerformanceReviewInput,
} from '../../shared/catalogSchemas.js';
import type {
  CareerTrack,
  Competency,
  CriticalPositionSuccession,
  DepartmentGapSummary,
  EmployeeGapProfile,
  JobPosition,
  PerformanceReview,
  SuccessionCandidate,
} from '../../shared/catalogTypes.js';
import type {
  CreatePdiTemplateInput,
  CreateTemplateFromPdiInput,
  InstantiateTemplateInput,
  UpdatePdiTemplateInput,
} from '../../shared/engagementSchemas.js';
import type {
  EmailOutboxItem,
  ExecutiveReportData,
  NotificationItem,
  PdiTemplate,
} from '../../shared/engagementTypes.js';
import type { CalibrationStatus } from '../../shared/talentGovernanceTypes.js';
import type {
  CreateFileEvidenceInput,
  CreateLinkEvidenceInput,
  CreateTrainingInput,
  UpdateEvidenceInput,
  UpdateTrainingInput,
  UpsertDepartmentBudgetInput,
} from '../../shared/learningSchemas.js';
import type {
  ActionEvidence,
  DepartmentBudgetSummary,
  MentorProfile,
  Training,
} from '../../shared/learningTypes.js';
import type { WorkflowTransitionInput } from '../../shared/schemas.js';
import type { PdiDetail, PersonaRole } from '../../shared/types.js';
import { requestJson, toQueryString } from './client.js';

export const v2Client = {
  // Workflow
  submitPdi(
    id: number,
    input: WorkflowTransitionInput,
  ): Promise<{ pdi: PdiDetail; warnings: string[] }> {
    return requestJson(`/api/pdis/${id}/workflow/submit`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  approvePdi(
    id: number,
    input: WorkflowTransitionInput,
  ): Promise<{ pdi: PdiDetail; warnings: string[] }> {
    return requestJson(`/api/pdis/${id}/workflow/approve`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  returnPdi(
    id: number,
    input: WorkflowTransitionInput,
  ): Promise<{ pdi: PdiDetail; warnings: string[] }> {
    return requestJson(`/api/pdis/${id}/workflow/return`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  reopenPdi(
    id: number,
    input: WorkflowTransitionInput,
  ): Promise<{ pdi: PdiDetail; warnings: string[] }> {
    return requestJson(`/api/pdis/${id}/workflow/reopen`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  // Trilhas, Cargos e Competências
  listTracks(): Promise<CareerTrack[]> {
    return requestJson('/api/tracks');
  },
  createTrack(input: CreateCareerTrackInput): Promise<CareerTrack> {
    return requestJson('/api/tracks', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateTrack(id: number, input: UpdateCareerTrackInput): Promise<CareerTrack> {
    return requestJson(`/api/tracks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  deleteTrack(id: number): Promise<void> {
    return requestJson(`/api/tracks/${id}`, { method: 'DELETE' });
  },

  listPositions(): Promise<JobPosition[]> {
    return requestJson('/api/positions');
  },
  createPosition(input: CreateJobPositionInput): Promise<JobPosition> {
    return requestJson('/api/positions', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updatePosition(id: number, input: UpdateJobPositionInput): Promise<JobPosition> {
    return requestJson(`/api/positions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  deletePosition(id: number): Promise<void> {
    return requestJson(`/api/positions/${id}`, { method: 'DELETE' });
  },
  setPositionCompetencies(
    positionId: number,
    input: SetPositionCompetenciesInput,
  ): Promise<JobPosition> {
    return requestJson(`/api/positions/${positionId}/competencies`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  listCompetencies(): Promise<Competency[]> {
    return requestJson('/api/competencies');
  },
  createCompetency(input: CreateCompetencyInput): Promise<Competency> {
    return requestJson('/api/competencies', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateCompetency(id: number, input: UpdateCompetencyInput): Promise<Competency> {
    return requestJson(`/api/competencies/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  deleteCompetency(id: number): Promise<void> {
    return requestJson(`/api/competencies/${id}`, { method: 'DELETE' });
  },

  // Avaliações e Lacunas
  getEmployeeGaps(employeeId: number): Promise<EmployeeGapProfile> {
    return requestJson(`/api/employees/${employeeId}/gaps`);
  },
  saveSelfAssessment(
    employeeId: number,
    input: SaveAssessmentLevelInput,
  ): Promise<EmployeeGapProfile> {
    return requestJson(`/api/employees/${employeeId}/assessments/self`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  saveManagerAssessment(
    employeeId: number,
    input: SaveAssessmentLevelInput,
  ): Promise<EmployeeGapProfile> {
    return requestJson(`/api/employees/${employeeId}/assessments/manager`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  clearAssessment(
    employeeId: number,
    competencyId: number,
    scope: 'self' | 'manager' | 'all' = 'all',
  ): Promise<EmployeeGapProfile> {
    return requestJson(
      `/api/employees/${employeeId}/assessments/${competencyId}${toQueryString({ scope })}`,
      { method: 'DELETE' },
    );
  },
  getDepartmentGapMap(department?: string): Promise<DepartmentGapSummary[]> {
    return requestJson(`/api/gaps/departments${toQueryString({ department })}`);
  },

  // 9-Box e Sucessão
  listPerformanceReviews(filters?: {
    cycleId?: number;
    department?: string;
    employeeId?: number;
    calibrationStatus?: CalibrationStatus;
    releasedOnly?: boolean;
  }): Promise<PerformanceReview[]> {
    return requestJson(
      `/api/performance-reviews${toQueryString({
        cycleId: filters?.cycleId,
        department: filters?.department,
        employeeId: filters?.employeeId,
        calibrationStatus: filters?.calibrationStatus,
        releasedOnly: filters?.releasedOnly ? 'true' : undefined,
      })}`,
    );
  },
  upsertPerformanceReview(
    input: UpsertPerformanceReviewInput,
  ): Promise<PerformanceReview> {
    return requestJson('/api/performance-reviews', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  deletePerformanceReview(id: number): Promise<void> {
    return requestJson(`/api/performance-reviews/${id}`, { method: 'DELETE' });
  },

  listSuccession(): Promise<CriticalPositionSuccession[]> {
    return requestJson('/api/succession');
  },
  addSuccessionCandidate(
    input: CreateSuccessionCandidateInput,
  ): Promise<SuccessionCandidate> {
    return requestJson('/api/succession/candidates', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateSuccessionCandidate(
    id: number,
    input: UpdateSuccessionCandidateInput,
  ): Promise<SuccessionCandidate> {
    return requestJson(`/api/succession/candidates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  deleteSuccessionCandidate(id: number): Promise<void> {
    return requestJson(`/api/succession/candidates/${id}`, { method: 'DELETE' });
  },

  // Treinamentos, Orçamento e Mentoria
  listTrainings(activeOnly = false): Promise<Training[]> {
    return requestJson(`/api/trainings${toQueryString({ activeOnly })}`);
  },
  createTraining(input: CreateTrainingInput): Promise<Training> {
    return requestJson('/api/trainings', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateTraining(id: number, input: UpdateTrainingInput): Promise<Training> {
    return requestJson(`/api/trainings/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  deleteTraining(id: number): Promise<void> {
    return requestJson(`/api/trainings/${id}`, { method: 'DELETE' });
  },

  listBudgets(cycleId?: number): Promise<DepartmentBudgetSummary[]> {
    return requestJson(`/api/budgets${toQueryString({ cycleId })}`);
  },
  upsertBudget(
    input: UpsertDepartmentBudgetInput,
  ): Promise<DepartmentBudgetSummary> {
    return requestJson('/api/budgets', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  deleteBudget(cycleId: number, department: string): Promise<void> {
    return requestJson(
      `/api/budgets${toQueryString({ cycleId, department })}`,
      { method: 'DELETE' },
    );
  },

  listMentors(): Promise<MentorProfile[]> {
    return requestJson('/api/mentors');
  },

  // Evidências
  addLinkEvidence(
    actionId: number,
    input: CreateLinkEvidenceInput,
  ): Promise<ActionEvidence> {
    return requestJson(`/api/actions/${actionId}/evidences/link`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  addFileEvidence(
    actionId: number,
    input: CreateFileEvidenceInput,
  ): Promise<ActionEvidence> {
    return requestJson(`/api/actions/${actionId}/evidences/file`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateEvidence(id: number, input: UpdateEvidenceInput): Promise<ActionEvidence> {
    return requestJson(`/api/evidences/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  deleteEvidence(id: number): Promise<void> {
    return requestJson(`/api/evidences/${id}`, { method: 'DELETE' });
  },
  getEvidenceDownloadUrl(id: number): string {
    return `/api/evidences/${id}/download`;
  },

  // Notificações & Outbox
  listNotifications(filters?: {
    role?: PersonaRole;
    recipientName?: string;
    unreadOnly?: boolean;
  }): Promise<NotificationItem[]> {
    return requestJson(
      `/api/notifications${toQueryString({
        role: filters?.role,
        recipientName: filters?.recipientName,
        unreadOnly: filters?.unreadOnly,
      })}`,
    );
  },
  markNotificationRead(id: number): Promise<NotificationItem> {
    return requestJson(`/api/notifications/${id}/read`, { method: 'POST' });
  },
  markAllNotificationsRead(filters?: {
    role?: PersonaRole;
    recipientName?: string;
  }): Promise<{ markedRead: number }> {
    return requestJson(
      `/api/notifications/read-all${toQueryString({
        role: filters?.role,
        recipientName: filters?.recipientName,
      })}`,
      { method: 'POST' },
    );
  },
  runNotificationSweep(): Promise<{ createdCount: number; checkedAt: string }> {
    return requestJson('/api/notifications/sweep', { method: 'POST' });
  },
  listOutbox(): Promise<EmailOutboxItem[]> {
    return requestJson('/api/outbox');
  },

  // Templates
  listTemplates(): Promise<PdiTemplate[]> {
    return requestJson('/api/templates');
  },
  createTemplate(input: CreatePdiTemplateInput): Promise<PdiTemplate> {
    return requestJson('/api/templates', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  createTemplateFromPdi(
    pdiId: number,
    input: CreateTemplateFromPdiInput,
  ): Promise<PdiTemplate> {
    return requestJson(`/api/templates/from-pdi/${pdiId}`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateTemplate(id: number, input: UpdatePdiTemplateInput): Promise<PdiTemplate> {
    return requestJson(`/api/templates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  deleteTemplate(id: number): Promise<void> {
    return requestJson(`/api/templates/${id}`, { method: 'DELETE' });
  },
  instantiateTemplate(
    templateId: number,
    input: InstantiateTemplateInput,
  ): Promise<PdiDetail> {
    return requestJson(`/api/templates/${templateId}/instantiate`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  // Relatórios Executivos
  getExecutiveReport(cycleId?: number): Promise<ExecutiveReportData> {
    return requestJson(`/api/reports/executive${toQueryString({ cycleId })}`);
  },
  getExecutiveReportCsvUrl(cycleId?: number): string {
    return `/api/reports/executive.csv${toQueryString({ cycleId })}`;
  },
};

export function formatCurrencyBr(value: number): string {
  return value.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

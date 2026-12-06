import type {
  BulkAssignTemplateInput,
  CreateComplianceRequirementInput,
  CreateMentorshipRequestInput,
  CreateMentorshipSessionInput,
  DecideMentorshipRequestInput,
  ImportEmployeesCsvInput,
  UpdateComplianceRequirementInput,
  UpsertEmployeeCertificationInput,
} from '../../shared/enterpriseOpsSchemas.js';
import type {
  AuditEntityType,
  BulkAssignTemplateResult,
  CertificationValidityStatus,
  ComplianceOverview,
  ComplianceRequirement,
  CsvImportResult,
  EmployeeCertification,
  GlobalAuditLog,
  MentorshipRequest,
  MentorshipRequestStatus,
  MentorshipSession,
} from '../../shared/enterpriseOpsTypes.js';
import { requestJson, toQueryString } from './client.js';

export const v5Client = {
  // Mentoria estruturada
  listMentorshipRequests(filters?: {
    mentorEmployeeId?: number;
    menteeEmployeeId?: number;
    status?: MentorshipRequestStatus;
  }): Promise<MentorshipRequest[]> {
    return requestJson(
      `/api/mentorship/requests${toQueryString({
        mentorEmployeeId: filters?.mentorEmployeeId,
        menteeEmployeeId: filters?.menteeEmployeeId,
        status: filters?.status,
      })}`,
    );
  },
  createMentorshipRequest(
    input: CreateMentorshipRequestInput,
  ): Promise<MentorshipRequest> {
    return requestJson('/api/mentorship/requests', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  decideMentorshipRequest(
    id: number,
    input: DecideMentorshipRequestInput,
  ): Promise<MentorshipRequest> {
    return requestJson(`/api/mentorship/requests/${id}/decide`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  listMentorshipSessions(requestId: number): Promise<MentorshipSession[]> {
    return requestJson(`/api/mentorship/requests/${requestId}/sessions`);
  },
  addMentorshipSession(
    requestId: number,
    input: CreateMentorshipSessionInput,
  ): Promise<MentorshipSession> {
    return requestJson(`/api/mentorship/requests/${requestId}/sessions`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  deleteMentorshipSession(sessionId: number): Promise<void> {
    return requestJson(`/api/mentorship/sessions/${sessionId}`, {
      method: 'DELETE',
    });
  },

  // Compliance & Certificações
  getComplianceOverview(): Promise<ComplianceOverview> {
    return requestJson('/api/compliance/overview');
  },
  listComplianceRequirements(
    activeOnly = false,
  ): Promise<ComplianceRequirement[]> {
    return requestJson(
      `/api/compliance/requirements${toQueryString({ activeOnly })}`,
    );
  },
  createComplianceRequirement(
    input: CreateComplianceRequirementInput,
  ): Promise<ComplianceRequirement> {
    return requestJson('/api/compliance/requirements', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateComplianceRequirement(
    id: number,
    input: UpdateComplianceRequirementInput,
  ): Promise<ComplianceRequirement> {
    return requestJson(`/api/compliance/requirements/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  deleteComplianceRequirement(id: number): Promise<void> {
    return requestJson(`/api/compliance/requirements/${id}`, {
      method: 'DELETE',
    });
  },
  listCertifications(filters?: {
    employeeId?: number;
    requirementId?: number;
    department?: string;
    status?: CertificationValidityStatus;
  }): Promise<EmployeeCertification[]> {
    return requestJson(
      `/api/compliance/certifications${toQueryString({
        employeeId: filters?.employeeId,
        requirementId: filters?.requirementId,
        department: filters?.department,
        status: filters?.status,
      })}`,
    );
  },
  upsertCertification(
    input: UpsertEmployeeCertificationInput,
  ): Promise<EmployeeCertification> {
    return requestJson('/api/compliance/certifications', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  deleteCertification(id: number): Promise<void> {
    return requestJson(`/api/compliance/certifications/${id}`, {
      method: 'DELETE',
    });
  },

  // Operações em lote & Auditoria
  importEmployeesCsv(input: ImportEmployeesCsvInput): Promise<CsvImportResult> {
    return requestJson('/api/operations/employees/import-csv', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  bulkAssignTemplate(
    templateId: number,
    input: BulkAssignTemplateInput,
  ): Promise<BulkAssignTemplateResult> {
    return requestJson(`/api/operations/templates/${templateId}/bulk-assign`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  listAuditLogs(filters?: {
    entityType?: AuditEntityType;
    search?: string;
    limit?: number;
  }): Promise<GlobalAuditLog[]> {
    return requestJson(
      `/api/audit-logs${toQueryString({
        entityType: filters?.entityType,
        search: filters?.search,
        limit: filters?.limit,
      })}`,
    );
  },
};

import type { PersonaRole } from './types.js';

export type MentorshipRequestStatus =
  | 'pending'
  | 'accepted'
  | 'declined'
  | 'completed';

export const MENTORSHIP_REQUEST_STATUS_LABELS: Record<
  MentorshipRequestStatus,
  string
> = {
  pending: 'Pendente de aceite',
  accepted: 'Ativa',
  declined: 'Recusada',
  completed: 'Concluída',
};

export interface MentorshipRequest {
  id: number;
  mentorEmployeeId: number;
  mentorName: string;
  mentorDepartment: string;
  menteeEmployeeId: number;
  menteeName: string;
  menteeDepartment: string;
  competencyId: number | null;
  competencyName: string | null;
  goal: string;
  status: MentorshipRequestStatus;
  decisionNotes: string;
  sessionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface MentorshipSession {
  id: number;
  requestId: number;
  sessionDate: string;
  durationMinutes: number;
  topics: string;
  actionItems: string;
  recordedBy: string;
  createdAt: string;
}

export type ComplianceCategory =
  | 'regulatory'
  | 'security'
  | 'ethics'
  | 'technical';

export const COMPLIANCE_CATEGORY_LABELS: Record<ComplianceCategory, string> = {
  regulatory: 'Regulatório / NR',
  security: 'Segurança & LGPD',
  ethics: 'Ética & Conduta',
  technical: 'Certificação Técnica',
};

export type CertificationValidityStatus =
  | 'valid'
  | 'expiring_soon'
  | 'expired';

export const CERTIFICATION_STATUS_LABELS: Record<
  CertificationValidityStatus,
  string
> = {
  valid: 'Válida',
  expiring_soon: 'Vencendo em breve',
  expired: 'Vencida',
};

export interface ComplianceRequirement {
  id: number;
  title: string;
  category: ComplianceCategory;
  department: string;
  validityMonths: number;
  mandatory: boolean;
  description: string;
  active: boolean;
  certifiedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeCertification {
  id: number;
  employeeId: number;
  employeeName: string;
  employeeDepartment: string;
  requirementId: number;
  requirementTitle: string;
  requirementCategory: ComplianceCategory;
  completedAt: string;
  expiresAt: string | null;
  validityStatus: CertificationValidityStatus;
  daysToExpiry: number | null;
  credentialCode: string;
  notes: string;
  recordedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ComplianceOverview {
  totalRequirements: number;
  activeEmployees: number;
  totalCertifications: number;
  validCount: number;
  expiringSoonCount: number;
  expiredCount: number;
  complianceRatePercent: number;
}

export type AuditEntityType =
  | 'employee'
  | 'pdi'
  | 'template'
  | 'calibration'
  | 'retention_risk'
  | 'training_request'
  | 'mentorship'
  | 'compliance'
  | 'bulk_operation'
  | 'feedback';

export const AUDIT_ENTITY_LABELS: Record<AuditEntityType, string> = {
  employee: 'Colaborador',
  pdi: 'PDI',
  template: 'Template',
  calibration: 'Calibração 9-Box',
  retention_risk: 'Risco de Retenção',
  training_request: 'Alçada Treinamento',
  mentorship: 'Mentoria',
  compliance: 'Compliance',
  bulk_operation: 'Operação em Lote',
  feedback: 'Feedback Contínuo',
};

export interface GlobalAuditLog {
  id: number;
  entityType: AuditEntityType;
  entityId: number | null;
  action: string;
  actorName: string;
  actorRole: PersonaRole;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface CsvImportResult {
  createdCount: number;
  skippedEmails: string[];
  errors: Array<{ line: number; message: string }>;
  createdEmployeeIds: number[];
}

export interface BulkAssignTemplateResult {
  templateId: number;
  cycleId: number;
  createdCount: number;
  skippedCount: number;
  createdPdiIds: number[];
}

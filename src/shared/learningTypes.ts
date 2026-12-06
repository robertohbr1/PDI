export type TrainingModality = 'online' | 'in_person' | 'hybrid';

export type TrainingOrigin = 'internal' | 'external';

export type EvidenceKind = 'file' | 'link';

export const TRAINING_MODALITY_LABELS: Record<TrainingModality, string> = {
  online: 'Online',
  in_person: 'Presencial',
  hybrid: 'Híbrido',
};

export const TRAINING_ORIGIN_LABELS: Record<TrainingOrigin, string> = {
  internal: 'Academia Interna',
  external: 'Fornecedor Externo',
};

export interface Training {
  id: number;
  title: string;
  provider: string;
  modality: TrainingModality;
  origin: TrainingOrigin;
  workloadHours: number;
  cost: number;
  url: string;
  competencyId: number | null;
  competencyName: string | null;
  description: string;
  active: boolean;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentBudget {
  id: number;
  department: string;
  cycleId: number;
  cycleName: string;
  amount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentBudgetSummary {
  department: string;
  cycleId: number;
  cycleName: string;
  allocatedAmount: number;
  committedAmount: number;
  spentAmount: number;
  remainingAmount: number;
  utilizationPercent: number;
  hasBudgetRecord?: boolean;
}

export interface ActionEvidence {
  id: number;
  actionId: number;
  kind: EvidenceKind;
  title: string;
  url: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  createdAt: string;
}

export interface MentorshipPair {
  actionId: number;
  actionTitle: string;
  actionStatus: string;
  pdiId: number;
  pdiTitle: string;
  menteeId: number;
  menteeName: string;
  menteeDepartment: string;
  dueDate: string;
  progress: number;
}

export interface MentorProfile {
  employeeId: number;
  name: string;
  role: string;
  department: string;
  mentorExpertise: string;
  maxMentees: number;
  acceptedRequestCount: number;
  activeMentorships: MentorshipPair[];
}

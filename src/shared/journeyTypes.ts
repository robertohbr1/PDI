import type { ContinuousFeedback } from './feedbackTypes.js';
import type { PdiVersionDiffResult, PdiVersionSnapshot } from './pdiVersionDiff.js';
import type { JourneyNudge, PulseTrendAnalysis } from './pulseRules.js';
import type { PdiSummary, PersonaRole, PriorityLevel } from './types.js';

export type BacklogSourceType = 'feedback_180' | 'competency_gap' | 'self_reflection';
export type BacklogItemStatus = 'open' | 'converted_to_pdi' | 'archived';

export const BACKLOG_SOURCE_LABELS: Record<BacklogSourceType, string> = {
  feedback_180: 'Feedback 180°',
  competency_gap: 'Lacuna de Competência',
  self_reflection: 'Autorreflexão',
};

export const BACKLOG_STATUS_LABELS: Record<BacklogItemStatus, string> = {
  open: 'Em aberto',
  converted_to_pdi: 'Convertido em PDI',
  archived: 'Arquivado',
};

export interface DevelopmentBacklogItem {
  id: number;
  employeeId: number;
  employeeName: string;
  sourceType: BacklogSourceType;
  feedbackId: number | null;
  competencyId: number | null;
  competencyName: string | null;
  title: string;
  notes: string;
  priority: PriorityLevel;
  status: BacklogItemStatus;
  convertedPdiId: number | null;
  createdAt: string;
  updatedAt: string;
}

export type PdiCommentType = 'comment' | 'suggestion';
export type PdiCommentStatus = 'open' | 'accepted' | 'declined' | 'resolved';

export const PDI_COMMENT_TYPE_LABELS: Record<PdiCommentType, string> = {
  comment: 'Comentário',
  suggestion: 'Sugestão de ajuste',
};

export const PDI_COMMENT_STATUS_LABELS: Record<PdiCommentStatus, string> = {
  open: 'Em aberto',
  accepted: 'Aceita pelo avaliado',
  declined: 'Recusada pelo avaliado',
  resolved: 'Resolvido',
};

export interface PdiComment {
  id: number;
  pdiId: number;
  objectiveId: number | null;
  objectiveTitle: string | null;
  actionId: number | null;
  actionTitle: string | null;
  parentCommentId: number | null;
  authorName: string;
  authorRole: PersonaRole;
  commentType: PdiCommentType;
  content: string;
  suggestedText: string;
  status: PdiCommentStatus;
  decidedBy: string;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PdiVersion {
  id: number;
  pdiId: number;
  versionNumber: number;
  triggerEvent: string;
  actorName: string;
  actorRole: PersonaRole;
  snapshot: PdiVersionSnapshot;
  createdAt: string;
}

export type SupportCommitmentCategory =
  | 'time'
  | 'budget'
  | 'exposure'
  | 'mentoring'
  | 'tools'
  | 'other';

export type SupportCommitmentStatus =
  | 'requested'
  | 'agreed'
  | 'in_progress'
  | 'fulfilled'
  | 'declined';

export const SUPPORT_CATEGORY_LABELS: Record<SupportCommitmentCategory, string> = {
  time: 'Tempo protegido na agenda',
  budget: 'Orçamento / Curso',
  exposure: 'Exposição / Projetos',
  mentoring: 'Mentoria / Coaching',
  tools: 'Ferramentas / Acesso',
  other: 'Outro apoio',
};

export const SUPPORT_STATUS_LABELS: Record<SupportCommitmentStatus, string> = {
  requested: 'Solicitado pelo avaliado',
  agreed: 'Pactuado pelo avaliador',
  in_progress: 'Em execução',
  fulfilled: 'Entregue',
  declined: 'Não viável no ciclo',
};

export interface PdiSupportCommitment {
  id: number;
  pdiId: number;
  category: SupportCommitmentCategory;
  description: string;
  status: SupportCommitmentStatus;
  ownerName: string;
  managerNotes: string;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export type PdiChangeRequestStatus = 'pending' | 'approved' | 'declined';

export const CHANGE_REQUEST_STATUS_LABELS: Record<PdiChangeRequestStatus, string> = {
  pending: 'Aguardando avaliador',
  approved: 'Aprovado (PDI reaberto p/ ajustes)',
  declined: 'Recusado',
};

export interface PdiChangeRequest {
  id: number;
  pdiId: number;
  requestedByEmployeeId: number;
  requestedByName: string;
  reason: string;
  proposedChanges: string;
  status: PdiChangeRequestStatus;
  decisionByName: string;
  decisionNotes: string;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type ReflectionEntryType = 'learning_reflection' | 'brag_achievement';

export const REFLECTION_ENTRY_TYPE_LABELS: Record<ReflectionEntryType, string> = {
  learning_reflection: 'Diário de Aprendizagem',
  brag_achievement: 'Brag Document (Conquista)',
};

export interface ReflectionEntry {
  id: number;
  employeeId: number;
  employeeName: string;
  cycleId: number | null;
  cycleName: string | null;
  pdiActionId: number | null;
  pdiActionTitle: string | null;
  entryType: ReflectionEntryType;
  title: string;
  whatLearned: string;
  howApplied: string;
  impactSummary: string;
  tags: string[];
  entryDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface PulseCheckin {
  id: number;
  employeeId: number;
  employeeName: string;
  pdiId: number | null;
  pdiTitle: string | null;
  weekStart: string;
  moodScore: number;
  confidenceScore: number;
  progressNote: string;
  blockers: string;
  helpNeeded: string;
  createdAt: string;
}

export type OneOnOneStatus = 'scheduled' | 'completed' | 'cancelled';

export const ONE_ON_ONE_STATUS_LABELS: Record<OneOnOneStatus, string> = {
  scheduled: 'Agendado',
  completed: 'Realizado',
  cancelled: 'Cancelado',
};

export interface OneOnOneAgendaItem {
  id: number;
  meetingId: number;
  title: string;
  notes: string;
  proposedByRole: PersonaRole;
  proposedByName: string;
  recurring: boolean;
  completed: boolean;
  convertedActionId: number | null;
  createdAt: string;
}

export interface OneOnOneMeeting {
  id: number;
  employeeId: number;
  employeeName: string;
  managerName: string;
  pdiId: number | null;
  pdiTitle: string | null;
  scheduledAt: string;
  durationMinutes: number;
  status: OneOnOneStatus;
  summaryNotes: string;
  agendaItems: OneOnOneAgendaItem[];
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeJourneyOverview {
  employeeId: number;
  employeeName: string;
  managerName: string;
  activeCycleId: number | null;
  activeCycleName: string | null;
  primaryPdi: PdiSummary | null;
  pendingFeedbacks: ContinuousFeedback[];
  openBacklogItems: DevelopmentBacklogItem[];
  recentPulses: PulseCheckin[];
  pulseTrend: PulseTrendAnalysis;
  upcomingOneOnOnes: OneOnOneMeeting[];
  recentReflections: ReflectionEntry[];
  openSupportCommitments: PdiSupportCommitment[];
  nudges: JourneyNudge[];
}

export interface EmployeeDrivenAnalytics {
  cycleId: number | null;
  cycleName: string;
  totalPdis: number;
  employeeCreatedPdis: number;
  employeeCreatedPercent: number;
  averageApprovalDays: number | null;
  actionCompletionRatePercent: number;
  activeEmployeesCount: number;
  pulseAdoptionPercent: number;
  oneOnOneAdoptionPercent: number;
  reflectionCount: number;
  backlogConvertedPercent: number;
  departmentCorrelation: Array<{
    department: string;
    totalPdis: number;
    employeeCreatedPercent: number;
    averageProgress: number;
    highRetentionRiskCount: number;
    releasedHighPerformersCount: number;
  }>;
}

export type { PdiVersionDiffResult };

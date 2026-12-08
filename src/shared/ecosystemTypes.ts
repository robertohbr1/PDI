import type { PersonaRole } from './types.js';

export type OpportunityKind =
  | 'project'
  | 'shadowing'
  | 'job_rotation'
  | 'gig'
  | 'task_force';

export type OpportunityStatus = 'open' | 'in_progress' | 'closed';
export type ApplicationStatus = 'applied' | 'accepted' | 'declined' | 'completed';

export const OPPORTUNITY_KIND_LABELS: Record<OpportunityKind, string> = {
  project: 'Projeto Transversal',
  shadowing: 'Shadowing (Acompanhamento)',
  job_rotation: 'Job Rotation',
  gig: 'Gig / Missão Curta',
  task_force: 'Força-Tarefa',
};

export const OPPORTUNITY_STATUS_LABELS: Record<OpportunityStatus, string> = {
  open: 'Inscrições abertas',
  in_progress: 'Em andamento',
  closed: 'Encerrada',
};

export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  applied: 'Candidatura enviada',
  accepted: 'Aceita',
  declined: 'Não selecionada',
  completed: 'Concluída',
};

export interface InternalOpportunity {
  id: number;
  title: string;
  description: string;
  kind: OpportunityKind;
  department: string;
  ownerName: string;
  competencyIds: number[];
  competencyNames: string[];
  hoursPerWeek: number;
  durationWeeks: number;
  maxParticipants: number;
  status: OpportunityStatus;
  applicationsCount: number;
  matchScore?: number;
  matchReason?: string;
  matchedCompetencyNames?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface OpportunityApplication {
  id: number;
  opportunityId: number;
  opportunityTitle: string;
  opportunityKind: OpportunityKind;
  employeeId: number;
  employeeName: string;
  employeeDepartment: string;
  motivation: string;
  status: ApplicationStatus;
  decisionNotes: string;
  addedActionId: number | null;
  createdAt: string;
  updatedAt: string;
}

export type KudosReactionType = 'applause' | 'star' | 'heart' | 'rocket';

export const KUDOS_REACTION_LABELS: Record<KudosReactionType, string> = {
  applause: 'Aplausos',
  star: 'Destaque',
  heart: 'Gratidão',
  rocket: 'Impulso',
};

export interface KudosPost {
  id: number;
  fromName: string;
  fromRole: PersonaRole;
  toEmployeeId: number;
  toEmployeeName: string;
  toEmployeeDepartment: string;
  culturalValue: string;
  message: string;
  reactions: Record<KudosReactionType, number>;
  createdAt: string;
}

export type AiFeatureKind =
  | 'refine_smart_goal'
  | 'summarize_feedbacks'
  | 'generate_one_on_one_agenda'
  | 'rewrite_feedback_tone';

export const AI_FEATURE_LABELS: Record<AiFeatureKind, string> = {
  refine_smart_goal: 'Refinamento de Objetivo SMART',
  summarize_feedbacks: 'Resumo Temático de Feedbacks 180°',
  generate_one_on_one_agenda: 'Sugestão de Pauta 1:1',
  rewrite_feedback_tone: 'Reescrita Construtiva e Anti-Viés',
};

export interface AiInteractionLog {
  id: number;
  feature: AiFeatureKind;
  actorName: string;
  actorRole: PersonaRole;
  provider: string;
  piiRedactionsCount: number;
  promptPreview: string;
  responsePreview: string;
  createdAt: string;
}

export interface AiSmartRefineResult {
  improvedTitle: string;
  improvedSuccessIndicator: string;
  rationale: string;
  provider: string;
  piiRedactionsCount: number;
}
export type AiRefineSmartResult = AiSmartRefineResult;

export interface AiFeedbackSummaryResult {
  summary: string;
  strengths: string[];
  developmentThemes: string[];
  suggestedActions702010: string[];
  provider: string;
  piiRedactionsCount: number;
}

export interface AiAgendaSuggestionResult {
  topics: Array<{ title: string; notes: string }>;
  openingPrompt: string;
  provider: string;
  piiRedactionsCount: number;
}

export interface AiRewriteFeedbackResult {
  rewrittenSituation: string;
  rewrittenBehavior: string;
  rewrittenImpact: string;
  rewrittenFeedforward: string;
  improvementsApplied: string[];
  provider: string;
  piiRedactionsCount: number;
}

export type IntegrationProviderKind = 'slack' | 'teams' | 'lms_sync' | 'smtp_email';

export const INTEGRATION_PROVIDER_LABELS: Record<IntegrationProviderKind, string> = {
  slack: 'Slack (Webhooks & Kudos/Check-ins)',
  teams: 'Microsoft Teams (Adaptive Cards)',
  lms_sync: 'LMS Sync (Alura / Udemy / Coursera)',
  smtp_email: 'E-mail Transacional (SMTP / Outbox)',
};

export interface IntegrationConfig {
  id: number;
  provider: IntegrationProviderKind;
  enabled: boolean;
  mode: 'simulated' | 'live';
  webhookUrl: string;
  configJson: string;
  lastTestedAt: string | null;
  updatedAt: string;
}

export interface IntegrationEventLog {
  id: number;
  provider: IntegrationProviderKind;
  eventType: string;
  status: 'delivered' | 'simulated' | 'failed';
  payloadPreview: string;
  responseSummary: string;
  createdAt: string;
}

export interface LmsSyncResult {
  processed: number;
  completedActions: number;
  evidencesCreated: number;
  details: Array<{
    employeeEmail: string;
    trainingTitle: string;
    matchedActionId: number | null;
    status: 'updated' | 'no_matching_action';
  }>;
}

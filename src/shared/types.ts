import type { ActionEvidence } from './learningTypes.js';

export type CycleStatus = 'planned' | 'active' | 'closed';

export type PdiStatus =
  | 'draft'
  | 'submitted'
  | 'returned'
  | 'active'
  | 'completed'
  | 'paused';

export type PdiPlanType =
  | 'career_pdi'
  | 'onboarding_30_60_90'
  | 'succession'
  | 'pip';

export const PDI_PLAN_TYPE_LABELS: Record<PdiPlanType, string> = {
  career_pdi: 'PDI de Carreira',
  onboarding_30_60_90: 'Onboarding 30-60-90',
  succession: 'Plano de Sucessão',
  pip: 'PIP (Recuperação de Performance)',
};

export type PersonaRole = 'employee' | 'manager' | 'hr';

export type WorkflowAction =
  | 'created'
  | 'submitted'
  | 'approved'
  | 'returned'
  | 'reopened';

export type CompetencyCategory =
  | 'technical'
  | 'behavioral'
  | 'leadership'
  | 'business';

export type PriorityLevel = 'low' | 'medium' | 'high';

export type DevelopmentModel = '70_experience' | '20_social' | '10_formal';

export type ActionStatus =
  | 'not_started'
  | 'in_progress'
  | 'completed'
  | 'blocked';

export type CheckinAuthorRole = 'manager' | 'hr' | 'employee';

export type CheckinSentiment = 'on_track' | 'attention' | 'at_risk';

export const CYCLE_STATUS_LABELS: Record<CycleStatus, string> = {
  planned: 'Planejado',
  active: 'Ativo',
  closed: 'Encerrado',
};

export const PDI_STATUS_LABELS: Record<PdiStatus, string> = {
  draft: 'Rascunho',
  submitted: 'Aguardando validação',
  returned: 'Devolvido para ajustes',
  active: 'Em andamento',
  completed: 'Concluído',
  paused: 'Pausado',
};

export const PERSONA_ROLE_LABELS: Record<PersonaRole, string> = {
  employee: 'Colaborador(a)',
  manager: 'Gestor(a)',
  hr: 'RH / People',
};

export const WORKFLOW_ACTION_LABELS: Record<WorkflowAction, string> = {
  created: 'PDI criado',
  submitted: 'Enviado para validação',
  approved: 'Aprovado e pactuado',
  returned: 'Devolvido para ajustes',
  reopened: 'Reaberto pelo RH',
};

export const COMPETENCY_CATEGORY_LABELS: Record<CompetencyCategory, string> = {
  technical: 'Técnica',
  behavioral: 'Comportamental',
  leadership: 'Liderança',
  business: 'Negócio',
};

export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
};

export const DEVELOPMENT_MODEL_LABELS: Record<DevelopmentModel, string> = {
  '70_experience': '70% Prática / Experiência',
  '20_social': '20% Mentoria / Trocas',
  '10_formal': '10% Cursos / Formal',
};

export const DEVELOPMENT_MODEL_SHORT_LABELS: Record<DevelopmentModel, string> = {
  '70_experience': '70% Prática',
  '20_social': '20% Trocas',
  '10_formal': '10% Formal',
};

export const ACTION_STATUS_LABELS: Record<ActionStatus, string> = {
  not_started: 'Não iniciada',
  in_progress: 'Em andamento',
  completed: 'Concluída',
  blocked: 'Bloqueada',
};

export const CHECKIN_AUTHOR_ROLE_LABELS: Record<CheckinAuthorRole, string> = {
  manager: 'Gestor(a)',
  hr: 'RH / People',
  employee: 'Colaborador(a)',
};

export const CHECKIN_SENTIMENT_LABELS: Record<CheckinSentiment, string> = {
  on_track: 'No caminho certo',
  attention: 'Ponto de atenção',
  at_risk: 'Em risco',
};

export interface Employee {
  id: number;
  name: string;
  email: string;
  role: string;
  department: string;
  managerName: string;
  hireDate: string;
  active: boolean;
  positionId: number | null;
  positionName: string | null;
  isMentor: boolean;
  mentorExpertise: string;
  maxMentees: number;
  pdiCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Cycle {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  status: CycleStatus;
  description: string;
  pdiCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Model702010Bucket {
  count: number;
  percent: number;
  targetPercent: number;
}

export interface Model702010Breakdown {
  totalActions: number;
  experience70: Model702010Bucket;
  social20: Model702010Bucket;
  formal10: Model702010Bucket;
  isBalanced: boolean;
  balanceNote: string;
}

export interface PdiAction {
  id: number;
  objectiveId: number;
  title: string;
  description: string;
  model702010: DevelopmentModel;
  dueDate: string;
  status: ActionStatus;
  progress: number;
  evidenceNotes: string;
  trainingId: number | null;
  trainingTitle: string | null;
  mentorEmployeeId: number | null;
  mentorEmployeeName: string | null;
  estimatedCost: number;
  evidences: ActionEvidence[];
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PdiObjectiveWithActions {
  id: number;
  pdiId: number;
  title: string;
  competency: string;
  competencyId: number | null;
  okrId: number | null;
  okrTitle: string | null;
  category: CompetencyCategory;
  successIndicator: string;
  priority: PriorityLevel;
  progress: number;
  actions: PdiAction[];
  createdAt: string;
  updatedAt: string;
}

export interface PdiCheckin {
  id: number;
  pdiId: number;
  checkinDate: string;
  authorName: string;
  authorRole: CheckinAuthorRole;
  summary: string;
  achievements: string;
  blockers: string;
  nextSteps: string;
  sentiment: CheckinSentiment;
  createdAt: string;
}

export interface PdiWorkflowEvent {
  id: number;
  pdiId: number;
  action: WorkflowAction;
  fromStatus: PdiStatus | '';
  toStatus: PdiStatus;
  actorName: string;
  actorRole: PersonaRole;
  comment: string;
  createdAt: string;
}

export interface PdiSummary {
  id: number;
  employeeId: number;
  employeeName: string;
  employeeRole: string;
  department: string;
  managerName: string;
  cycleId: number;
  cycleName: string;
  cycleStatus: CycleStatus;
  title: string;
  careerGoal: string;
  planType: PdiPlanType;
  createdByRole: PersonaRole;
  carriedFromPdiId: number | null;
  employeeAcknowledgedAt: string | null;
  managerAcknowledgedAt: string | null;
  status: PdiStatus;
  progress: number;
  objectiveCount: number;
  totalActions: number;
  completedActions: number;
  overdueActions: number;
  blockedActions: number;
  dueSoonActions: number;
  checkinCount: number;
  lastCheckinDate: string | null;
  model702010: Model702010Breakdown;
  createdAt: string;
  updatedAt: string;
}

export interface PdiDetail {
  id: number;
  title: string;
  careerGoal: string;
  careerAspirations: string;
  motivators: string;
  energyDrainers: string;
  strengths: string;
  improvementAreas: string;
  planType: PdiPlanType;
  createdByRole: PersonaRole;
  carriedFromPdiId: number | null;
  employeeAcknowledgedAt: string | null;
  employeeAcknowledgedBy: string;
  managerAcknowledgedAt: string | null;
  managerAcknowledgedBy: string;
  status: PdiStatus;
  progress: number;
  overdueActions: number;
  blockedActions: number;
  dueSoonActions: number;
  employee: Employee;
  cycle: Cycle;
  objectives: PdiObjectiveWithActions[];
  checkins: PdiCheckin[];
  workflowEvents: PdiWorkflowEvent[];
  model702010: Model702010Breakdown;
  createdAt: string;
  updatedAt: string;
}

export interface AlertItem {
  actionId: number;
  actionTitle: string;
  pdiId: number;
  pdiTitle: string;
  employeeId: number;
  employeeName: string;
  department: string;
  objectiveTitle: string;
  dueDate: string;
  status: ActionStatus;
  progress: number;
  model702010: DevelopmentModel;
  alertType: 'overdue' | 'blocked' | 'due_soon';
  daysOffset: number;
}

export interface DepartmentProgress {
  department: string;
  pdiCount: number;
  averageProgress: number;
  overdueActions: number;
}

export interface EmployeeProgressItem {
  pdiId: number;
  employeeId: number;
  employeeName: string;
  role: string;
  department: string;
  cycleName: string;
  pdiTitle: string;
  status: PdiStatus;
  progress: number;
  totalActions: number;
  completedActions: number;
  overdueActions: number;
  lastCheckinDate: string | null;
}

export interface ActionStatusDistribution {
  notStarted: number;
  inProgress: number;
  completed: number;
  blocked: number;
  total: number;
}

export interface DashboardKpis {
  totalEmployees: number;
  activeEmployees: number;
  totalPdis: number;
  activePdis: number;
  averageProgress: number;
  totalActions: number;
  completedActions: number;
  overdueActions: number;
  blockedActions: number;
  dueSoonActions: number;
  checkinsLast30Days: number;
}

export interface DashboardData {
  kpis: DashboardKpis;
  model702010: Model702010Breakdown;
  actionStatusDistribution: ActionStatusDistribution;
  departmentProgress: DepartmentProgress[];
  employeeProgress: EmployeeProgressItem[];
  alerts: AlertItem[];
  availableDepartments: string[];
}

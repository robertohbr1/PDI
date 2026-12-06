import type {
  CompetencyCategory,
  DevelopmentModel,
  Model702010Breakdown,
  PersonaRole,
  PriorityLevel,
} from './types.js';

export interface NotificationItem {
  id: number;
  recipientRole: PersonaRole;
  recipientName: string;
  recipientEmployeeId: number | null;
  kind: string;
  title: string;
  message: string;
  link: string;
  dedupeKey: string;
  readAt: string | null;
  createdAt: string;
}

export interface EmailOutboxItem {
  id: number;
  notificationId: number | null;
  toName: string;
  toAddress: string;
  subject: string;
  body: string;
  createdAt: string;
}

export interface PdiTemplateActionItem {
  title: string;
  description: string;
  model702010: DevelopmentModel;
  dueOffsetDays: number;
  estimatedCost: number;
}

export interface PdiTemplateObjectiveItem {
  title: string;
  competency: string;
  competencyId: number | null;
  category: CompetencyCategory;
  successIndicator: string;
  priority: PriorityLevel;
  actions: PdiTemplateActionItem[];
}

export interface PdiTemplateContent {
  objectives: PdiTemplateObjectiveItem[];
}

export interface PdiTemplate {
  id: number;
  name: string;
  description: string;
  positionId: number | null;
  positionName: string | null;
  careerGoalSuggestion: string;
  content: PdiTemplateContent;
  objectiveCount: number;
  actionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentAdherenceRow {
  department: string;
  activeEmployees: number;
  employeesWithPdi: number;
  adherencePercent: number;
  agreedPdis: number;
  agreedPercent: number;
  averageProgress: number;
  model702010: Model702010Breakdown;
}

export interface CycleEvolutionRow {
  cycleId: number;
  cycleName: string;
  startDate: string;
  endDate: string;
  pdiCount: number;
  agreedCount: number;
  completedCount: number;
  averageProgress: number;
}

export interface TopSkillGapRow {
  competencyId: number;
  competencyName: string;
  category: CompetencyCategory;
  employeesAssessed: number;
  employeesWithGap: number;
  averageGap: number;
}

export interface BudgetReportRow {
  department: string;
  allocatedAmount: number;
  committedAmount: number;
  spentAmount: number;
  remainingAmount: number;
}

export interface ExecutiveReportData {
  cycleId: number | null;
  cycleName: string;
  totalActiveEmployees: number;
  employeesWithPdi: number;
  adherencePercent: number;
  totalPdis: number;
  agreedPdis: number;
  agreedPercent: number;
  averageApprovalDays: number | null;
  departmentAdherence: DepartmentAdherenceRow[];
  cycleEvolution: CycleEvolutionRow[];
  topSkillGaps: TopSkillGapRow[];
  budgetSummary: BudgetReportRow[];
}

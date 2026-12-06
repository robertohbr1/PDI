import type { CareerPathSimulation } from './careerPathTypes.js';
import type { TrainingModality, TrainingOrigin } from './learningTypes.js';
import type {
  CompetencyCategory,
  DevelopmentModel,
  Model702010Breakdown,
} from './types.js';

export interface RecommendedTraining {
  trainingId: number;
  title: string;
  provider: string;
  modality: TrainingModality;
  origin: TrainingOrigin;
  workloadHours: number;
  cost: number;
  url: string;
  fitsBudget: boolean;
  matchReason: string;
  score: number;
}

export interface RecommendedMentor {
  employeeId: number;
  name: string;
  role: string;
  department: string;
  mentorExpertise: string;
  activeMentorshipCount: number;
  matchReason: string;
  score: number;
}

export interface RecommendedPracticeAction {
  title: string;
  description: string;
  source: 'template' | 'playbook';
  sourceName: string;
  suggestedDueOffsetDays: number;
}

export interface CompetencyRecommendation {
  competencyId: number;
  competencyName: string;
  category: CompetencyCategory;
  expectedLevel: number;
  effectiveLevel: number | null;
  gap: number;
  practice70: RecommendedPracticeAction[];
  mentors20: RecommendedMentor[];
  trainings10: RecommendedTraining[];
}

export interface PillarBalanceAlert {
  pillar: DevelopmentModel;
  severity: 'warning' | 'info';
  message: string;
  recommendedActionHint: string;
}

export interface EmployeeRecommendationBundle {
  employeeId: number;
  employeeName: string;
  department: string;
  cycleId: number | null;
  cycleName: string | null;
  remainingDepartmentBudget: number | null;
  hasBudgetConfigured: boolean;
  targetPositionId: number | null;
  targetPositionName: string | null;
  recommendations: CompetencyRecommendation[];
}

export interface PdiRecommendationBundle {
  pdiId: number;
  breakdown: Model702010Breakdown;
  alerts: PillarBalanceAlert[];
  remainingDepartmentBudget: number | null;
  hasBudgetConfigured: boolean;
  recommendations: CompetencyRecommendation[];
}

export interface CareerSimulationResponse {
  simulation: CareerPathSimulation;
  remainingDepartmentBudget: number | null;
  hasBudgetConfigured: boolean;
  recommendations: CompetencyRecommendation[];
}

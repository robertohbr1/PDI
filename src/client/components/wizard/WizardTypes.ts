import type { SupportCommitmentCategory } from '../../../shared/journeyTypes.js';
import type {
  CompetencyCategory,
  DevelopmentModel,
  PdiPlanType,
  PriorityLevel,
} from '../../../shared/types.js';

export interface WizardActionDraft {
  id: string;
  title: string;
  description: string;
  model702010: DevelopmentModel;
  dueDate: string;
  estimatedCost: number;
  trainingId: number | null;
  mentorEmployeeId: number | null;
}

export interface WizardObjectiveDraft {
  id: string;
  title: string;
  competency: string;
  competencyId: number | null;
  okrId: number | null;
  category: CompetencyCategory;
  successIndicator: string;
  priority: PriorityLevel;
  actions: WizardActionDraft[];
}

export interface WizardSupportDraft {
  id: string;
  category: SupportCommitmentCategory;
  description: string;
  dueDate: string;
}

export interface WizardFormState {
  employeeId: number;
  cycleId: number;
  planType: PdiPlanType;
  title: string;
  careerGoal: string;
  careerAspirations: string;
  motivators: string;
  energyDrainers: string;
  strengths: string;
  improvementAreas: string;
  selectedBacklogIds: number[];
  objectives: WizardObjectiveDraft[];
  supportCommitments: WizardSupportDraft[];
}

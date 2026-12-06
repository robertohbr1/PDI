import type { CompetencyCategory } from './types.js';
export {
  CULTURAL_VALUE_OPTIONS,
  FEEDBACK_DIRECTION_LABELS,
  FEEDBACK_FRAMEWORK_FIELD_LABELS,
  FEEDBACK_FRAMEWORK_LABELS,
  FEEDBACK_KIND_LABELS,
  FEEDBACK_REQUEST_STATUS_LABELS,
  FEEDBACK_SEVERITY_LABELS,
  FEEDBACK_VISIBILITY_LABELS,
  type ContinuousFeedback,
  type FeedbackAnalytics,
  type FeedbackCoachTip,
  type FeedbackDirection,
  type FeedbackFramework,
  type FeedbackFrameworkFieldLabels,
  type FeedbackKind,
  type FeedbackPdiOriginItem,
  type FeedbackQualityLevel,
  type FeedbackQualityReport,
  type FeedbackRequest,
  type FeedbackRequestStatus,
  type FeedbackSeverity,
  type FeedbackVisibility,
} from './feedbackTypes.js';

export interface CompetencyCycleSnapshot {
  cycleId: number;
  cycleName: string;
  cycleStartDate: string;
  selfLevel: number | null;
  managerLevel: number | null;
  effectiveLevel: number | null;
  recordedAt: string;
}

export interface CompetencyEvolutionItem {
  competencyId: number;
  competencyName: string;
  category: CompetencyCategory;
  expectedLevel: number | null;
  snapshots: CompetencyCycleSnapshot[];
  latestLevel: number | null;
  deltaFromFirst: number | null;
}

export interface EmployeeCompetencyEvolution {
  employeeId: number;
  employeeName: string;
  items: CompetencyEvolutionItem[];
}

export type OkrStatus = 'on_track' | 'at_risk' | 'completed';

export const OKR_STATUS_LABELS: Record<OkrStatus, string> = {
  on_track: 'No ritmo',
  at_risk: 'Em risco',
  completed: 'Concluído',
};

export interface StrategicOkr {
  id: number;
  cycleId: number;
  cycleName: string;
  department: string;
  title: string;
  keyResults: string;
  ownerName: string;
  progress: number;
  status: OkrStatus;
  linkedObjectivesCount: number;
  createdAt: string;
  updatedAt: string;
}

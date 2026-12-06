export type TrainingRequestStatus =
  | 'pending_manager'
  | 'pending_hr'
  | 'approved'
  | 'rejected';

export const TRAINING_REQUEST_STATUS_LABELS: Record<TrainingRequestStatus, string> = {
  pending_manager: 'Aguardando gestor',
  pending_hr: 'Aguardando RH / Alçada',
  approved: 'Aprovada',
  rejected: 'Reprovada',
};

export interface TrainingRequest {
  id: number;
  employeeId: number;
  employeeName: string;
  employeeDepartment: string;
  cycleId: number;
  cycleName: string;
  trainingId: number | null;
  trainingTitle: string;
  pdiActionId: number | null;
  provider: string;
  estimatedCost: number;
  justification: string;
  status: TrainingRequestStatus;
  requiresHrApproval: boolean;
  managerDecisionBy: string;
  managerDecisionAt: string | null;
  hrDecisionBy: string;
  hrDecisionAt: string | null;
  decisionNotes: string;
  createdAt: string;
  updatedAt: string;
}

export interface TrainingEvaluation {
  id: number;
  trainingId: number;
  trainingTitle: string;
  employeeId: number;
  employeeName: string;
  pdiActionId: number | null;
  reactionScore: number;
  npsScore: number;
  wouldRecommend: boolean;
  reactionNotes: string;
  applicationScore: number | null;
  applicationNotes: string;
  applicationEvaluatedBy: string;
  applicationEvaluatedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TrainingEffectivenessSummary {
  trainingId: number;
  trainingTitle: string;
  evaluationCount: number;
  averageReactionScore: number;
  nps: number;
  recommendPercent: number;
  applicationEvaluationCount: number;
  averageApplicationScore: number | null;
}

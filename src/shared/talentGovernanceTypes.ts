import type { PersonaRole } from './types.js';

export type CalibrationStatus =
  | 'draft'
  | 'in_calibration'
  | 'calibrated'
  | 'released';

export const CALIBRATION_STATUS_LABELS: Record<CalibrationStatus, string> = {
  draft: 'Rascunho do gestor',
  in_calibration: 'Em calibração',
  calibrated: 'Calibrado',
  released: 'Liberado para devolutiva',
};

export type CalibrationAction =
  | 'submitted_for_calibration'
  | 'calibrated'
  | 'released'
  | 'reopened';

export const CALIBRATION_ACTION_LABELS: Record<CalibrationAction, string> = {
  submitted_for_calibration: 'Enviado ao comitê',
  calibrated: 'Calibrado pelo comitê',
  released: 'Liberado para devolutiva',
  reopened: 'Reaberto para revisão',
};

export interface CalibrationEvent {
  id: number;
  reviewId: number;
  action: CalibrationAction;
  fromStatus: CalibrationStatus;
  toStatus: CalibrationStatus;
  previousPerformance: 1 | 2 | 3;
  previousPotential: 1 | 2 | 3;
  newPerformance: 1 | 2 | 3;
  newPotential: 1 | 2 | 3;
  actorName: string;
  actorRole: PersonaRole;
  justification: string;
  createdAt: string;
}

export interface NineBoxDistributionAlert {
  code: string;
  severity: 'warning' | 'info';
  title: string;
  message: string;
  department?: string;
}

export interface NineBoxDistributionSummary {
  totalReviews: number;
  highPotentialCount: number;
  highPotentialPercent: number;
  highPerformanceCount: number;
  highPerformancePercent: number;
  starCount: number;
  starPercent: number;
  adjustedCount: number;
  adjustedPercent: number;
  statusCounts: Record<CalibrationStatus, number>;
  alerts: NineBoxDistributionAlert[];
}

export type RiskLevel = 'low' | 'medium' | 'high';

export const RISK_LEVEL_LABELS: Record<RiskLevel, string> = {
  low: 'Baixo',
  medium: 'Médio',
  high: 'Alto',
};

export type RetentionAlertLevel = 'critical' | 'elevated' | 'moderate' | 'low';

export const RETENTION_ALERT_LABELS: Record<RetentionAlertLevel, string> = {
  critical: 'Crítico',
  elevated: 'Alto',
  moderate: 'Moderado',
  low: 'Controlado',
};

export type BenchStrengthStatus =
  | 'strong'
  | 'moderate'
  | 'vulnerable'
  | 'critical_gap';

export const BENCH_STRENGTH_LABELS: Record<BenchStrengthStatus, string> = {
  strong: 'Cobertura sólida',
  moderate: 'Cobertura parcial',
  vulnerable: 'Vulnerável',
  critical_gap: 'Risco crítico de sucessão',
};

export interface EmployeeRetentionRisk {
  employeeId: number;
  employeeName: string;
  employeeRole: string;
  department: string;
  positionId: number | null;
  positionName: string | null;
  isCriticalPosition: boolean;
  flightRisk: RiskLevel;
  impactOfLoss: RiskLevel;
  alertLevel: RetentionAlertLevel;
  riskFactors: string;
  mitigationPlan: string;
  assessedBy: string;
  updatedAt: string;
}

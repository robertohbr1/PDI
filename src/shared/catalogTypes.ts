import type {
  BenchStrengthStatus,
  CalibrationStatus,
  RetentionAlertLevel,
  RiskLevel,
} from './talentGovernanceTypes.js';
import type { CompetencyCategory } from './types.js';

export type SuccessionReadiness =
  | 'ready_now'
  | 'ready_1_2_years'
  | 'ready_3_plus';

export const SUCCESSION_READINESS_LABELS: Record<SuccessionReadiness, string> = {
  ready_now: 'Pronto agora',
  ready_1_2_years: '1 a 2 anos',
  ready_3_plus: '3+ anos',
};

export const PROFICIENCY_LEVEL_LABELS: Record<number, string> = {
  1: '1 - Iniciante',
  2: '2 - Básico',
  3: '3 - Intermediário',
  4: '4 - Avançado',
  5: '5 - Referência',
};

export interface CareerTrack {
  id: number;
  name: string;
  department: string;
  description: string;
  positionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PositionCompetency {
  positionId: number;
  competencyId: number;
  competencyName: string;
  category: CompetencyCategory;
  expectedLevel: number;
}

export interface JobPosition {
  id: number;
  name: string;
  department: string;
  trackId: number | null;
  trackName: string | null;
  levelOrder: number;
  isCritical: boolean;
  description: string;
  competencies: PositionCompetency[];
  employeeCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Competency {
  id: number;
  name: string;
  category: CompetencyCategory;
  description: string;
  positionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeCompetencyAssessment {
  employeeId: number;
  competencyId: number;
  competencyName: string;
  category: CompetencyCategory;
  expectedLevel: number | null;
  selfLevel: number | null;
  managerLevel: number | null;
  effectiveLevel: number | null;
  gap: number | null;
  selfAssessedAt: string | null;
  managerAssessedAt: string | null;
}

export interface CompetencyGapItem {
  competencyId: number;
  competencyName: string;
  category: CompetencyCategory;
  expectedLevel: number;
  effectiveLevel: number | null;
  gap: number;
}

export interface EmployeeGapProfile {
  employeeId: number;
  employeeName: string;
  department: string;
  positionId: number | null;
  positionName: string | null;
  items: EmployeeCompetencyAssessment[];
  topGaps: CompetencyGapItem[];
  averageGap: number;
}

export interface DepartmentCompetencyGapCell {
  competencyId: number;
  competencyName: string;
  category: CompetencyCategory;
  assessedCount: number;
  averageExpected: number;
  averageEffective: number;
  averageGap: number;
}

export interface DepartmentGapSummary {
  department: string;
  employeeCount: number;
  averageGap: number;
  competencies: DepartmentCompetencyGapCell[];
}

export type NineBoxQuadrantKey =
  | 'star'
  | 'high_potential'
  | 'high_impact'
  | 'enigma'
  | 'core_player'
  | 'trusted_professional'
  | 'risk'
  | 'inconsistent'
  | 'underperformer';

export interface NineBoxClassification {
  key: NineBoxQuadrantKey;
  label: string;
  description: string;
  tone: 'emerald' | 'indigo' | 'sky' | 'amber' | 'rose' | 'slate';
}

export interface PerformanceReview {
  id: number;
  employeeId: number;
  employeeName: string;
  employeeRole: string;
  department: string;
  cycleId: number;
  cycleName: string;
  performance: 1 | 2 | 3;
  potential: 1 | 2 | 3;
  quadrant: NineBoxClassification;
  calibrationStatus: CalibrationStatus;
  initialPerformance: 1 | 2 | 3;
  initialPotential: 1 | 2 | 3;
  initialQuadrant: NineBoxClassification;
  wasAdjustedInCalibration: boolean;
  calibratedBy: string;
  calibratedAt: string | null;
  releasedAt: string | null;
  calibrationJustification: string;
  reviewerName: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SuccessionCandidate {
  id: number;
  positionId: number;
  positionName: string;
  employeeId: number;
  employeeName: string;
  employeeRole: string;
  employeeDepartment: string;
  readiness: SuccessionReadiness;
  notes: string;
  developmentPdiId: number | null;
  developmentPdiTitle: string | null;
  developmentPdiProgress: number | null;
  targetReadinessPercent: number | null;
  createdAt: string;
}

export interface SuccessionIncumbentRisk {
  id: number;
  name: string;
  flightRisk: RiskLevel | null;
  impactOfLoss: RiskLevel | null;
  alertLevel: RetentionAlertLevel | null;
}

export interface CriticalPositionSuccession {
  positionId: number;
  positionName: string;
  department: string;
  trackName: string | null;
  currentIncumbents: SuccessionIncumbentRisk[];
  candidates: SuccessionCandidate[];
  benchStrength: BenchStrengthStatus;
  readyNowCount: number;
  hasHighRiskIncumbent: boolean;
  coverageAlert: string | null;
}

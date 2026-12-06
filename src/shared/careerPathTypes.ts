import type { CompetencyCategory } from './types.js';

export type CareerMoveType =
  | 'same_role'
  | 'vertical'
  | 'lateral'
  | 'cross_department';

export const CAREER_MOVE_TYPE_LABELS: Record<CareerMoveType, string> = {
  same_role: 'Cargo atual',
  vertical: 'Progressão na trilha',
  lateral: 'Movimentação lateral',
  cross_department: 'Transição entre áreas',
};

export interface TargetCompetencyComparison {
  competencyId: number;
  competencyName: string;
  category: CompetencyCategory;
  targetExpectedLevel: number;
  currentExpectedLevel: number | null;
  selfLevel: number | null;
  managerLevel: number | null;
  effectiveLevel: number | null;
  gap: number;
  meetsTarget: boolean;
  adherencePercent: number;
}

export interface CareerPathSimulation {
  employeeId: number;
  employeeName: string;
  employeeDepartment: string;
  currentPositionId: number | null;
  currentPositionName: string | null;
  currentTrackId: number | null;
  currentTrackName: string | null;
  currentLevelOrder: number | null;
  targetPositionId: number;
  targetPositionName: string;
  targetDepartment: string;
  targetTrackId: number | null;
  targetTrackName: string | null;
  targetLevelOrder: number;
  targetIsCritical: boolean;
  moveType: CareerMoveType;
  readinessPercent: number;
  metCount: number;
  gapCount: number;
  averageGap: number;
  items: TargetCompetencyComparison[];
}

export interface CareerTargetOption {
  positionId: number;
  positionName: string;
  department: string;
  trackId: number | null;
  trackName: string | null;
  levelOrder: number;
  isCritical: boolean;
  moveType: CareerMoveType;
  readinessPercent: number;
  gapCount: number;
  competencyCount: number;
}

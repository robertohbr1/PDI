import type {
  CareerMoveType,
  TargetCompetencyComparison,
} from './careerPathTypes.js';

export interface CareerPositionEndpoint {
  positionId: number | null;
  trackId: number | null;
  levelOrder: number | null;
  department: string;
}

export function classifyCareerMove(
  current: CareerPositionEndpoint,
  target: {
    positionId: number;
    trackId: number | null;
    levelOrder: number;
    department: string;
  },
): CareerMoveType {
  if (current.positionId !== null && current.positionId === target.positionId) {
    return 'same_role';
  }
  if (current.trackId !== null && target.trackId !== null && current.trackId === target.trackId) {
    return target.levelOrder > (current.levelOrder ?? 0) ? 'vertical' : 'lateral';
  }
  if (current.department !== target.department) {
    return 'cross_department';
  }
  return 'lateral';
}

export function computeCompetencyAdherence(
  targetExpectedLevel: number,
  effectiveLevel: number | null,
): { gap: number; meetsTarget: boolean; adherencePercent: number } {
  const gap =
    effectiveLevel === null
      ? targetExpectedLevel
      : Math.max(0, targetExpectedLevel - effectiveLevel);
  const meetsTarget = gap === 0;
  const adherencePercent =
    effectiveLevel === null || targetExpectedLevel <= 0
      ? 0
      : Math.min(100, Math.round((effectiveLevel / targetExpectedLevel) * 100));

  return { gap, meetsTarget, adherencePercent };
}

export function computeCareerReadiness(
  items: ReadonlyArray<
    Pick<
      TargetCompetencyComparison,
      'targetExpectedLevel' | 'effectiveLevel' | 'gap' | 'meetsTarget'
    >
  >,
): {
  readinessPercent: number;
  metCount: number;
  gapCount: number;
  averageGap: number;
} {
  if (items.length === 0) {
    return {
      readinessPercent: 100,
      metCount: 0,
      gapCount: 0,
      averageGap: 0,
    };
  }

  let totalExpected = 0;
  let totalCovered = 0;
  let metCount = 0;
  let gapCount = 0;
  let gapSum = 0;

  for (const item of items) {
    totalExpected += item.targetExpectedLevel;
    totalCovered += Math.min(item.effectiveLevel ?? 0, item.targetExpectedLevel);
    if (item.meetsTarget) {
      metCount += 1;
    } else {
      gapCount += 1;
    }
    gapSum += item.gap;
  }

  const readinessPercent =
    totalExpected === 0 ? 100 : Math.round((totalCovered / totalExpected) * 100);
  const averageGap = Number((gapSum / items.length).toFixed(2));

  return {
    readinessPercent,
    metCount,
    gapCount,
    averageGap,
  };
}

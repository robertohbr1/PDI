import type { CompetencyCycleSnapshot } from './growthTypes.js';
import type { PdiAction, PdiObjectiveWithActions } from './types.js';

export function computeCompetencyEvolutionDelta(
  snapshots: ReadonlyArray<Pick<CompetencyCycleSnapshot, 'effectiveLevel'>>,
): { latestLevel: number | null; deltaFromFirst: number | null } {
  const validLevels = snapshots
    .map((s) => s.effectiveLevel)
    .filter((lvl): lvl is number => lvl !== null);

  if (validLevels.length === 0) {
    return { latestLevel: null, deltaFromFirst: null };
  }

  const first = validLevels[0]!;
  const latest = validLevels[validLevels.length - 1]!;
  return {
    latestLevel: latest,
    deltaFromFirst: validLevels.length >= 2 ? latest - first : 0,
  };
}

export interface CarryOverObjectiveSelection {
  objective: PdiObjectiveWithActions;
  pendingActions: PdiAction[];
}

export function selectCarryOverObjectives(
  objectives: ReadonlyArray<PdiObjectiveWithActions>,
): CarryOverObjectiveSelection[] {
  const result: CarryOverObjectiveSelection[] = [];
  for (const objective of objectives) {
    const pendingActions = objective.actions.filter(
      (action) => action.status !== 'completed',
    );
    if (pendingActions.length > 0) {
      result.push({ objective, pendingActions });
    }
  }
  return result;
}

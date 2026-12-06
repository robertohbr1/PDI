import type {
  ActionStatus,
  DevelopmentModel,
  Model702010Breakdown,
  PdiAction,
} from './types.js';

export function getTodayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function diffCalendarDays(targetIsoDate: string, referenceIsoDate: string): number {
  const targetMs = Date.parse(`${targetIsoDate}T00:00:00Z`);
  const refMs = Date.parse(`${referenceIsoDate}T00:00:00Z`);
  return Math.round((targetMs - refMs) / 86_400_000);
}

export function isActionOverdue(
  action: Pick<PdiAction, 'status' | 'dueDate'>,
  referenceDate: string = getTodayIsoDate(),
): boolean {
  if (action.status === 'completed') {
    return false;
  }
  return action.dueDate < referenceDate;
}

export function isActionDueSoon(
  action: Pick<PdiAction, 'status' | 'dueDate'>,
  referenceDate: string = getTodayIsoDate(),
  daysWindow = 14,
): boolean {
  if (action.status === 'completed' || action.status === 'blocked') {
    return false;
  }
  const delta = diffCalendarDays(action.dueDate, referenceDate);
  return delta >= 0 && delta <= daysWindow;
}

export function calculateObjectiveProgress(
  actions: ReadonlyArray<Pick<PdiAction, 'progress'>>,
): number {
  if (actions.length === 0) {
    return 0;
  }
  const sum = actions.reduce((acc, action) => acc + action.progress, 0);
  return Math.round(sum / actions.length);
}

export function calculatePdiProgress(
  objectives: ReadonlyArray<{
    actions: ReadonlyArray<Pick<PdiAction, 'progress'>>;
  }>,
): number {
  const allActions = objectives.flatMap((objective) => objective.actions);
  return calculateObjectiveProgress(allActions);
}

export function calculateModel702010Breakdown(
  actions: ReadonlyArray<Pick<PdiAction, 'model702010'>>,
): Model702010Breakdown {
  const counts: Record<DevelopmentModel, number> = {
    '70_experience': 0,
    '20_social': 0,
    '10_formal': 0,
  };

  for (const action of actions) {
    counts[action.model702010] += 1;
  }

  const totalActions = actions.length;
  const toPercent = (count: number): number =>
    totalActions === 0 ? 0 : Math.round((count / totalActions) * 100);

  const expPercent = toPercent(counts['70_experience']);
  const socPercent = toPercent(counts['20_social']);
  const formPercent = toPercent(counts['10_formal']);

  if (totalActions === 0) {
    return {
      totalActions: 0,
      experience70: { count: 0, percent: 0, targetPercent: 70 },
      social20: { count: 0, percent: 0, targetPercent: 20 },
      formal10: { count: 0, percent: 0, targetPercent: 10 },
      isBalanced: false,
      balanceNote: 'Cadastre ações para avaliar o equilíbrio 70-20-10.',
    };
  }

  const hasAllPillars =
    counts['70_experience'] > 0 &&
    counts['20_social'] > 0 &&
    counts['10_formal'] > 0;
  const practiceDominant = expPercent >= 50;
  const isBalanced = hasAllPillars && practiceDominant;

  let balanceNote = 'Distribuição equilibrada entre prática, trocas e ensino formal.';
  if (!practiceDominant) {
    balanceNote =
      'Ações práticas (70%) estão abaixo de 50%; priorize desafios reais no trabalho.';
  } else if (!hasAllPillars) {
    balanceNote =
      'Inclua ações nos três pilares (prática, mentoria/trocas e cursos) para fortalecer o PDI.';
  }

  return {
    totalActions,
    experience70: {
      count: counts['70_experience'],
      percent: expPercent,
      targetPercent: 70,
    },
    social20: {
      count: counts['20_social'],
      percent: socPercent,
      targetPercent: 20,
    },
    formal10: {
      count: counts['10_formal'],
      percent: formPercent,
      targetPercent: 10,
    },
    isBalanced,
    balanceNote,
  };
}

export interface NormalizedActionState {
  status: ActionStatus;
  progress: number;
  completedAt: string | null;
}

/**
 * Garante consistência entre status da ação, percentual de progresso e data de conclusão.
 */
export function normalizeActionProgressAndStatus(
  requestedStatus: ActionStatus,
  requestedProgress: number,
  previousCompletedAt: string | null,
  nowIso: string = new Date().toISOString(),
): NormalizedActionState {
  const clampedProgress = Math.max(0, Math.min(100, Math.round(requestedProgress)));

  if (requestedStatus === 'completed' || clampedProgress === 100) {
    return {
      status: 'completed',
      progress: 100,
      completedAt: previousCompletedAt ?? nowIso,
    };
  }

  if (requestedStatus === 'not_started') {
    return {
      status: 'not_started',
      progress: 0,
      completedAt: null,
    };
  }

  if (requestedStatus === 'in_progress' && clampedProgress === 0) {
    return {
      status: 'in_progress',
      progress: 10,
      completedAt: null,
    };
  }

  return {
    status: requestedStatus,
    progress: clampedProgress,
    completedAt: null,
  };
}

import type { DevelopmentModel, PdiStatus, PriorityLevel } from './types.js';

export interface PdiActionSnapshotItem {
  id: number;
  title: string;
  model702010: DevelopmentModel;
  dueDate: string;
  status: string;
  progress: number;
}

export interface PdiObjectiveSnapshotItem {
  id: number;
  title: string;
  competency: string;
  priority: PriorityLevel;
  successIndicator: string;
  actions: PdiActionSnapshotItem[];
}

export interface PdiVersionSnapshot {
  title: string;
  careerGoal: string;
  careerAspirations: string;
  motivators: string;
  energyDrainers: string;
  strengths: string;
  improvementAreas: string;
  status: PdiStatus;
  objectives: PdiObjectiveSnapshotItem[];
}

export interface PdiFieldChange {
  field: string;
  label: string;
  before: string;
  after: string;
}

export interface PdiObjectiveDiff {
  added: string[];
  removed: string[];
  modified: Array<{ title: string; changes: string[] }>;
}

export interface PdiActionDiff {
  added: string[];
  removed: string[];
  modified: Array<{ title: string; changes: string[] }>;
}

export interface PdiVersionDiffResult {
  fromVersion: number;
  toVersion: number;
  fieldChanges: PdiFieldChange[];
  objectives: PdiObjectiveDiff;
  actions: PdiActionDiff;
  totalChanges: number;
}

const FIELD_LABELS: Array<{ key: keyof Omit<PdiVersionSnapshot, 'objectives'>; label: string }> = [
  { key: 'title', label: 'Título do PDI' },
  { key: 'careerGoal', label: 'Objetivo de Carreira' },
  { key: 'careerAspirations', label: 'Aspirações de Carreira' },
  { key: 'motivators', label: 'Motivadores' },
  { key: 'energyDrainers', label: 'Drenadores de Energia' },
  { key: 'strengths', label: 'Pontos Fortes' },
  { key: 'improvementAreas', label: 'Áreas de Evolução' },
  { key: 'status', label: 'Status' },
];

/**
 * Compara dois snapshots estruturados de PDI e gera um diff legível de campos,
 * objetivos e ações 70-20-10 para a linha do tempo de co-criação.
 */
export function computePdiVersionDiff(
  fromVersion: number,
  prev: PdiVersionSnapshot,
  toVersion: number,
  next: PdiVersionSnapshot,
): PdiVersionDiffResult {
  const fieldChanges: PdiFieldChange[] = [];
  for (const { key, label } of FIELD_LABELS) {
    const before = String(prev[key] ?? '');
    const after = String(next[key] ?? '');
    if (before !== after) {
      fieldChanges.push({ field: key, label, before, after });
    }
  }

  const prevObjMap = new Map<string, PdiObjectiveSnapshotItem>();
  for (const obj of prev.objectives) {
    prevObjMap.set(`${obj.id}:${obj.title}`, obj);
  }
  const nextObjMap = new Map<string, PdiObjectiveSnapshotItem>();
  for (const obj of next.objectives) {
    nextObjMap.set(`${obj.id}:${obj.title}`, obj);
  }

  const objAdded: string[] = [];
  const objRemoved: string[] = [];
  const objModified: Array<{ title: string; changes: string[] }> = [];

  for (const nextObj of next.objectives) {
    const match =
      prev.objectives.find((o) => o.id === nextObj.id) ??
      prev.objectives.find((o) => o.title === nextObj.title);
    if (!match) {
      objAdded.push(nextObj.title);
      continue;
    }
    const changes: string[] = [];
    if (match.title !== nextObj.title) {
      changes.push(`Título: "${match.title}" → "${nextObj.title}"`);
    }
    if (match.competency !== nextObj.competency) {
      changes.push(`Competência: "${match.competency}" → "${nextObj.competency}"`);
    }
    if (match.priority !== nextObj.priority) {
      changes.push(`Prioridade: ${match.priority} → ${nextObj.priority}`);
    }
    if (match.successIndicator !== nextObj.successIndicator) {
      changes.push('Indicador de sucesso atualizado');
    }
    if (changes.length > 0) {
      objModified.push({ title: nextObj.title, changes });
    }
  }

  for (const prevObj of prev.objectives) {
    const stillExists =
      next.objectives.some((o) => o.id === prevObj.id) ||
      next.objectives.some((o) => o.title === prevObj.title);
    if (!stillExists) {
      objRemoved.push(prevObj.title);
    }
  }

  const prevActions = prev.objectives.flatMap((o) => o.actions);
  const nextActions = next.objectives.flatMap((o) => o.actions);

  const actAdded: string[] = [];
  const actRemoved: string[] = [];
  const actModified: Array<{ title: string; changes: string[] }> = [];

  for (const nextAct of nextActions) {
    const match =
      prevActions.find((a) => a.id === nextAct.id) ??
      prevActions.find((a) => a.title === nextAct.title);
    if (!match) {
      actAdded.push(nextAct.title);
      continue;
    }
    const changes: string[] = [];
    if (match.status !== nextAct.status) {
      changes.push(`Status: ${match.status} → ${nextAct.status}`);
    }
    if (match.progress !== nextAct.progress) {
      changes.push(`Progresso: ${match.progress}% → ${nextAct.progress}%`);
    }
    if (match.dueDate !== nextAct.dueDate) {
      changes.push(`Prazo: ${match.dueDate} → ${nextAct.dueDate}`);
    }
    if (changes.length > 0) {
      actModified.push({ title: nextAct.title, changes });
    }
  }

  for (const prevAct of prevActions) {
    const stillExists =
      nextActions.some((a) => a.id === prevAct.id) ||
      nextActions.some((a) => a.title === prevAct.title);
    if (!stillExists) {
      actRemoved.push(prevAct.title);
    }
  }

  // Evita variáveis de mapas não utilizadas caso o lint verifique estritamente.
  void prevObjMap;
  void nextObjMap;

  const totalChanges =
    fieldChanges.length +
    objAdded.length +
    objRemoved.length +
    objModified.length +
    actAdded.length +
    actRemoved.length +
    actModified.length;

  return {
    fromVersion,
    toVersion,
    fieldChanges,
    objectives: {
      added: objAdded,
      removed: objRemoved,
      modified: objModified,
    },
    actions: {
      added: actAdded,
      removed: actRemoved,
      modified: actModified,
    },
    totalChanges,
  };
}

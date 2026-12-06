import { describe, expect, it } from 'vitest';
import {
  calculateModel702010Breakdown,
  calculateObjectiveProgress,
  calculatePdiProgress,
  isActionDueSoon,
  isActionOverdue,
  normalizeActionProgressAndStatus,
} from '../src/shared/pdiMetrics.js';

describe('pdiMetrics', () => {
  it('calcula progresso de objetivos e PDIs com e sem ações', () => {
    expect(calculateObjectiveProgress([])).toBe(0);
    expect(
      calculateObjectiveProgress([
        { progress: 100 },
        { progress: 50 },
        { progress: 0 },
      ]),
    ).toBe(50);

    expect(
      calculatePdiProgress([
        { actions: [{ progress: 100 }, { progress: 60 }] },
        { actions: [{ progress: 20 }] },
      ]),
    ).toBe(60);
    expect(calculatePdiProgress([])).toBe(0);
  });

  it('detecta corretamente ações atrasadas e vencendo em breve', () => {
    const ref = '2026-06-15';

    expect(
      isActionOverdue({ status: 'in_progress', dueDate: '2026-06-14' }, ref),
    ).toBe(true);
    expect(
      isActionOverdue({ status: 'completed', dueDate: '2026-06-10' }, ref),
    ).toBe(false);
    expect(
      isActionOverdue({ status: 'not_started', dueDate: '2026-06-15' }, ref),
    ).toBe(false);

    expect(
      isActionDueSoon({ status: 'in_progress', dueDate: '2026-06-29' }, ref, 14),
    ).toBe(true);
    expect(
      isActionDueSoon({ status: 'blocked', dueDate: '2026-06-20' }, ref, 14),
    ).toBe(false);
    expect(
      isActionDueSoon({ status: 'in_progress', dueDate: '2026-07-05' }, ref, 14),
    ).toBe(false);
  });

  it('calcula distribuição 70-20-10 e identifica equilíbrio', () => {
    const empty = calculateModel702010Breakdown([]);
    expect(empty.totalActions).toBe(0);
    expect(empty.isBalanced).toBe(false);

    const balanced = calculateModel702010Breakdown([
      { model702010: '70_experience' },
      { model702010: '70_experience' },
      { model702010: '70_experience' },
      { model702010: '70_experience' },
      { model702010: '70_experience' },
      { model702010: '70_experience' },
      { model702010: '70_experience' },
      { model702010: '20_social' },
      { model702010: '20_social' },
      { model702010: '10_formal' },
    ]);
    expect(balanced.experience70.percent).toBe(70);
    expect(balanced.social20.percent).toBe(20);
    expect(balanced.formal10.percent).toBe(10);
    expect(balanced.isBalanced).toBe(true);
  });

  it('normaliza coerência entre status e progresso', () => {
    const completed = normalizeActionProgressAndStatus(
      'completed',
      20,
      null,
      '2026-06-15T10:00:00Z',
    );
    expect(completed).toEqual({
      status: 'completed',
      progress: 100,
      completedAt: '2026-06-15T10:00:00Z',
    });

    const viaProgress = normalizeActionProgressAndStatus(
      'in_progress',
      100,
      null,
      '2026-06-15T10:00:00Z',
    );
    expect(viaProgress.status).toBe('completed');
    expect(viaProgress.progress).toBe(100);

    const notStarted = normalizeActionProgressAndStatus(
      'not_started',
      75,
      '2026-06-01T10:00:00Z',
    );
    expect(notStarted).toEqual({
      status: 'not_started',
      progress: 0,
      completedAt: null,
    });
  });
});

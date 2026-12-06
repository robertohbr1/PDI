import { describe, expect, it } from 'vitest';
import {
  computeCompetencyEvolutionDelta,
  selectCarryOverObjectives,
} from '../src/shared/growthRules.js';
import {
  calculateNpsFromScores,
  HR_APPROVAL_COST_THRESHOLD,
  resolveTrainingRequestTransition,
} from '../src/shared/trainingGovernanceRules.js';
import type { PdiObjectiveWithActions } from '../src/shared/types.js';

describe('Regras puras v4 — Evolução Longitudinal, Carry-over, Alçadas e Kirkpatrick', () => {
  it('calcula delta longitudinal de competências e seleciona apenas objetivos com ações pendentes no carry-over', () => {
    expect(computeCompetencyEvolutionDelta([])).toEqual({
      latestLevel: null,
      deltaFromFirst: null,
    });
    expect(
      computeCompetencyEvolutionDelta([
        { effectiveLevel: 2 },
        { effectiveLevel: 3 },
        { effectiveLevel: 4 },
      ]),
    ).toEqual({ latestLevel: 4, deltaFromFirst: 2 });

    const objectives: PdiObjectiveWithActions[] = [
      {
        id: 1,
        pdiId: 10,
        title: 'Objetivo Concluído',
        competency: 'SQL',
        competencyId: 1,
        okrId: null,
        okrTitle: null,
        category: 'technical',
        successIndicator: '100%',
        priority: 'medium',
        progress: 100,
        createdAt: '',
        updatedAt: '',
        actions: [
          {
            id: 1,
            objectiveId: 1,
            title: 'Ação finalizada',
            description: '',
            model702010: '70_experience',
            dueDate: '2026-10-01',
            status: 'completed',
            progress: 100,
            evidenceNotes: '',
            trainingId: null,
            trainingTitle: null,
            mentorEmployeeId: null,
            mentorEmployeeName: null,
            estimatedCost: 0,
            evidences: [],
            completedAt: '2026-09-30',
            createdAt: '',
            updatedAt: '',
          },
        ],
      },
      {
        id: 2,
        pdiId: 10,
        title: 'Objetivo Pendente',
        competency: 'SRE',
        competencyId: 2,
        okrId: null,
        okrTitle: null,
        category: 'technical',
        successIndicator: 'SLOs ativos',
        priority: 'high',
        progress: 30,
        createdAt: '',
        updatedAt: '',
        actions: [
          {
            id: 2,
            objectiveId: 2,
            title: 'Ação em andamento',
            description: '',
            model702010: '70_experience',
            dueDate: '2026-12-20',
            status: 'in_progress',
            progress: 30,
            evidenceNotes: '',
            trainingId: null,
            trainingTitle: null,
            mentorEmployeeId: null,
            mentorEmployeeName: null,
            estimatedCost: 0,
            evidences: [],
            completedAt: null,
            createdAt: '',
            updatedAt: '',
          },
        ],
      },
    ];

    const selected = selectCarryOverObjectives(objectives);
    expect(selected).toHaveLength(1);
    expect(selected[0]!.objective.id).toBe(2);
    expect(selected[0]!.pendingActions).toHaveLength(1);
  });

  it('aplica alçada de aprovação de treinamentos e calcula NPS Kirkpatrick', () => {
    // Abaixo ou igual ao limite -> gestor aprova diretamente
    expect(
      resolveTrainingRequestTransition(
        'pending_manager',
        'approve',
        'manager',
        HR_APPROVAL_COST_THRESHOLD,
      ),
    ).toEqual({ allowed: true, nextStatus: 'approved' });

    // Acima do limite -> gestor encaminha para pending_hr
    expect(
      resolveTrainingRequestTransition(
        'pending_manager',
        'approve',
        'manager',
        HR_APPROVAL_COST_THRESHOLD + 500,
      ),
    ).toEqual({ allowed: true, nextStatus: 'pending_hr' });

    // Gestor não aprova etapa pending_hr
    expect(
      resolveTrainingRequestTransition('pending_hr', 'approve', 'manager', 2500)
        .allowed,
    ).toBe(false);

    // RH aprova etapa pending_hr
    expect(
      resolveTrainingRequestTransition('pending_hr', 'approve', 'hr', 2500),
    ).toEqual({ allowed: true, nextStatus: 'approved' });

    // NPS: 2 promotores (10, 9), 1 neutro (8), 1 detrator (5) => (50% - 25%) = 25
    expect(calculateNpsFromScores([10, 9, 8, 5])).toBe(25);
    expect(calculateNpsFromScores([])).toBe(0);
  });
});

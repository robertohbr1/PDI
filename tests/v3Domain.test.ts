import { describe, expect, it } from 'vitest';
import {
  classifyCareerMove,
  computeCareerReadiness,
  computeCompetencyAdherence,
} from '../src/shared/careerPathRules.js';
import type { MentorProfile, Training } from '../src/shared/learningTypes.js';
import { calculateModel702010Breakdown } from '../src/shared/pdiMetrics.js';
import {
  buildPracticeSuggestions,
  evaluate702010BalanceAlerts,
  scoreMentorForCompetency,
  scoreTrainingForCompetency,
} from '../src/shared/recommendationRules.js';
import {
  analyzeNineBoxDistribution,
  canTransitionCalibration,
  classifyRetentionAlert,
  evaluateBenchStrength,
  requiresCalibrationJustification,
} from '../src/shared/talentGovernanceRules.js';

describe('Regras puras v3 — Career Path, Recomendações 70-20-10 e Governança de Talentos', () => {
  it('classifica movimentação de carreira e calcula aderência', () => {
    expect(
      classifyCareerMove(
        { positionId: 1, trackId: 10, levelOrder: 2, department: 'Engenharia' },
        { positionId: 1, trackId: 10, levelOrder: 2, department: 'Engenharia' },
      ),
    ).toBe('same_role');

    expect(
      classifyCareerMove(
        { positionId: 1, trackId: 10, levelOrder: 2, department: 'Engenharia' },
        { positionId: 2, trackId: 10, levelOrder: 4, department: 'Engenharia' },
      ),
    ).toBe('vertical');

    expect(
      classifyCareerMove(
        { positionId: 1, trackId: 10, levelOrder: 2, department: 'Engenharia' },
        { positionId: 5, trackId: 20, levelOrder: 2, department: 'Produto' },
      ),
    ).toBe('cross_department');

    const comp1 = computeCompetencyAdherence(4, 3);
    expect(comp1).toEqual({ gap: 1, meetsTarget: false, adherencePercent: 75 });

    const comp2 = computeCompetencyAdherence(4, 5);
    expect(comp2).toEqual({ gap: 0, meetsTarget: true, adherencePercent: 100 });

    const readiness = computeCareerReadiness([
      { targetExpectedLevel: 4, effectiveLevel: 3, gap: 1, meetsTarget: false },
      { targetExpectedLevel: 4, effectiveLevel: 4, gap: 0, meetsTarget: true },
    ]);
    expect(readiness).toEqual({
      readinessPercent: 88,
      metCount: 1,
      gapCount: 1,
      averageGap: 0.5,
    });
  });

  it('pontua cursos por competência e orçamento e exclui o próprio colaborador dos mentores', () => {
    const trainingInternal: Training = {
      id: 1,
      title: 'Observabilidade e SRE na Prática',
      provider: 'Academia Interna',
      modality: 'online',
      origin: 'internal',
      workloadHours: 16,
      cost: 0,
      url: '',
      competencyId: 10,
      competencyName: 'Observabilidade e Confiabilidade (SRE)',
      description: 'SLOs e tracing',
      active: true,
      usageCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    const trainingExpensive: Training = {
      ...trainingInternal,
      id: 2,
      title: 'Bootcamp SRE Internacional',
      origin: 'external',
      cost: 8000,
    };

    const scoredInternal = scoreTrainingForCompetency(
      trainingInternal,
      { id: 10, name: 'Observabilidade e Confiabilidade (SRE)', category: 'technical' },
      1000,
    );
    const scoredExpensive = scoreTrainingForCompetency(
      trainingExpensive,
      { id: 10, name: 'Observabilidade e Confiabilidade (SRE)', category: 'technical' },
      1000,
    );

    expect(scoredInternal).not.toBeNull();
    expect(scoredExpensive).not.toBeNull();
    expect(scoredInternal!.fitsBudget).toBe(true);
    expect(scoredExpensive!.fitsBudget).toBe(false);
    expect(scoredInternal!.score).toBeGreaterThan(scoredExpensive!.score);

    const mentorSelf: MentorProfile = {
      employeeId: 5,
      name: 'Mariana',
      role: 'Engenheira',
      department: 'Engenharia',
      mentorExpertise: 'Arquitetura de Software e SRE',
      maxMentees: 3,
      acceptedRequestCount: 0,
      activeMentorships: [],
    };
    const mentorPeer: MentorProfile = {
      ...mentorSelf,
      employeeId: 9,
      name: 'Rafael',
    };

    expect(
      scoreMentorForCompetency(
        mentorSelf,
        { name: 'Arquitetura de Software', category: 'technical' },
        5,
        'Engenharia',
      ),
    ).toBeNull();

    const matchedMentor = scoreMentorForCompetency(
      mentorPeer,
      { name: 'Arquitetura de Software', category: 'technical' },
      5,
      'Engenharia',
    );
    expect(matchedMentor).not.toBeNull();
    expect(matchedMentor!.score).toBeGreaterThan(0);

    const practice = buildPracticeSuggestions(
      { id: 10, name: 'Arquitetura de Software', category: 'technical' },
      5,
      [],
    );
    expect(practice.length).toBeGreaterThanOrEqual(2);

    const breakdown = calculateModel702010Breakdown([
      { model702010: '10_formal' },
      { model702010: '10_formal' },
    ]);
    const alerts = evaluate702010BalanceAlerts(breakdown);
    expect(alerts.some((a) => a.pillar === '70_experience')).toBe(true);
    expect(alerts.some((a) => a.pillar === '20_social')).toBe(true);
  });

  it('valida regras do Comitê de Calibração 9-Box e matriz de retenção/sucessão', () => {
    expect(
      canTransitionCalibration('draft', 'submitted_for_calibration', 'manager').allowed,
    ).toBe(true);
    expect(canTransitionCalibration('draft', 'calibrated', 'manager').allowed).toBe(
      false,
    );
    expect(canTransitionCalibration('in_calibration', 'calibrated', 'hr').allowed).toBe(
      true,
    );
    expect(canTransitionCalibration('calibrated', 'released', 'hr').allowed).toBe(
      true,
    );

    expect(requiresCalibrationJustification('calibrated', 2, 2, 2, 3)).toBe(true);
    expect(requiresCalibrationJustification('calibrated', 2, 2, 2, 2)).toBe(false);
    expect(requiresCalibrationJustification('reopened', 2, 2, 2, 2)).toBe(true);

    const summary = analyzeNineBoxDistribution([
      {
        performance: 3,
        potential: 3,
        department: 'Engenharia',
        calibrationStatus: 'draft',
        wasAdjustedInCalibration: false,
      },
      {
        performance: 3,
        potential: 3,
        department: 'Engenharia',
        calibrationStatus: 'calibrated',
        wasAdjustedInCalibration: true,
      },
      {
        performance: 2,
        potential: 3,
        department: 'Produto',
        calibrationStatus: 'released',
        wasAdjustedInCalibration: false,
      },
    ]);
    expect(summary.highPotentialPercent).toBe(100);
    expect(
      summary.alerts.some((a) => a.code === 'HIGH_POTENTIAL_INFLATION'),
    ).toBe(true);

    expect(classifyRetentionAlert('high', 'high')).toBe('critical');
    expect(classifyRetentionAlert('medium', 'high')).toBe('elevated');
    expect(classifyRetentionAlert('low', 'low')).toBe('low');

    const benchCritical = evaluateBenchStrength(
      [
        {
          id: 1,
          name: 'Ocupante Chave',
          flightRisk: 'high',
          impactOfLoss: 'high',
          alertLevel: 'critical',
        },
      ],
      [{ readiness: 'ready_1_2_years' }],
    );
    expect(benchCritical.status).toBe('critical_gap');
    expect(benchCritical.hasHighRiskIncumbent).toBe(true);
    expect(benchCritical.coverageAlert).toBeTruthy();

    const benchStrong = evaluateBenchStrength(
      [
        {
          id: 2,
          name: 'Ocupante Estável',
          flightRisk: 'low',
          impactOfLoss: 'high',
          alertLevel: 'elevated',
        },
      ],
      [{ readiness: 'ready_now' }, { readiness: 'ready_1_2_years' }],
    );
    expect(benchStrong.status).toBe('strong');
    expect(benchStrong.readyNowCount).toBe(1);
  });
});

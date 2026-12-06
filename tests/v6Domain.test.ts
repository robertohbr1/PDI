import { describe, expect, it } from 'vitest';
import {
  computeRecognitionRatio,
  evaluateFeedbackQuality,
  groupFeedbacksForPdi,
} from '../src/shared/feedbackCoach.js';

describe('Domínio v6 — Feedback Coach, Ratio e Agrupamento Feedback -> PDI', () => {
  it('penaliza rótulos vagos/enviesados e pontua feedback específico com feedforward pronto para PDI', () => {
    const weak = evaluateFeedbackQuality({
      kind: 'constructive',
      framework: 'sbi',
      situation: 'Trabalho',
      behavior: 'Você sempre é preguiçoso e difícil de lidar.',
      impact: 'Ruim.',
      feedforward: '',
      competencyId: null,
    });

    expect(weak.score).toBeLessThan(50);
    expect(weak.level).toBe('needs_specificity');
    expect(weak.biasMatches).toContain('sempre');
    expect(weak.biasMatches).toContain('preguiçoso(a)');
    expect(weak.biasMatches).toContain('difícil de lidar');
    expect(weak.readyForPdi).toBe(false);

    const strong = evaluateFeedbackQuality({
      kind: 'feedforward',
      framework: 'feedforward',
      situation:
        'Na reunião de revisão técnica do projeto Pix na quinta-feira.',
      behavior:
        'Apresentou os diagramas do serviço sem alinhar previamente as dependências com o time de dados.',
      impact:
        'Postergou a definição do contrato da API em 3 dias úteis e bloqueou a sprint seguinte.',
      feedforward:
        'Publicar o RFC com 48 horas de antecedência e validar contratos com Dados antes da review.',
      competencyId: 1,
      valuesTags: ['Excelência Técnica', 'Colaboração'],
    });

    expect(strong.score).toBeGreaterThanOrEqual(85);
    expect(strong.level).toBe('excellent');
    expect(strong.biasMatches).toHaveLength(0);
    expect(strong.readyForPdi).toBe(true);
  });

  it('calcula ratio reconhecimento:construtivo e agrupa feedbacks por competência priorizando severidade', () => {
    expect(computeRecognitionRatio(6, 2)).toBe(3);
    expect(computeRecognitionRatio(4, 0)).toBeNull();

    const groups = groupFeedbacksForPdi([
      {
        id: 1,
        competencyId: 10,
        competencyName: 'Comunicação Executiva',
        kind: 'constructive',
        severity: 'low',
        situation: 'Reunião A',
        behavior: 'Slide extenso',
        impact: 'Pouco tempo para perguntas',
        feedforward: 'Resumir em 1 página',
      },
      {
        id: 2,
        competencyId: 10,
        competencyName: 'Comunicação Executiva',
        kind: 'feedforward',
        severity: 'high',
        situation: 'Comitê Q4',
        behavior: 'Faltou síntese inicial',
        impact: 'Atraso na aprovação',
        feedforward: 'Aplicar estrutura piramidal',
      },
      {
        id: 3,
        competencyId: 20,
        competencyName: 'Arquitetura Distribuída',
        kind: 'constructive',
        severity: 'medium',
        situation: 'Sprint 12',
        behavior: 'Ausência de plano de rollback',
        impact: 'MTTR elevado',
        feedforward: 'Documentar runbook antes do deploy',
      },
    ]);

    expect(groups).toHaveLength(2);
    expect(groups[0]?.competencyName).toBe('Comunicação Executiva');
    expect(groups[0]?.highestSeverity).toBe('high');
    expect(groups[0]?.feedbacks).toHaveLength(2);
    expect(groups[1]?.competencyName).toBe('Arquitetura Distribuída');
  });
});

import { describe, expect, it } from 'vitest';
import { generateIcsCalendarEvent } from '../src/shared/icsGenerator.js';
import { scoreOpportunityForEmployee } from '../src/shared/opportunityMatchingRules.js';
import { computePdiVersionDiff, type PdiVersionSnapshot } from '../src/shared/pdiVersionDiff.js';
import { maskPiiText } from '../src/shared/piiMasking.js';
import { analyzePulseTrend, buildJourneyNudges } from '../src/shared/pulseRules.js';
import { evaluateSmartGoal } from '../src/shared/smartGoalRules.js';

describe('Domínio v7 — Regras Puras da Jornada Autoral e Ecossistema', () => {
  it('avalia critérios SMART corretamente para metas fortes e vagas', () => {
    const strong = evaluateSmartGoal({
      title: 'Liderar 2 iniciativas de arquitetura distribuída',
      successIndicator: 'Entregar 2 RFCs aprovados e reduzir latência em 25%',
      competency: 'Arquitetura de Software',
      dueDate: '2026-12-30',
      careerGoal: 'Atuar como referência em arquitetura distribuída',
    });
    expect(strong.level).toBe('strong');
    expect(strong.score).toBeGreaterThanOrEqual(85);
    expect(strong.criteria.specific).toBe(true);
    expect(strong.criteria.measurable).toBe(true);
    expect(strong.criteria.timeBound).toBe(true);

    const weak = evaluateSmartGoal({
      title: 'Melhorar',
      successIndicator: 'Ficar bom',
      competency: '',
    });
    expect(weak.level).toBe('needs_refinement');
    expect(weak.tips.length).toBeGreaterThanOrEqual(3);
  });

  it('detecta alerta de risco no pulso semanal e gera nudges priorizados', () => {
    const risk = analyzePulseTrend([
      { weekStart: '2026-12-07', moodScore: 2, confidenceScore: 2, blockers: 'Escopo instável' },
      { weekStart: '2026-11-30', moodScore: 2, confidenceScore: 2, blockers: 'Falta de tempo' },
    ]);
    expect(risk.status).toBe('risk_alert');

    const nudges = buildJourneyNudges({
      hasActivePdi: false,
      overdueActionsCount: 2,
      dueSoonActionsCount: 1,
      pendingFeedbackResponsesCount: 1,
      openBacklogCount: 3,
      lastPulseDate: null,
      upcomingOneOnOneCount: 1,
      upcomingOneOnOneWithoutEmployeeAgenda: true,
      referenceDate: '2026-12-08',
    });
    expect(nudges.some((n) => n.id === 'no-active-pdi')).toBe(true);
    expect(nudges.some((n) => n.id === 'pending-feedback-ack')).toBe(true);
    expect(nudges.some((n) => n.id === 'one-on-one-agenda')).toBe(true);
  });

  it('calcula diff estrutural entre versões de PDI', () => {
    const base: PdiVersionSnapshot = {
      title: 'PDI Inicial',
      careerGoal: 'Crescer em produto',
      careerAspirations: 'PM Sênior',
      motivators: 'Impacto',
      energyDrainers: 'Retrabalho',
      strengths: 'Análise',
      improvementAreas: 'Comunicação',
      status: 'draft',
      objectives: [
        {
          id: 1,
          title: 'Obj 1',
          competency: 'Analytics',
          priority: 'high',
          successIndicator: '2 dashboards',
          actions: [
            {
              id: 10,
              title: 'Ação 1',
              model702010: '70_experience',
              dueDate: '2026-12-20',
              status: 'not_started',
              progress: 0,
            },
          ],
        },
      ],
    };

    const next: PdiVersionSnapshot = {
      ...base,
      status: 'active',
      objectives: [
        {
          ...base.objectives[0]!,
          actions: [
            {
              ...base.objectives[0]!.actions[0]!,
              status: 'in_progress',
              progress: 50,
            },
          ],
        },
      ],
    };

    const diff = computePdiVersionDiff(1, base, 2, next);
    expect(diff.fieldChanges).toHaveLength(1);
    expect(diff.actions.modified).toHaveLength(1);
    expect(diff.totalChanges).toBe(2);
  });

  it('ranqueia oportunidades internas 70% por lacunas reais de competência', () => {
    const match = scoreOpportunityForEmployee(
      { competencyIds: [1, 2], hoursPerWeek: 4 },
      [
        {
          competencyId: 1,
          competencyName: 'Arquitetura',
          gap: 2,
          requiredLevel: 4,
          effectiveLevel: 2,
        },
      ],
    );
    expect(match.matchScore).toBeGreaterThanOrEqual(80);
    expect(match.matchedCompetencyNames).toContain('Arquitetura');
  });

  it('mascara PII (e-mail, CPF, telefone) e gera .ics RFC 5545 válido', () => {
    const masked = maskPiiText(
      'Contato joao@empresa.com.br CPF 123.456.789-00 tel (11) 99876-5432',
    );
    expect(masked.redactionsCount).toBe(3);
    expect(masked.maskedText).not.toContain('joao@empresa.com.br');
    expect(masked.maskedText).not.toContain('123.456.789-00');

    const ics = generateIcsCalendarEvent({
      uid: 'meeting-42',
      title: '1:1 Desenvolvimento',
      description: 'Pauta co-criada',
      startIso: '2026-12-15T15:00:00Z',
      durationMinutes: 45,
      organizerName: 'Rafael',
      attendeeName: 'Mariana',
    });
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('UID:meeting-42@pdihub.local');
    expect(ics).toContain('END:VCALENDAR');
  });
});

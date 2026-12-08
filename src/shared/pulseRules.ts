import { diffCalendarDays, getTodayIsoDate } from './pdiMetrics.js';

export type PulseTrendStatus = 'healthy' | 'attention' | 'risk_alert';

export interface PulseEntryInput {
  weekStart: string;
  moodScore: number;
  confidenceScore: number;
  blockers: string;
}

export interface PulseTrendAnalysis {
  status: PulseTrendStatus;
  averageMood: number | null;
  averageConfidence: number | null;
  summary: string;
}

export type JourneyNudgeSeverity = 'high' | 'medium' | 'info';

export interface JourneyNudge {
  id: string;
  severity: JourneyNudgeSeverity;
  title: string;
  description: string;
  ctaLabel: string;
  ctaPath: string;
}

export interface BuildJourneyNudgesInput {
  hasActivePdi: boolean;
  overdueActionsCount: number;
  dueSoonActionsCount: number;
  pendingFeedbackResponsesCount: number;
  openBacklogCount: number;
  lastPulseDate: string | null;
  upcomingOneOnOneCount: number;
  upcomingOneOnOneWithoutEmployeeAgenda: boolean;
  referenceDate?: string;
}

/**
 * Analisa os últimos pulsos semanais do avaliado e detecta tendência de atenção
 * ou alerta de risco (2 pulsos consecutivos baixos ou bloqueios recorrentes).
 */
export function analyzePulseTrend(
  pulses: ReadonlyArray<PulseEntryInput>,
): PulseTrendAnalysis {
  if (pulses.length === 0) {
    return {
      status: 'attention',
      averageMood: null,
      averageConfidence: null,
      summary: 'Nenhum pulso semanal registrado ainda.',
    };
  }

  const ordered = [...pulses].sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  const recent = ordered.slice(0, 4);
  const avgMood =
    Math.round((recent.reduce((acc, p) => acc + p.moodScore, 0) / recent.length) * 10) / 10;
  const avgConfidence =
    Math.round((recent.reduce((acc, p) => acc + p.confidenceScore, 0) / recent.length) * 10) / 10;

  const first = ordered[0];
  const second = ordered[1];

  const hasTwoLowMood =
    Boolean(first && second) && first!.moodScore <= 2 && second!.moodScore <= 2;
  const hasTwoLowConfidence =
    Boolean(first && second) && first!.confidenceScore <= 2 && second!.confidenceScore <= 2;
  const hasRecurringBlocker =
    Boolean(first && second) &&
    first!.blockers.trim().length > 0 &&
    second!.blockers.trim().length > 0;

  if (hasTwoLowMood || hasTwoLowConfidence || (hasRecurringBlocker && avgConfidence <= 2.5)) {
    return {
      status: 'risk_alert',
      averageMood: avgMood,
      averageConfidence: avgConfidence,
      summary:
        'Alerta de risco: dois pulsos seguidos indicam baixa confiança/energia ou bloqueios recorrentes. Recomenda-se alinhamento rápido no próximo 1:1.',
    };
  }

  if (
    (first && (first.moodScore <= 2 || first.confidenceScore <= 2 || first.blockers.trim().length > 0)) ||
    avgConfidence < 3.2
  ) {
    return {
      status: 'attention',
      averageMood: avgMood,
      averageConfidence: avgConfidence,
      summary:
        'Ponto de atenção: o último pulso sinalizou oscilação ou bloqueio que merece apoio do avaliador.',
    };
  }

  return {
    status: 'healthy',
    averageMood: avgMood,
    averageConfidence: avgConfidence,
    summary: 'Ritmo saudável: energia e confiança consistentes nos últimos pulsos.',
  };
}

/**
 * Gera nudges priorizados para a página inicial "Minha Jornada" do avaliado.
 */
export function buildJourneyNudges(input: BuildJourneyNudgesInput): JourneyNudge[] {
  const referenceDate = input.referenceDate ?? getTodayIsoDate();
  const nudges: JourneyNudge[] = [];

  if (!input.hasActivePdi) {
    nudges.push({
      id: 'no-active-pdi',
      severity: 'high',
      title: 'Crie seu PDI do ciclo atual',
      description:
        'Use o Wizard guiado para definir até 3 objetivos SMART, ações 70-20-10 e o apoio necessário do avaliador.',
      ctaLabel: 'Criar meu PDI',
      ctaPath: '/pdis/novo-wizard',
    });
  }

  if (input.overdueActionsCount > 0) {
    nudges.push({
      id: 'overdue-actions',
      severity: 'high',
      title: `${input.overdueActionsCount} ação(ões) vencida(s) no seu PDI`,
      description:
        'Atualize o progresso, registre evidências ou negocie novo prazo nos comentários com seu avaliador.',
      ctaLabel: 'Ver meu PDI',
      ctaPath: '/pdis',
    });
  }

  if (input.pendingFeedbackResponsesCount > 0) {
    nudges.push({
      id: 'pending-feedback-ack',
      severity: 'high',
      title: `${input.pendingFeedbackResponsesCount} feedback(s) 180° aguardando sua ciência/resposta`,
      description:
        'Leia os feedbacks compartilhados e envie os temas relevantes direto para seu Backlog de Desenvolvimento.',
      ctaLabel: 'Abrir Feedbacks 180°',
      ctaPath: '/estrategia-feedback',
    });
  }

  if (input.openBacklogCount > 0) {
    nudges.push({
      id: 'open-backlog',
      severity: 'medium',
      title: `${input.openBacklogCount} tema(s) no seu Backlog de Desenvolvimento`,
      description:
        'Transforme aprendizados de feedbacks e lacunas em objetivos SMART do seu PDI.',
      ctaLabel: 'Usar no Wizard',
      ctaPath: '/pdis/novo-wizard',
    });
  }

  const daysSincePulse =
    input.lastPulseDate !== null ? diffCalendarDays(referenceDate, input.lastPulseDate) : 999;
  if (daysSincePulse >= 7) {
    nudges.push({
      id: 'weekly-pulse-due',
      severity: 'medium',
      title: 'Hora do seu Pulso Semanal (1 minuto)',
      description:
        'Registre como está seu ritmo, confiança e eventuais bloqueios desta semana.',
      ctaLabel: 'Registrar Pulso',
      ctaPath: '/diario-pulso',
    });
  }

  if (input.upcomingOneOnOneCount > 0 && input.upcomingOneOnOneWithoutEmployeeAgenda) {
    nudges.push({
      id: 'one-on-one-agenda',
      severity: 'medium',
      title: 'Proponha sua pauta para o próximo 1:1',
      description:
        'Adicione tópicos de carreira, feedbacks ou bloqueios antes da conversa com seu avaliador.',
      ctaLabel: 'Preparar 1:1',
      ctaPath: '/1-on-1',
    });
  } else if (input.upcomingOneOnOneCount === 0) {
    nudges.push({
      id: 'schedule-one-on-one',
      severity: 'info',
      title: 'Agende seu próximo 1:1 de desenvolvimento',
      description:
        'Mantenha uma cadência quinzenal ou mensal com pauta co-criada com seu avaliador.',
      ctaLabel: 'Agendar 1:1',
      ctaPath: '/1-on-1',
    });
  }

  if (input.dueSoonActionsCount > 0) {
    nudges.push({
      id: 'due-soon-actions',
      severity: 'info',
      title: `${input.dueSoonActionsCount} ação(ões) vencem nos próximos 7 dias`,
      description: 'Revise evidências e registre reflexões no seu Diário de Aprendizagem.',
      ctaLabel: 'Abrir Diário',
      ctaPath: '/diario-pulso',
    });
  }

  return nudges;
}

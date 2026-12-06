import type {
  ContinuousFeedback,
  FeedbackCoachTip,
  FeedbackFramework,
  FeedbackKind,
  FeedbackQualityLevel,
  FeedbackQualityReport,
  FeedbackSeverity,
} from './feedbackTypes.js';

interface BiasPatternRule {
  label: string;
  regex: RegExp;
}

const BIAS_VAGUE_PATTERNS: readonly BiasPatternRule[] = [
  { label: 'sempre', regex: /\bsempre\b/i },
  { label: 'nunca', regex: /\bnunca\b/i },
  { label: 'preguiçoso(a)', regex: /\bpreguiços[oa]s?\b/i },
  { label: 'agressivo(a)', regex: /\bagressiv[oa]s?\b/i },
  { label: 'emocional', regex: /\bemocional(?:mente)?\b/i },
  { label: 'incompetente', regex: /\bincompetente\b/i },
  { label: 'arrogante', regex: /\barrogante\b/i },
  { label: 'difícil de lidar', regex: /\bdif[ií]cil de lidar\b/i },
  { label: 'falta de perfil', regex: /\bfalta de perfil\b/i },
  { label: 'não se importa', regex: /\bn[aã]o se importa\b/i },
  { label: 'desinteressado(a)', regex: /\bdesinteressad[oa]s?\b/i },
  { label: 'jeito estranho', regex: /\bjeito estranho\b/i },
  { label: 'fraco demais', regex: /\bfrac[oa] demais\b/i },
];

const SPECIFICITY_TIME_REGEX =
  /\b(reuni[aã]o|sprint|entrega|cliente|projeto|apresenta[cç][aã]o|review|rfc|incidente|p[oó]s-?mortem|semana|ontem|ter[cç]a|quarta|quinta|sexta|segunda|mensal|trimestral|comit[eê]|call)\b/i;

export interface EvaluateFeedbackQualityInput {
  kind: FeedbackKind;
  framework: FeedbackFramework;
  situation: string;
  behavior: string;
  impact: string;
  feedforward?: string;
  competencyId?: number | null;
  valuesTags?: readonly string[];
}

export function evaluateFeedbackQuality(
  input: EvaluateFeedbackQualityInput,
): FeedbackQualityReport {
  const situation = input.situation.trim();
  const behavior = input.behavior.trim();
  const impact = input.impact.trim();
  const feedforward = (input.feedforward ?? '').trim();
  const valuesTags = input.valuesTags ?? [];

  const combinedText = `${situation} ${behavior} ${impact} ${feedforward}`;
  const biasMatches: string[] = [];
  for (const rule of BIAS_VAGUE_PATTERNS) {
    if (rule.regex.test(combinedText)) {
      biasMatches.push(rule.label);
    }
  }

  const tips: FeedbackCoachTip[] = [];

  // 1. Situação / Contexto (até 25 pts)
  let situationScore = 0;
  if (situation.length >= 25) {
    situationScore += 16;
  } else if (situation.length >= 10) {
    situationScore += 9;
  } else if (situation.length > 0) {
    situationScore += 4;
  }
  if (SPECIFICITY_TIME_REGEX.test(situation) || /\d/.test(situation)) {
    situationScore += 9;
  } else if (situation.length > 0) {
    tips.push({
      field: 'situation',
      severity: 'info',
      message:
        'Ancore a situação com quando/onde aconteceu (ex.: sprint, reunião ou entrega específica).',
    });
  }

  // 2. Comportamento observável (até 25 pts, descontando termos vagos/rotuladores)
  let behaviorScore = 0;
  if (behavior.length >= 30) {
    behaviorScore = 25;
  } else if (behavior.length >= 15) {
    behaviorScore = 15;
    tips.push({
      field: 'behavior',
      severity: 'info',
      message:
        'Detalhe o comportamento observado com fatos concretos (o que foi feito ou dito).',
    });
  } else if (behavior.length > 0) {
    behaviorScore = 7;
    tips.push({
      field: 'behavior',
      severity: 'warning',
      message: 'Descrição de comportamento muito curta para embasar um PDI.',
    });
  }

  if (biasMatches.length > 0) {
    behaviorScore = Math.max(0, behaviorScore - biasMatches.length * 10);
    tips.push({
      field: 'bias',
      severity: 'warning',
      message: `Evite rótulos ou termos generalistas (${biasMatches.join(', ')}). Prefira descrever fatos observáveis.`,
    });
  }

  // 3. Impacto claro (até 25 pts)
  let impactScore = 0;
  if (impact.length >= 25) {
    impactScore = 25;
  } else if (impact.length >= 12) {
    impactScore = 15;
    tips.push({
      field: 'impact',
      severity: 'info',
      message:
        'Explicite o efeito no time, cliente ou métrica para dar clareza ao "porquê".',
    });
  } else if (impact.length > 0) {
    impactScore = 7;
  }

  // 4. Acionabilidade (Feedforward + Competência / Valores Culturais) (até 25 pts)
  let actionabilityScore = 0;
  if (input.kind === 'recognition') {
    actionabilityScore += valuesTags.length > 0 || input.competencyId ? 15 : 8;
    actionabilityScore += feedforward.length >= 10 || impact.length >= 30 ? 10 : 5;
    if (valuesTags.length === 0) {
      tips.push({
        field: 'context',
        severity: 'info',
        message:
          'Associe um valor cultural para fortalecer os pontos fortes no PDI.',
      });
    }
  } else {
    if (feedforward.length >= 20) {
      actionabilityScore += 15;
    } else if (feedforward.length >= 8) {
      actionabilityScore += 9;
    } else {
      tips.push({
        field: 'feedforward',
        severity: 'warning',
        message:
          'Adicione um próximo passo (Feedforward) para o motor gerar ações práticas 70% diretamente no PDI.',
      });
    }

    if (input.competencyId) {
      actionabilityScore += 10;
    } else {
      tips.push({
        field: 'context',
        severity: 'info',
        message:
          'Vincule uma competência do catálogo para agrupar o objetivo e sugerir mentores/treinamentos.',
      });
    }
  }

  const rawScore = Math.max(
    0,
    Math.min(100, situationScore + behaviorScore + impactScore + actionabilityScore),
  );

  let level: FeedbackQualityLevel = 'needs_specificity';
  if (rawScore >= 80 && biasMatches.length === 0) {
    level = 'excellent';
  } else if (rawScore >= 60) {
    level = 'good';
  }

  if (tips.length === 0) {
    tips.push({
      field: 'feedforward',
      severity: 'success',
      message:
        'Feedback específico, livre de vieses e pronto para orientar o desenvolvimento.',
    });
  }

  const readyForPdi =
    rawScore >= 65 &&
    biasMatches.length === 0 &&
    (feedforward.length >= 10 || Boolean(input.competencyId));

  return {
    score: rawScore,
    level,
    biasMatches,
    tips,
    readyForPdi,
  };
}

export function computeRecognitionRatio(
  recognitionCount: number,
  constructiveCount: number,
): number | null {
  if (constructiveCount <= 0) {
    return null;
  }
  return Math.round((recognitionCount / constructiveCount) * 10) / 10;
}

const SEVERITY_WEIGHT: Record<FeedbackSeverity, number> = {
  high: 3,
  medium: 2,
  low: 1,
};

export interface FeedbackPdiGroup<
  T extends Pick<
    ContinuousFeedback,
    | 'id'
    | 'competencyId'
    | 'competencyName'
    | 'kind'
    | 'severity'
    | 'situation'
    | 'behavior'
    | 'impact'
    | 'feedforward'
  >,
> {
  key: string;
  competencyId: number | null;
  competencyName: string;
  highestSeverity: FeedbackSeverity;
  feedbacks: T[];
  suggestedObjectiveTitle: string;
}

export function groupFeedbacksForPdi<
  T extends Pick<
    ContinuousFeedback,
    | 'id'
    | 'competencyId'
    | 'competencyName'
    | 'kind'
    | 'severity'
    | 'situation'
    | 'behavior'
    | 'impact'
    | 'feedforward'
  >,
>(feedbacks: ReadonlyArray<T>): Array<FeedbackPdiGroup<T>> {
  const groups = new Map<string, FeedbackPdiGroup<T>>();

  for (const fb of feedbacks) {
    const key =
      fb.competencyId !== null ? `comp_${fb.competencyId}` : `fb_${fb.id}`;
    const compName = fb.competencyName ?? 'Desenvolvimento Contínuo';
    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, {
        key,
        competencyId: fb.competencyId,
        competencyName: compName,
        highestSeverity: fb.severity,
        feedbacks: [fb],
        suggestedObjectiveTitle:
          fb.competencyId !== null
            ? `Evoluir ${compName} com base em feedback contínuo`
            : `Plano de ação: ${fb.situation.slice(0, 80)}`,
      });
      continue;
    }

    existing.feedbacks.push(fb);
    if (SEVERITY_WEIGHT[fb.severity] > SEVERITY_WEIGHT[existing.highestSeverity]) {
      existing.highestSeverity = fb.severity;
    }
  }

  return Array.from(groups.values()).sort(
    (a, b) =>
      SEVERITY_WEIGHT[b.highestSeverity] - SEVERITY_WEIGHT[a.highestSeverity] ||
      b.feedbacks.length - a.feedbacks.length ||
      a.competencyName.localeCompare(b.competencyName),
  );
}

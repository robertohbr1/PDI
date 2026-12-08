export type SmartGoalLevel = 'strong' | 'good' | 'needs_refinement';

export interface SmartGoalInput {
  title: string;
  successIndicator: string;
  competency: string;
  dueDate?: string;
  careerGoal?: string;
}

export interface SmartGoalCriteria {
  specific: boolean;
  measurable: boolean;
  achievable: boolean;
  relevant: boolean;
  timeBound: boolean;
}

export interface SmartGoalEvaluation {
  score: number;
  level: SmartGoalLevel;
  criteria: SmartGoalCriteria;
  tips: string[];
}

const ACTION_VERB_REGEX =
  /\b(desenvolver|liderar|estruturar|entregar|reduzir|aumentar|melhorar|implementar|conduzir|dominar|aplicar|criar|mentoriar|automatizar|elevar|padronizar|construir|aprimorar|capacitar|negociar|apresentar|consolidar)\b/i;

const MEASURABLE_REGEX =
  /(\d+|%|kpi|okr|nps|sla|meta|taxa|índice|tempo|prazo|nota|nível|score|entregas?|projetos?|sessões|apresentações|documentos?|revisões)/i;

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Avalia um objetivo de desenvolvimento sob os 5 critérios SMART (Específico,
 * Mensurável, Atingível, Relevante e Temporal) retornando pontuação e dicas acionáveis.
 */
export function evaluateSmartGoal(input: SmartGoalInput): SmartGoalEvaluation {
  const title = input.title.trim();
  const successIndicator = input.successIndicator.trim();
  const competency = input.competency.trim();
  const dueDate = (input.dueDate ?? '').trim();
  const careerGoal = (input.careerGoal ?? '').trim();

  const tips: string[] = [];

  const specific = title.length >= 12 && ACTION_VERB_REGEX.test(title);
  if (!specific) {
    tips.push(
      'Específico (S): comece com um verbo de ação claro e descreva exatamente o que será desenvolvido (mín. 12 caracteres).',
    );
  }

  const measurable = successIndicator.length >= 10 && MEASURABLE_REGEX.test(successIndicator);
  if (!measurable) {
    tips.push(
      'Mensurável (M): inclua um critério verificável no indicador de sucesso (ex.: número, %, nota, entrega ou frequência).',
    );
  }

  const achievable =
    title.length >= 8 &&
    title.length <= 140 &&
    !/\b(todos os|100% de tudo|impossível|infinito)\b/i.test(`${title} ${successIndicator}`);
  if (!achievable) {
    tips.push(
      'Atingível (A): mantenha o escopo focado em um resultado realista para o ciclo atual.',
    );
  }

  const relevant =
    competency.length >= 2 &&
    (careerGoal.length === 0 ||
      careerGoal
        .toLowerCase()
        .split(/\s+/)
        .some((word) => word.length >= 4 && `${title} ${competency}`.toLowerCase().includes(word)) ||
      competency.length >= 4);
  if (!relevant) {
    tips.push(
      'Relevante (R): vincule uma competência do catálogo alinhada ao seu objetivo de carreira.',
    );
  }

  const timeBound = ISO_DATE_REGEX.test(dueDate);
  if (!timeBound) {
    tips.push(
      'Temporal (T): defina uma data-alvo no formato AAAA-MM-DD (ou nas ações do objetivo) para acompanhar o ritmo.',
    );
  }

  let score = 0;
  if (specific) score += 25;
  else if (title.length >= 8) score += 10;

  if (measurable) score += 25;
  else if (successIndicator.length >= 8) score += 10;

  if (achievable) score += 15;
  if (relevant) score += 20;
  if (timeBound) score += 15;

  const normalizedScore = Math.max(0, Math.min(100, score));
  const level: SmartGoalLevel =
    normalizedScore >= 85 ? 'strong' : normalizedScore >= 60 ? 'good' : 'needs_refinement';

  return {
    score: normalizedScore,
    level,
    criteria: {
      specific,
      measurable,
      achievable,
      relevant,
      timeBound,
    },
    tips,
  };
}

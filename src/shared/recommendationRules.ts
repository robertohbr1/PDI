import type { MentorProfile, Training } from './learningTypes.js';
import type {
  PillarBalanceAlert,
  RecommendedMentor,
  RecommendedPracticeAction,
  RecommendedTraining,
} from './recommendationTypes.js';
import type { CompetencyCategory, Model702010Breakdown } from './types.js';

const PT_BR_STOPWORDS = new Set([
  'com',
  'para',
  'sem',
  'por',
  'das',
  'dos',
  'nas',
  'nos',
  'uma',
  'uns',
  'umas',
  'que',
  'como',
  'sobre',
  'entre',
]);

export function tokenizePtBr(text: string): string[] {
  const normalized = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const tokens = normalized
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !PT_BR_STOPWORDS.has(token));

  return Array.from(new Set(tokens));
}

export function scoreTrainingForCompetency(
  training: Training,
  competency: { id: number; name: string; category: CompetencyCategory },
  remainingBudget: number | null,
): RecommendedTraining | null {
  if (!training.active) {
    return null;
  }

  let score = 0;
  const reasons: string[] = [];

  if (training.competencyId === competency.id) {
    score += 100;
    reasons.push('Alinhado diretamente à competência');
  }

  const compTokens = tokenizePtBr(competency.name);
  const trainingTokens = new Set(
    tokenizePtBr(`${training.title} ${training.description}`),
  );
  let tokenMatches = 0;
  for (const token of compTokens) {
    if (trainingTokens.has(token)) {
      tokenMatches += 1;
    }
  }
  if (tokenMatches > 0) {
    score += tokenMatches * 20;
    if (training.competencyId !== competency.id) {
      reasons.push('Conteúdo relacionado ao tema');
    }
  }

  if (score === 0) {
    return null;
  }

  const fitsBudget =
    training.cost <= 0 ||
    remainingBudget === null ||
    training.cost <= remainingBudget;

  if (training.origin === 'internal' || training.cost === 0) {
    score += 15;
    reasons.push('Gratuito / Academia Interna');
  } else if (fitsBudget) {
    score += 10;
    reasons.push('Dentro do orçamento disponível');
  } else {
    score -= 25;
    reasons.push('Excede o saldo orçamentário atual');
  }

  return {
    trainingId: training.id,
    title: training.title,
    provider: training.provider,
    modality: training.modality,
    origin: training.origin,
    workloadHours: training.workloadHours,
    cost: training.cost,
    url: training.url,
    fitsBudget,
    matchReason: reasons.join(' · '),
    score,
  };
}

export function scoreMentorForCompetency(
  mentor: MentorProfile,
  competency: { name: string; category: CompetencyCategory },
  employeeId: number,
  targetDepartment: string,
): RecommendedMentor | null {
  if (mentor.employeeId === employeeId) {
    return null;
  }

  const compTokens = tokenizePtBr(competency.name);
  const mentorTokens = new Set(
    tokenizePtBr(`${mentor.mentorExpertise} ${mentor.role}`),
  );

  let tokenMatches = 0;
  for (const token of compTokens) {
    if (mentorTokens.has(token)) {
      tokenMatches += 1;
    }
  }

  const sameDepartment = mentor.department === targetDepartment;
  if (tokenMatches === 0 && !sameDepartment) {
    return null;
  }

  let score = tokenMatches * 30;
  const reasons: string[] = [];
  if (tokenMatches > 0) {
    reasons.push('Especialidade aderente à competência');
  }
  if (sameDepartment) {
    score += 20;
    reasons.push(`Mesmo departamento (${mentor.department})`);
  }

  const activeCount = mentor.activeMentorships.length;
  if (activeCount === 0) {
    score += 15;
    reasons.push('Agenda livre');
  } else if (activeCount <= 2) {
    score += 8;
    reasons.push(`${activeCount} mentoria(s) ativa(s)`);
  } else {
    score -= (activeCount - 2) * 10;
    reasons.push(`Carga elevada (${activeCount} mentorias)`);
  }

  return {
    employeeId: mentor.employeeId,
    name: mentor.name,
    role: mentor.role,
    department: mentor.department,
    mentorExpertise: mentor.mentorExpertise,
    activeMentorshipCount: activeCount,
    matchReason: reasons.join(' · '),
    score,
  };
}

export interface TemplatePracticeSource {
  title: string;
  description: string;
  templateName: string;
  dueOffsetDays: number;
}

export function buildPracticeSuggestions(
  competency: { id: number; name: string; category: CompetencyCategory },
  targetLevel: number,
  templatePracticeActions: ReadonlyArray<TemplatePracticeSource>,
): RecommendedPracticeAction[] {
  const results: RecommendedPracticeAction[] = [];

  for (const tplAction of templatePracticeActions.slice(0, 2)) {
    results.push({
      title: tplAction.title,
      description: tplAction.description,
      source: 'template',
      sourceName: tplAction.templateName,
      suggestedDueOffsetDays: tplAction.dueOffsetDays,
    });
  }

  const playbookByCategory: Record<
    CompetencyCategory,
    Array<{ title: string; description: string; offset: number }>
  > = {
    technical: [
      {
        title: `Liderar entrega prática em ${competency.name}`,
        description: `Assumir iniciativa real aplicando ${competency.name} até atingir nível ${targetLevel}/5, registrando documento técnico ou RFC.`,
        offset: 45,
      },
      {
        title: `Conduzir revisão técnica de pares sobre ${competency.name}`,
        description: `Apresentar lições aprendidas e padrões recomendados para o squad após aplicação prática.`,
        offset: 60,
      },
    ],
    leadership: [
      {
        title: `Conduzir ritual ou iniciativa transversal em ${competency.name}`,
        description: `Assumir facilitação e acompanhamento de entregas com feedback estruturado para alcançar nível ${targetLevel}/5.`,
        offset: 45,
      },
      {
        title: `Mentorar colega júnior aplicando ${competency.name}`,
        description: `Praticar delegação, acompanhamento semanal e registro de evolução conjunta.`,
        offset: 60,
      },
    ],
    business: [
      {
        title: `Estruturar business case ligado a ${competency.name}`,
        description: `Conectar métricas de negócio e recomendações práticas em iniciativa do ciclo (meta nível ${targetLevel}/5).`,
        offset: 45,
      },
      {
        title: `Apresentar análise de impacto de ${competency.name} em fórum de decisão`,
        description: `Consolidar dados, premissas e plano de execução junto às áreas parceiras.`,
        offset: 60,
      },
    ],
    behavioral: [
      {
        title: `Assumir mediação/apresentação crítica usando ${competency.name}`,
        description: `Praticar em contexto real com alinhamento prévio de expectativas e coleta de feedback pós-sessão (meta ${targetLevel}/5).`,
        offset: 45,
      },
      {
        title: `Facilitar retrospectiva ou alinhamento interáreas sobre ${competency.name}`,
        description: `Documentar combinados claros e indicadores de acompanhamento com o time.`,
        offset: 60,
      },
    ],
  };

  for (const item of playbookByCategory[competency.category]) {
    if (results.length >= 3) {
      break;
    }
    const alreadyExists = results.some(
      (existing) => existing.title.toLowerCase() === item.title.toLowerCase(),
    );
    if (!alreadyExists) {
      results.push({
        title: item.title,
        description: item.description,
        source: 'playbook',
        sourceName: 'Playbook 70-20-10',
        suggestedDueOffsetDays: item.offset,
      });
    }
  }

  return results;
}

export function evaluate702010BalanceAlerts(
  breakdown: Model702010Breakdown,
): PillarBalanceAlert[] {
  const alerts: PillarBalanceAlert[] = [];

  if (breakdown.totalActions === 0) {
    alerts.push({
      pillar: '70_experience',
      severity: 'warning',
      message: 'Este PDI ainda não possui ações cadastradas.',
      recommendedActionHint:
        'Comece incluindo ao menos uma ação prática (70%) vinculada ao desafio principal do ciclo.',
    });
    return alerts;
  }

  if (breakdown.experience70.percent < 50) {
    alerts.push({
      pillar: '70_experience',
      severity: 'warning',
      message: `Ações práticas (70%) representam apenas ${breakdown.experience70.percent}% do plano.`,
      recommendedActionHint:
        'Adicione entregas reais no trabalho (projetos, RFCs ou liderança de rituais) para equilibrar o 70-20-10.',
    });
  }

  if (breakdown.social20.count === 0) {
    alerts.push({
      pillar: '20_social',
      severity: 'warning',
      message: 'Nenhuma ação de mentoria ou troca (20%) foi incluída ainda.',
      recommendedActionHint:
        'Vincule um(a) mentor(a) interno(a) ou sessão de shadowing para acelerar a curva de aprendizado.',
    });
  }

  if (breakdown.formal10.count === 0) {
    alerts.push({
      pillar: '10_formal',
      severity: 'info',
      message: 'Nenhuma ação de aprendizagem formal (10%) foi incluída.',
      recommendedActionHint:
        'Considere selecionar um curso aderente do catálogo (priorizando Academia Interna quando aplicável).',
    });
  }

  return alerts;
}

import type { DatabaseSync } from 'node:sqlite';
import type {
  AiRefineSmartInput,
  AiRewriteFeedbackInput,
  AiSuggestAgendaInput,
  AiSummarizeFeedbacksInput,
} from '../../shared/ecosystemSchemas.js';
import type {
  AiAgendaSuggestionResult,
  AiFeedbackSummaryResult,
  AiRefineSmartResult,
  AiRewriteFeedbackResult,
} from '../../shared/ecosystemTypes.js';
import { maskPiiText } from '../../shared/piiMasking.js';
import { HttpError } from '../middleware/errorHandler.js';
import { EmployeeJourneyRepository } from '../repositories/employeeJourneyRepository.js';
import { EmployeeRepository } from '../repositories/employeeRepository.js';
import { FeedbackRepository } from '../repositories/feedbackRepository.js';
import { IntegrationRepository } from '../repositories/integrationRepository.js';
import { PdiRepository } from '../repositories/pdiRepository.js';

export interface AiProvider {
  readonly name: string;
  refineSmart(input: {
    title: string;
    successIndicator: string;
    competency: string;
    careerGoal: string;
    dueDate?: string;
  }): Promise<Omit<AiRefineSmartResult, 'provider' | 'piiRedactionsCount'>>;
  summarizeFeedbacks(input: {
    employeeName: string;
    items: Array<{ kind: string; competency: string; situation: string; behavior: string; impact: string; feedforward: string }>;
  }): Promise<Omit<AiFeedbackSummaryResult, 'provider' | 'piiRedactionsCount'>>;
  suggestAgenda(input: {
    employeeName: string;
    pdiTitle: string | null;
    overdueCount: number;
    lastBlockers: string;
    pendingFeedbackCount: number;
  }): Promise<Omit<AiAgendaSuggestionResult, 'provider' | 'piiRedactionsCount'>>;
  rewriteFeedback(input: {
    situation: string;
    behavior: string;
    impact: string;
    feedforward: string;
  }): Promise<Omit<AiRewriteFeedbackResult, 'provider' | 'piiRedactionsCount'>>;
}

const BIAS_REPLACEMENTS: Array<{ regex: RegExp; replacement: string; note: string }> = [
  { regex: /\bsempre\b/gi, replacement: 'com frequência nas últimas entregas', note: 'Substituído "sempre" por frequência observável' },
  { regex: /\bnunca\b/gi, replacement: 'ainda não ocorreu nas últimas entregas', note: 'Substituído "nunca" por fato temporal' },
  { regex: /\bagressiv[oa]s?\b/gi, replacement: 'direto em excesso durante a divergência', note: 'Removido rótulo "agressivo" em favor de comportamento' },
  { regex: /\bincompetente\b/gi, replacement: 'com lacuna técnica neste tópico', note: 'Removido julgamento pessoal' },
  { regex: /\bpreguiços[oa]s?\b/gi, replacement: 'com baixa cadência de atualizações', note: 'Removido rótulo pessoal' },
  { regex: /\barrogante\b/gi, replacement: 'pouco aberto a contrapontos na discussão', note: 'Focado no comportamento em reunião' },
];

export class HeuristicAiProvider implements AiProvider {
  readonly name = 'local-heuristic-coach';

  async refineSmart(input: {
    title: string;
    successIndicator: string;
    competency: string;
    careerGoal: string;
    dueDate?: string;
  }): Promise<Omit<AiRefineSmartResult, 'provider' | 'piiRedactionsCount'>> {
    const cleanTitle = input.title.trim();
    const startsWithVerb =
      /^(desenvolver|liderar|estruturar|entregar|reduzir|aumentar|melhorar|implementar|conduzir|dominar|aplicar|criar|mentoriar)/i.test(
        cleanTitle,
      );
    const improvedTitle = startsWithVerb
      ? cleanTitle
      : `Desenvolver ${input.competency} por meio de ${cleanTitle.charAt(0).toLowerCase()}${cleanTitle.slice(1)}`;

    const indicatorBase = input.successIndicator.trim();
    const hasMetric = /(\d+|%|nps|sla|meta|entregas?|projetos?)/i.test(indicatorBase);
    const dateSuffix = input.dueDate ? ` até ${input.dueDate}` : ' até o fim do ciclo';
    const improvedSuccessIndicator = hasMetric
      ? `${indicatorBase}${indicatorBase.includes('até') ? '' : dateSuffix}`
      : `Entregar pelo menos 2 iniciativas práticas de ${input.competency} validadas com o avaliador (nota >= 4/5)${dateSuffix}`;

    return {
      improvedTitle: improvedTitle.slice(0, 175),
      improvedSuccessIndicator: improvedSuccessIndicator.slice(0, 290),
      rationale:
        'Objetivo estruturado com verbo de ação específico, critério verificável e horizonte temporal alinhado ao ciclo.',
    };
  }

  async summarizeFeedbacks(input: {
    employeeName: string;
    items: Array<{ kind: string; competency: string; situation: string; behavior: string; impact: string; feedforward: string }>;
  }): Promise<Omit<AiFeedbackSummaryResult, 'provider' | 'piiRedactionsCount'>> {
    if (input.items.length === 0) {
      return {
        summary: `${input.employeeName} ainda não possui feedbacks 180° compartilhados para sumarização.`,
        strengths: [],
        developmentThemes: [],
        suggestedActions702010: [],
      };
    }

    const strengths = input.items
      .filter((i) => i.kind === 'recognition')
      .map((i) => `${i.competency}: ${i.impact}`)
      .slice(0, 4);

    const developmentThemes = Array.from(
      new Set(
        input.items
          .filter((i) => i.kind !== 'recognition')
          .map((i) => `${i.competency}: ${i.feedforward || i.behavior}`),
      ),
    ).slice(0, 4);

    const suggestedActions702010 = [
      '70% Prática: aplicar os feedforwards recebidos na próxima entrega crítica do squad.',
      '20% Trocas: levar os principais aprendizados e dúvidas para o próximo 1:1 com o avaliador.',
      '10% Formal: selecionar 1 curso ou leitura direcionada para a competência com maior recorrência.',
    ];

    return {
      summary: `Síntese de ${input.items.length} feedback(s) 180° de ${input.employeeName}: ${strengths.length} reconhecimento(s) e ${developmentThemes.length} frente(s) de evolução mapeadas.`,
      strengths,
      developmentThemes,
      suggestedActions702010,
    };
  }

  async suggestAgenda(input: {
    employeeName: string;
    pdiTitle: string | null;
    overdueCount: number;
    lastBlockers: string;
    pendingFeedbackCount: number;
  }): Promise<Omit<AiAgendaSuggestionResult, 'provider' | 'piiRedactionsCount'>> {
    const topics: Array<{ title: string; notes: string }> = [
      {
        title: input.pdiTitle
          ? `Progresso e próximos passos no PDI "${input.pdiTitle}"`
          : 'Definição das prioridades de desenvolvimento para o ciclo',
        notes:
          input.overdueCount > 0
            ? `Repactuar ${input.overdueCount} ação(ões) com prazo vencido e revisar apoios necessários.`
            : 'Revisar aprendizados recentes e próximos marcos 70-20-10.',
      },
    ];

    if (input.lastBlockers.trim()) {
      topics.push({
        title: 'Destravar bloqueios sinalizados no último Pulso Semanal',
        notes: input.lastBlockers,
      });
    }

    if (input.pendingFeedbackCount > 0) {
      topics.push({
        title: `Alinhar ${input.pendingFeedbackCount} feedback(s) 180° recente(s)`,
        notes: 'Converter os principais aprendizados em itens do Backlog de Desenvolvimento.',
      });
    }

    topics.push({
      title: 'Espaço de carreira e conquistas (Brag Document)',
      notes: 'Compartilhar conquistas recentes e solicitar exposição em projetos estratégicos.',
    });

    return {
      topics,
      openingPrompt: `Como ${input.employeeName} avalia sua energia e foco de aprendizado nesta quinzena?`,
    };
  }

  async rewriteFeedback(input: {
    situation: string;
    behavior: string;
    impact: string;
    feedforward: string;
  }): Promise<Omit<AiRewriteFeedbackResult, 'provider' | 'piiRedactionsCount'>> {
    const improvementsApplied: string[] = [];
    const rewriteText = (value: string): string => {
      let next = value.trim();
      for (const rule of BIAS_REPLACEMENTS) {
        if (rule.regex.test(next)) {
          next = next.replace(rule.regex, rule.replacement);
          improvementsApplied.push(rule.note);
        }
      }
      return next;
    };

    const rewrittenSituation = rewriteText(input.situation);
    const rewrittenBehavior = rewriteText(input.behavior);
    const rewrittenImpact = rewriteText(input.impact);
    let rewrittenFeedforward = rewriteText(input.feedforward);

    if (!rewrittenFeedforward) {
      rewrittenFeedforward =
        'Nos próximos ciclos, alinhar previamente as expectativas e revisar o plano de ação no próximo 1:1.';
      improvementsApplied.push('Adicionado próximo passo acionável (Feedforward)');
    }

    if (improvementsApplied.length === 0) {
      improvementsApplied.push('Texto já objetivo; preservado o foco em fatos observáveis e impacto.');
    }

    return {
      rewrittenSituation,
      rewrittenBehavior,
      rewrittenImpact,
      rewrittenFeedforward,
      improvementsApplied: Array.from(new Set(improvementsApplied)),
    };
  }
}

export class OpenAiCompatibleAiProvider implements AiProvider {
  readonly name = 'openai-compatible';
  private readonly fallback = new HeuristicAiProvider();

  constructor(
    private readonly apiKey: string,
    private readonly baseUrl: string = process.env.PDI_AI_BASE_URL ?? 'https://api.openai.com/v1',
    private readonly model: string = process.env.PDI_AI_MODEL ?? 'gpt-4o-mini',
  ) {}

  private async askJson<T>(systemPrompt: string, userPrompt: string): Promise<T | null> {
    try {
      const response = await fetch(`${this.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: this.model,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!response.ok) return null;
      const data = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const raw = data.choices?.[0]?.message?.content;
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  async refineSmart(input: {
    title: string;
    successIndicator: string;
    competency: string;
    careerGoal: string;
    dueDate?: string;
  }) {
    const parsed = await this.askJson<
      Omit<AiRefineSmartResult, 'provider' | 'piiRedactionsCount'>
    >(
      'Você é um coach de PDI em PT-BR. Responda JSON com improvedTitle, improvedSuccessIndicator e rationale.',
      JSON.stringify(input),
    );
    return parsed?.improvedTitle ? parsed : this.fallback.refineSmart(input);
  }

  async summarizeFeedbacks(input: {
    employeeName: string;
    items: Array<{ kind: string; competency: string; situation: string; behavior: string; impact: string; feedforward: string }>;
  }) {
    const parsed = await this.askJson<
      Omit<AiFeedbackSummaryResult, 'provider' | 'piiRedactionsCount'>
    >(
      'Resuma feedbacks 180° em PT-BR. Responda JSON com summary, strengths (array), developmentThemes (array), suggestedActions702010 (array).',
      JSON.stringify(input),
    );
    return parsed?.summary ? parsed : this.fallback.summarizeFeedbacks(input);
  }

  async suggestAgenda(input: {
    employeeName: string;
    pdiTitle: string | null;
    overdueCount: number;
    lastBlockers: string;
    pendingFeedbackCount: number;
  }) {
    const parsed = await this.askJson<
      Omit<AiAgendaSuggestionResult, 'provider' | 'piiRedactionsCount'>
    >(
      'Sugira pauta de 1:1 em PT-BR. Responda JSON com openingPrompt e topics ([{title, notes}]).',
      JSON.stringify(input),
    );
    return parsed?.topics ? parsed : this.fallback.suggestAgenda(input);
  }

  async rewriteFeedback(input: {
    situation: string;
    behavior: string;
    impact: string;
    feedforward: string;
  }) {
    const parsed = await this.askJson<
      Omit<AiRewriteFeedbackResult, 'provider' | 'piiRedactionsCount'>
    >(
      'Reescreva feedback 180° sem vieses em PT-BR. Responda JSON com rewrittenSituation, rewrittenBehavior, rewrittenImpact, rewrittenFeedforward e improvementsApplied (array).',
      JSON.stringify(input),
    );
    return parsed?.rewrittenBehavior ? parsed : this.fallback.rewriteFeedback(input);
  }
}

export function resolveDefaultAiProvider(): AiProvider {
  const apiKey = process.env.PDI_AI_API_KEY?.trim();
  return apiKey ? new OpenAiCompatibleAiProvider(apiKey) : new HeuristicAiProvider();
}

export class AiAssistantService {
  private readonly provider: AiProvider;
  private readonly integrations: IntegrationRepository;
  private readonly feedbacks: FeedbackRepository;
  private readonly employees: EmployeeRepository;
  private readonly pdis: PdiRepository;
  private readonly journey: EmployeeJourneyRepository;

  constructor(private readonly db: DatabaseSync, provider?: AiProvider) {
    this.provider = provider ?? resolveDefaultAiProvider();
    this.integrations = new IntegrationRepository(db);
    this.feedbacks = new FeedbackRepository(db);
    this.employees = new EmployeeRepository(db);
    this.pdis = new PdiRepository(db);
    this.journey = new EmployeeJourneyRepository(db);
  }

  private assertOptIn(optIn: boolean): void {
    if (!optIn) {
      throw new HttpError(
        400,
        'AI_OPT_IN_REQUIRED',
        'O uso do assistente de IA requer consentimento explícito (opt-in) do usuário.',
      );
    }
  }

  async refineSmart(input: AiRefineSmartInput): Promise<AiRefineSmartResult> {
    this.assertOptIn(input.optIn);
    const maskedTitle = maskPiiText(input.title);
    const maskedIndicator = maskPiiText(input.successIndicator);
    const maskedGoal = maskPiiText(input.careerGoal);
    const piiRedactionsCount =
      maskedTitle.redactionsCount + maskedIndicator.redactionsCount + maskedGoal.redactionsCount;

    const result = await this.provider.refineSmart({
      title: maskedTitle.maskedText,
      successIndicator: maskedIndicator.maskedText,
      competency: input.competency,
      careerGoal: maskedGoal.maskedText,
      dueDate: input.dueDate,
    });

    this.integrations.recordAiInteraction({
      feature: 'refine_smart_goal',
      actorName: input.actorName,
      actorRole: input.actorRole,
      provider: this.provider.name,
      piiRedactionsCount,
      promptPreview: maskedTitle.maskedText,
      responsePreview: result.improvedTitle,
    });

    return { ...result, provider: this.provider.name, piiRedactionsCount };
  }

  async summarizeFeedbacks(input: AiSummarizeFeedbacksInput): Promise<AiFeedbackSummaryResult> {
    this.assertOptIn(input.optIn);
    const employee = this.employees.getById(input.employeeId);
    if (!employee) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }

    const list = this.feedbacks.listFeedbacks({
      employeeId: input.employeeId,
      viewerRole: 'employee',
    });

    let piiRedactionsCount = 0;
    const maskedItems = list.map((fb) => {
      const s = maskPiiText(fb.situation);
      const b = maskPiiText(fb.behavior);
      const i = maskPiiText(fb.impact);
      const ff = maskPiiText(fb.feedforward);
      piiRedactionsCount +=
        s.redactionsCount + b.redactionsCount + i.redactionsCount + ff.redactionsCount;
      return {
        kind: fb.kind,
        competency: fb.competencyName ?? 'Desenvolvimento Geral',
        situation: s.maskedText,
        behavior: b.maskedText,
        impact: i.maskedText,
        feedforward: ff.maskedText,
      };
    });

    const result = await this.provider.summarizeFeedbacks({
      employeeName: employee.name,
      items: maskedItems,
    });

    this.integrations.recordAiInteraction({
      feature: 'summarize_feedbacks',
      actorName: input.actorName,
      actorRole: input.actorRole,
      provider: this.provider.name,
      piiRedactionsCount,
      promptPreview: `Sumarizar ${list.length} feedbacks de ${employee.name}`,
      responsePreview: result.summary,
    });

    return { ...result, provider: this.provider.name, piiRedactionsCount };
  }

  async suggestAgenda(input: AiSuggestAgendaInput): Promise<AiAgendaSuggestionResult> {
    this.assertOptIn(input.optIn);
    const employee = this.employees.getById(input.employeeId);
    if (!employee) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }

    const pdiList = this.pdis.listSummaries({ employeeId: input.employeeId, excludePip: true });
    const targetPdi =
      (input.pdiId ? pdiList.find((p) => p.id === input.pdiId) : undefined) ?? pdiList[0] ?? null;

    const latestPulse = this.journey.listPulses(input.employeeId)[0];
    const maskedBlockers = maskPiiText(latestPulse?.blockers ?? '');
    const pendingFeedbacks = this.feedbacks
      .listFeedbacks({ employeeId: input.employeeId, viewerRole: 'employee' })
      .filter((f) => !f.acknowledgedAt).length;

    const result = await this.provider.suggestAgenda({
      employeeName: employee.name,
      pdiTitle: targetPdi?.title ?? null,
      overdueCount: targetPdi?.overdueActions ?? 0,
      lastBlockers: maskedBlockers.maskedText,
      pendingFeedbackCount: pendingFeedbacks,
    });

    this.integrations.recordAiInteraction({
      feature: 'generate_one_on_one_agenda',
      actorName: input.actorName,
      actorRole: input.actorRole,
      provider: this.provider.name,
      piiRedactionsCount: maskedBlockers.redactionsCount,
      promptPreview: `Sugerir pauta 1:1 para ${employee.name}`,
      responsePreview: result.topics.map((t) => t.title).join(' | '),
    });

    return {
      ...result,
      provider: this.provider.name,
      piiRedactionsCount: maskedBlockers.redactionsCount,
    };
  }

  async rewriteFeedback(input: AiRewriteFeedbackInput): Promise<AiRewriteFeedbackResult> {
    this.assertOptIn(input.optIn);
    const s = maskPiiText(input.situation);
    const b = maskPiiText(input.behavior);
    const i = maskPiiText(input.impact);
    const ff = maskPiiText(input.feedforward);
    const piiRedactionsCount =
      s.redactionsCount + b.redactionsCount + i.redactionsCount + ff.redactionsCount;

    const result = await this.provider.rewriteFeedback({
      situation: s.maskedText,
      behavior: b.maskedText,
      impact: i.maskedText,
      feedforward: ff.maskedText,
    });

    this.integrations.recordAiInteraction({
      feature: 'rewrite_feedback_tone',
      actorName: input.actorName,
      actorRole: input.actorRole,
      provider: this.provider.name,
      piiRedactionsCount,
      promptPreview: b.maskedText,
      responsePreview: result.rewrittenBehavior,
    });

    return { ...result, provider: this.provider.name, piiRedactionsCount };
  }
}

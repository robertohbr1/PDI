import type { PdiPlanType, PersonaRole, PriorityLevel } from './types.js';

export type FeedbackKind =
  | 'recognition'
  | 'constructive'
  | 'feedforward'
  | 'coaching';

export const FEEDBACK_KIND_LABELS: Record<FeedbackKind, string> = {
  recognition: 'Reconhecimento / Kudos',
  constructive: 'Feedback Construtivo',
  feedforward: 'Feedforward (Foco no Futuro)',
  coaching: 'Coaching & Direcionamento',
};

export type FeedbackFramework =
  | 'sbi'
  | 'feedforward'
  | 'start_stop_continue'
  | 'cnv';

export const FEEDBACK_FRAMEWORK_LABELS: Record<FeedbackFramework, string> = {
  sbi: 'SBI (Situação · Comportamento · Impacto)',
  feedforward: 'SBI + Feedforward (Próximo Passo)',
  start_stop_continue: 'Start / Stop / Continue',
  cnv: 'Comunicação Não-Violenta (CNV)',
};

export interface FeedbackFrameworkFieldLabels {
  situationLabel: string;
  situationPlaceholder: string;
  behaviorLabel: string;
  behaviorPlaceholder: string;
  impactLabel: string;
  impactPlaceholder: string;
  feedforwardLabel: string;
  feedforwardPlaceholder: string;
}

export const FEEDBACK_FRAMEWORK_FIELD_LABELS: Record<
  FeedbackFramework,
  FeedbackFrameworkFieldLabels
> = {
  sbi: {
    situationLabel: 'Situação (onde e quando ocorreu)',
    situationPlaceholder:
      'Ex.: Na reunião de revisão técnica do projeto Pix na quarta-feira...',
    behaviorLabel: 'Comportamento observado (fatos e falas)',
    behaviorPlaceholder:
      'Ex.: Apresentou os dados sem validar as dependências com o time de dados...',
    impactLabel: 'Impacto gerado (no time, cliente ou entrega)',
    impactPlaceholder:
      'Ex.: Postergou a decisão de arquitetura em 3 dias e gerou retrabalho...',
    feedforwardLabel: 'Próximo passo / Feedforward (recomendado para gerar PDI)',
    feedforwardPlaceholder:
      'Ex.: Nas próximas entregas, alinhar o RFC 48h antes com o time de dados.',
  },
  feedforward: {
    situationLabel: 'Contexto atual / Oportunidade observada',
    situationPlaceholder:
      'Ex.: Durante a preparação do próximo ciclo de entregas enterprise...',
    behaviorLabel: 'Comportamento / Prática atual observada',
    behaviorPlaceholder:
      'Ex.: Assumiu todas as decisões críticas sem delegar partes aos pares...',
    impactLabel: 'Por que evoluir (impacto esperado no próximo desafio)',
    impactPlaceholder:
      'Ex.: Aumenta o risco de gargalo e reduz autonomia do squad...',
    feedforwardLabel: 'Feedforward — Ação concreta para o próximo passo',
    feedforwardPlaceholder:
      'Ex.: Delegar a facilitação das reviews quinzenais e aplicar coaching com o squad.',
  },
  start_stop_continue: {
    situationLabel: 'Contexto / Ciclo ou projeto de referência',
    situationPlaceholder:
      'Ex.: Ao longo da sprint de lançamento do módulo financeiro...',
    behaviorLabel: 'Stop / Start — O que parar de fazer e o que começar',
    behaviorPlaceholder:
      'Ex.: Parar de responder demandas urgentes fora do backlog sem triagem; começar a negociar prazos com Product Ops...',
    impactLabel: 'Continue — O que manter pelo impacto positivo gerado',
    impactPlaceholder:
      'Ex.: Continuar conduzindo os alinhamentos diários de forma objetiva e colaborativa...',
    feedforwardLabel: 'Compromisso prático para o próximo ciclo / PDI',
    feedforwardPlaceholder:
      'Ex.: Implantar ritual semanal de triagem de escopo com stakeholders.',
  },
  cnv: {
    situationLabel: 'Observação (fatos sem julgamento)',
    situationPlaceholder:
      'Ex.: Nos últimos dois alinhamentos de status do cliente X...',
    behaviorLabel: 'Comportamento / Necessidade ou Valor envolvido',
    behaviorPlaceholder:
      'Ex.: As entregas ocorreram sem atualização prévia no painel; precisamos de previsibilidade e transparência...',
    impactLabel: 'Sentimento e Impacto no trabalho',
    impactPlaceholder:
      'Ex.: Gera insegurança na liderança ao posicionar prazos ao cliente...',
    feedforwardLabel: 'Pedido claro / Acordo de desenvolvimento',
    feedforwardPlaceholder:
      'Ex.: Atualizar o status semanal toda quinta às 16h e sinalizar riscos com 48h.',
  },
};

export type FeedbackVisibility = 'shared' | 'draft' | 'private_manager_hr';

export const FEEDBACK_VISIBILITY_LABELS: Record<FeedbackVisibility, string> = {
  shared: 'Compartilhado (180°)',
  draft: 'Rascunho (Somente autor)',
  private_manager_hr: 'Anotação Privada (Gestão/RH)',
};

export type FeedbackDirection =
  | 'manager_to_employee'
  | 'employee_to_manager'
  | 'hr_to_employee'
  | 'self_reflection';

export const FEEDBACK_DIRECTION_LABELS: Record<FeedbackDirection, string> = {
  manager_to_employee: 'Gestor → Colaborador (180°)',
  employee_to_manager: 'Colaborador → Gestor (Upward 180°)',
  hr_to_employee: 'RH → Colaborador (180°)',
  self_reflection: 'Autorreflexão',
};

export type FeedbackSeverity = 'low' | 'medium' | 'high';

export const FEEDBACK_SEVERITY_LABELS: Record<FeedbackSeverity, string> = {
  low: 'Informativo / Baixa',
  medium: 'Relevante / Média',
  high: 'Prioritário para PDI / Alta',
};

export type FeedbackRequestStatus = 'pending' | 'fulfilled' | 'declined';

export const FEEDBACK_REQUEST_STATUS_LABELS: Record<
  FeedbackRequestStatus,
  string
> = {
  pending: 'Aguardando resposta',
  fulfilled: 'Respondido',
  declined: 'Recusado',
};

export const CULTURAL_VALUE_OPTIONS: readonly string[] = [
  'Ownership',
  'Foco no Cliente',
  'Colaboração',
  'Excelência Técnica',
  'Transparência',
  'Inovação',
  'Segurança Psicológica',
  'Orientação a Dados',
];

export type FeedbackQualityLevel = 'excellent' | 'good' | 'needs_specificity';

export interface FeedbackCoachTip {
  field: 'situation' | 'behavior' | 'impact' | 'feedforward' | 'bias' | 'context';
  severity: 'info' | 'warning' | 'success';
  message: string;
}

export interface FeedbackQualityReport {
  score: number;
  level: FeedbackQualityLevel;
  biasMatches: string[];
  tips: FeedbackCoachTip[];
  readyForPdi: boolean;
}

export interface ContinuousFeedback {
  id: number;
  employeeId: number;
  employeeName: string;
  employeeDepartment: string;
  authorName: string;
  authorRole: PersonaRole;
  kind: FeedbackKind;
  framework: FeedbackFramework;
  visibility: FeedbackVisibility;
  direction: FeedbackDirection;
  severity: FeedbackSeverity;
  competencyId: number | null;
  competencyName: string | null;
  cycleId: number | null;
  cycleName: string | null;
  requestId: number | null;
  situation: string;
  behavior: string;
  impact: string;
  feedforward: string;
  valuesTags: string[];
  acknowledgedAt: string | null;
  acknowledgedBy: string;
  employeeResponse: string;
  employeeRespondedAt: string | null;
  helpfulRating: number | null;
  qualityScore: number;
  convertedObjectiveId: number | null;
  convertedPdiId: number | null;
  linkedPdiIds: number[];
  createdAt: string;
  updatedAt: string;
}

export interface FeedbackRequest {
  id: number;
  requesterEmployeeId: number;
  requesterEmployeeName: string;
  requesterDepartment: string;
  responderName: string;
  responderRole: PersonaRole;
  cycleId: number | null;
  cycleName: string | null;
  competencyId: number | null;
  competencyName: string | null;
  context: string;
  questions: string;
  dueDate: string;
  status: FeedbackRequestStatus;
  fulfilledFeedbackId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface FeedbackAnalytics {
  totalFeedbacks: number;
  sharedFeedbacks: number;
  draftFeedbacks: number;
  pendingPdiConversionCount: number;
  convertedToPdiCount: number;
  conversionRatePercent: number;
  recognitionCount: number;
  constructiveCount: number;
  recognitionRatio: number | null;
  averageQualityScore: number;
  employeesWithFeedbackCount: number;
  activeEmployeesCount: number;
  coveragePercent: number;
  pendingRequestsCount: number;
  topCompetencies: Array<{
    competencyId: number;
    competencyName: string;
    count: number;
  }>;
  topValues: Array<{
    value: string;
    count: number;
  }>;
}

export interface FeedbackPdiOriginItem {
  feedbackId: number;
  pdiId: number;
  objectiveId: number | null;
  objectiveTitle: string | null;
  linkType: 'origin_pdi' | 'objective';
  feedback: ContinuousFeedback;
}

export interface GeneratePdiFromFeedbacksPreviewGroup {
  key: string;
  competencyId: number | null;
  competencyName: string;
  highestSeverity: FeedbackSeverity;
  feedbacks: ContinuousFeedback[];
  suggestedObjectiveTitle: string;
}

export interface FeedbackToPdiDraftConfig {
  employeeId: number;
  cycleId: number;
  feedbackIds: number[];
  planType: PdiPlanType;
  okrId: number | null;
  priority?: PriorityLevel;
}

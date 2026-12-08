import type {
  AddApplicationToPdiInput,
  AiRefineSmartInput,
  AiRewriteFeedbackInput,
  AiSuggestAgendaInput,
  AiSummarizeFeedbacksInput,
  ApplyOpportunityInput,
  CreateKudosPostInput,
  CreateOpportunityInput,
  DecideApplicationInput,
  LmsSyncInput,
  TestIntegrationInput,
  ToggleKudosReactionInput,
  UpdateIntegrationConfigInput,
  UpdateOpportunityInput,
} from '../../shared/ecosystemSchemas.js';
import type {
  AiAgendaSuggestionResult,
  AiFeedbackSummaryResult,
  AiInteractionLog,
  AiRefineSmartResult,
  AiRewriteFeedbackResult,
  IntegrationConfig,
  IntegrationEventLog,
  IntegrationProviderKind,
  InternalOpportunity,
  KudosPost,
  LmsSyncResult,
  OpportunityApplication,
  OpportunityKind,
  OpportunityStatus,
} from '../../shared/ecosystemTypes.js';
import type { PdiAction } from '../../shared/types.js';
import { requestJson, toQueryString } from './client.js';

export const ecosystemClient = {
  // Marketplace 70%
  listOpportunities(filters?: {
    kind?: OpportunityKind;
    status?: OpportunityStatus;
    department?: string;
    employeeId?: number;
  }): Promise<InternalOpportunity[]> {
    const qs = filters ? toQueryString(filters) : '';
    return requestJson<InternalOpportunity[]>(`/api/opportunities${qs}`);
  },
  createOpportunity(payload: CreateOpportunityInput): Promise<InternalOpportunity> {
    return requestJson<InternalOpportunity>('/api/opportunities', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateOpportunity(
    id: number,
    payload: UpdateOpportunityInput,
  ): Promise<InternalOpportunity> {
    return requestJson<InternalOpportunity>(`/api/opportunities/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  removeOpportunity(id: number): Promise<void> {
    return requestJson<void>(`/api/opportunities/${id}`, { method: 'DELETE' });
  },
  applyOpportunity(
    opportunityId: number,
    payload: ApplyOpportunityInput,
  ): Promise<OpportunityApplication> {
    return requestJson<OpportunityApplication>(`/api/opportunities/${opportunityId}/apply`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  listApplications(filters?: {
    employeeId?: number;
    opportunityId?: number;
  }): Promise<OpportunityApplication[]> {
    const qs = filters ? toQueryString(filters) : '';
    return requestJson<OpportunityApplication[]>(`/api/opportunity-applications${qs}`);
  },
  decideApplication(
    id: number,
    payload: DecideApplicationInput,
  ): Promise<OpportunityApplication> {
    return requestJson<OpportunityApplication>(`/api/opportunity-applications/${id}/decide`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  addApplicationToPdi(
    id: number,
    payload: AddApplicationToPdiInput,
  ): Promise<{ application: OpportunityApplication; action: PdiAction }> {
    return requestJson(`/api/opportunity-applications/${id}/add-to-pdi`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Mural de Kudos
  listKudos(filters?: {
    culturalValue?: string;
    department?: string;
    toEmployeeId?: number;
  }): Promise<KudosPost[]> {
    const qs = filters ? toQueryString(filters) : '';
    return requestJson<KudosPost[]>(`/api/kudos${qs}`);
  },
  createKudos(payload: CreateKudosPostInput): Promise<KudosPost> {
    return requestJson<KudosPost>('/api/kudos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  toggleKudosReaction(postId: number, payload: ToggleKudosReactionInput): Promise<KudosPost> {
    return requestJson<KudosPost>(`/api/kudos/${postId}/react`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  removeKudos(id: number): Promise<void> {
    return requestJson<void>(`/api/kudos/${id}`, { method: 'DELETE' });
  },

  // Assistente IA
  listAiInteractions(limit = 30): Promise<AiInteractionLog[]> {
    return requestJson<AiInteractionLog[]>(`/api/ai/interactions${toQueryString({ limit })}`);
  },
  refineSmart(payload: AiRefineSmartInput): Promise<AiRefineSmartResult> {
    return requestJson<AiRefineSmartResult>('/api/ai/refine-smart', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  summarizeFeedbacks(payload: AiSummarizeFeedbacksInput): Promise<AiFeedbackSummaryResult> {
    return requestJson<AiFeedbackSummaryResult>('/api/ai/summarize-feedbacks', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  suggestOneOnOneAgenda(payload: AiSuggestAgendaInput): Promise<AiAgendaSuggestionResult> {
    return requestJson<AiAgendaSuggestionResult>('/api/ai/suggest-one-on-one-agenda', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  rewriteFeedback(payload: AiRewriteFeedbackInput): Promise<AiRewriteFeedbackResult> {
    return requestJson<AiRewriteFeedbackResult>('/api/ai/rewrite-feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Integrações & LMS Sync
  listIntegrations(): Promise<IntegrationConfig[]> {
    return requestJson<IntegrationConfig[]>('/api/integrations');
  },
  updateIntegration(
    provider: IntegrationProviderKind,
    payload: UpdateIntegrationConfigInput,
  ): Promise<IntegrationConfig> {
    return requestJson<IntegrationConfig>(`/api/integrations/${provider}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  testIntegration(
    provider: IntegrationProviderKind,
    payload?: TestIntegrationInput,
  ): Promise<IntegrationEventLog> {
    return requestJson<IntegrationEventLog>(`/api/integrations/${provider}/test`, {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    });
  },
  listIntegrationEvents(limit = 40): Promise<IntegrationEventLog[]> {
    return requestJson<IntegrationEventLog[]>(
      `/api/integrations/events${toQueryString({ limit })}`,
    );
  },
  syncLms(payload: LmsSyncInput): Promise<LmsSyncResult> {
    return requestJson<LmsSyncResult>('/api/integrations/lms-sync', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

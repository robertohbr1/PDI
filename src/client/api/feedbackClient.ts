import type {
  ConvertFeedbackToObjectiveInput,
  CreateContinuousFeedbackInput,
  CreateFeedbackRequestInput,
  DeclineFeedbackRequestInput,
  GeneratePdiFromFeedbacksInput,
  PublishFeedbackInput,
  RespondFeedbackInput,
  UpdateContinuousFeedbackInput,
} from '../../shared/feedbackSchemas.js';
import type {
  ContinuousFeedback,
  FeedbackAnalytics,
  FeedbackFramework,
  FeedbackKind,
  FeedbackPdiOriginItem,
  FeedbackRequest,
  FeedbackRequestStatus,
  FeedbackVisibility,
} from '../../shared/feedbackTypes.js';
import type {
  PdiDetail,
  PdiObjectiveWithActions,
  PersonaRole,
} from '../../shared/types.js';
import { requestJson, toQueryString } from './client.js';

export const feedbackClient = {
  getAnalytics(filters?: {
    cycleId?: number;
    department?: string;
  }): Promise<FeedbackAnalytics> {
    return requestJson(
      `/api/feedbacks/analytics${toQueryString({
        cycleId: filters?.cycleId,
        department: filters?.department,
      })}`,
    );
  },

  listFeedbacks(filters?: {
    employeeId?: number;
    department?: string;
    kind?: FeedbackKind;
    framework?: FeedbackFramework;
    visibility?: FeedbackVisibility;
    cycleId?: number;
    viewerRole?: PersonaRole;
    pendingPdiOnly?: boolean;
    authorName?: string;
  }): Promise<ContinuousFeedback[]> {
    return requestJson(
      `/api/feedbacks${toQueryString({
        employeeId: filters?.employeeId,
        department: filters?.department,
        kind: filters?.kind,
        framework: filters?.framework,
        visibility: filters?.visibility,
        cycleId: filters?.cycleId,
        viewerRole: filters?.viewerRole,
        pendingPdiOnly: filters?.pendingPdiOnly ? 'true' : undefined,
        authorName: filters?.authorName,
      })}`,
    );
  },

  createFeedback(
    input: CreateContinuousFeedbackInput,
  ): Promise<ContinuousFeedback> {
    return requestJson('/api/feedbacks', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  updateFeedback(
    id: number,
    input: UpdateContinuousFeedbackInput,
  ): Promise<ContinuousFeedback> {
    return requestJson(`/api/feedbacks/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  publishFeedback(
    id: number,
    input: PublishFeedbackInput,
  ): Promise<ContinuousFeedback> {
    return requestJson(`/api/feedbacks/${id}/publish`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  respondFeedback(
    id: number,
    input: RespondFeedbackInput,
  ): Promise<ContinuousFeedback> {
    return requestJson(`/api/feedbacks/${id}/respond`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  convertFeedbackToObjective(
    feedbackId: number,
    input: ConvertFeedbackToObjectiveInput,
  ): Promise<{ feedback: ContinuousFeedback; objective: PdiObjectiveWithActions }> {
    return requestJson(`/api/feedbacks/${feedbackId}/convert-to-objective`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  generatePdiFromFeedbacks(
    input: GeneratePdiFromFeedbacksInput,
  ): Promise<PdiDetail> {
    return requestJson('/api/feedbacks/generate-pdi', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  deleteFeedback(id: number): Promise<void> {
    return requestJson(`/api/feedbacks/${id}`, { method: 'DELETE' });
  },

  listRequests(filters?: {
    employeeId?: number;
    status?: FeedbackRequestStatus;
    responderRole?: PersonaRole;
  }): Promise<FeedbackRequest[]> {
    return requestJson(
      `/api/feedback-requests${toQueryString({
        employeeId: filters?.employeeId,
        status: filters?.status,
        responderRole: filters?.responderRole,
      })}`,
    );
  },

  createRequest(
    input: CreateFeedbackRequestInput,
  ): Promise<FeedbackRequest> {
    return requestJson('/api/feedback-requests', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  declineRequest(
    id: number,
    input: DeclineFeedbackRequestInput = {},
  ): Promise<FeedbackRequest> {
    return requestJson(`/api/feedback-requests/${id}/decline`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  deleteRequest(id: number): Promise<void> {
    return requestJson(`/api/feedback-requests/${id}`, { method: 'DELETE' });
  },

  listOriginFeedbacksForPdi(pdiId: number): Promise<FeedbackPdiOriginItem[]> {
    return requestJson(`/api/pdis/${pdiId}/origin-feedbacks`);
  },
};

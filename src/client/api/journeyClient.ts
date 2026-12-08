import type {
  ConvertAgendaItemToActionInput,
  CreateAgendaItemInput,
  CreateBacklogItemInput,
  CreateChangeRequestInput,
  CreateOneOnOneInput,
  CreatePdiCommentInput,
  CreatePulseCheckinInput,
  CreateReflectionEntryInput,
  CreateSupportCommitmentInput,
  DecideChangeRequestInput,
  DecidePdiCommentInput,
  PdiWizardCreateInput,
  UpdateAgendaItemInput,
  UpdateBacklogItemInput,
  UpdateOneOnOneInput,
  UpdateReflectionEntryInput,
  UpdateSupportCommitmentInput,
} from '../../shared/journeySchemas.js';
import type {
  BacklogItemStatus,
  DevelopmentBacklogItem,
  EmployeeDrivenAnalytics,
  EmployeeJourneyOverview,
  OneOnOneAgendaItem,
  OneOnOneMeeting,
  PdiChangeRequest,
  PdiComment,
  PdiSupportCommitment,
  PdiVersion,
  PdiVersionDiffResult,
  PulseCheckin,
  ReflectionEntry,
  ReflectionEntryType,
} from '../../shared/journeyTypes.js';
import type { PdiAction, PdiDetail } from '../../shared/types.js';
import { requestJson, toQueryString } from './client.js';

export const journeyClient = {
  getEmployeeJourney(employeeId: number): Promise<EmployeeJourneyOverview> {
    return requestJson<EmployeeJourneyOverview>(`/api/employees/${employeeId}/journey`);
  },

  // Wizard
  createPdiFromWizard(
    payload: PdiWizardCreateInput,
  ): Promise<{ pdi: PdiDetail; warnings: string[] }> {
    return requestJson<{ pdi: PdiDetail; warnings: string[] }>('/api/pdis/wizard', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Backlog
  listBacklog(filters?: {
    employeeId?: number;
    status?: BacklogItemStatus;
  }): Promise<DevelopmentBacklogItem[]> {
    const qs = filters ? toQueryString(filters) : '';
    return requestJson<DevelopmentBacklogItem[]>(`/api/backlog${qs}`);
  },
  createBacklogItem(payload: CreateBacklogItemInput): Promise<DevelopmentBacklogItem> {
    return requestJson<DevelopmentBacklogItem>('/api/backlog', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateBacklogItem(
    id: number,
    payload: UpdateBacklogItemInput,
  ): Promise<DevelopmentBacklogItem> {
    return requestJson<DevelopmentBacklogItem>(`/api/backlog/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  removeBacklogItem(id: number): Promise<void> {
    return requestJson<void>(`/api/backlog/${id}`, { method: 'DELETE' });
  },

  // Co-criação: Comentários, Versões, Apoio e Revisões
  listComments(pdiId: number): Promise<PdiComment[]> {
    return requestJson<PdiComment[]>(`/api/pdis/${pdiId}/comments`);
  },
  createComment(pdiId: number, payload: CreatePdiCommentInput): Promise<PdiComment> {
    return requestJson<PdiComment>(`/api/pdis/${pdiId}/comments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  decideComment(commentId: number, payload: DecidePdiCommentInput): Promise<PdiComment> {
    return requestJson<PdiComment>(`/api/pdi-comments/${commentId}/decide`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  removeComment(commentId: number): Promise<void> {
    return requestJson<void>(`/api/pdi-comments/${commentId}`, { method: 'DELETE' });
  },

  listVersions(pdiId: number): Promise<PdiVersion[]> {
    return requestJson<PdiVersion[]>(`/api/pdis/${pdiId}/versions`);
  },
  diffVersions(
    pdiId: number,
    fromVersion: number,
    toVersion: number,
  ): Promise<PdiVersionDiffResult> {
    const qs = toQueryString({ fromVersion, toVersion });
    return requestJson<PdiVersionDiffResult>(`/api/pdis/${pdiId}/versions/diff${qs}`);
  },

  listSupportCommitments(pdiId: number): Promise<PdiSupportCommitment[]> {
    return requestJson<PdiSupportCommitment[]>(`/api/pdis/${pdiId}/support-commitments`);
  },
  createSupportCommitment(
    pdiId: number,
    payload: CreateSupportCommitmentInput,
  ): Promise<PdiSupportCommitment> {
    return requestJson<PdiSupportCommitment>(`/api/pdis/${pdiId}/support-commitments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateSupportCommitment(
    id: number,
    payload: UpdateSupportCommitmentInput,
  ): Promise<PdiSupportCommitment> {
    return requestJson<PdiSupportCommitment>(`/api/support-commitments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  removeSupportCommitment(id: number): Promise<void> {
    return requestJson<void>(`/api/support-commitments/${id}`, { method: 'DELETE' });
  },

  listChangeRequests(pdiId: number): Promise<PdiChangeRequest[]> {
    return requestJson<PdiChangeRequest[]>(`/api/pdis/${pdiId}/change-requests`);
  },
  createChangeRequest(
    pdiId: number,
    payload: CreateChangeRequestInput,
  ): Promise<PdiChangeRequest> {
    return requestJson<PdiChangeRequest>(`/api/pdis/${pdiId}/change-requests`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  decideChangeRequest(
    id: number,
    payload: DecideChangeRequestInput,
  ): Promise<PdiChangeRequest> {
    return requestJson<PdiChangeRequest>(`/api/change-requests/${id}/decide`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Diário & Brag Document
  listReflections(filters?: {
    employeeId?: number;
    entryType?: ReflectionEntryType;
    cycleId?: number;
  }): Promise<ReflectionEntry[]> {
    const qs = filters ? toQueryString(filters) : '';
    return requestJson<ReflectionEntry[]>(`/api/reflections${qs}`);
  },
  createReflection(payload: CreateReflectionEntryInput): Promise<ReflectionEntry> {
    return requestJson<ReflectionEntry>('/api/reflections', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateReflection(
    id: number,
    payload: UpdateReflectionEntryInput,
  ): Promise<ReflectionEntry> {
    return requestJson<ReflectionEntry>(`/api/reflections/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  removeReflection(id: number): Promise<void> {
    return requestJson<void>(`/api/reflections/${id}`, { method: 'DELETE' });
  },

  // Pulso Semanal
  listPulses(employeeId?: number): Promise<PulseCheckin[]> {
    const qs = employeeId ? toQueryString({ employeeId }) : '';
    return requestJson<PulseCheckin[]>(`/api/pulses${qs}`);
  },
  createPulse(
    payload: CreatePulseCheckinInput,
  ): Promise<{ pulse: PulseCheckin; trendStatus: string; alertTriggered: boolean }> {
    return requestJson('/api/pulses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // 1:1 Colaborativo
  listOneOnOnes(filters?: {
    employeeId?: number;
    managerName?: string;
  }): Promise<OneOnOneMeeting[]> {
    const qs = filters ? toQueryString(filters) : '';
    return requestJson<OneOnOneMeeting[]>(`/api/one-on-ones${qs}`);
  },
  createOneOnOne(payload: CreateOneOnOneInput): Promise<OneOnOneMeeting> {
    return requestJson<OneOnOneMeeting>('/api/one-on-ones', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateOneOnOne(id: number, payload: UpdateOneOnOneInput): Promise<OneOnOneMeeting> {
    return requestJson<OneOnOneMeeting>(`/api/one-on-ones/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  removeOneOnOne(id: number): Promise<void> {
    return requestJson<void>(`/api/one-on-ones/${id}`, { method: 'DELETE' });
  },
  addAgendaItem(meetingId: number, payload: CreateAgendaItemInput): Promise<OneOnOneAgendaItem> {
    return requestJson<OneOnOneAgendaItem>(`/api/one-on-ones/${meetingId}/agenda-items`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateAgendaItem(
    id: number,
    payload: UpdateAgendaItemInput,
  ): Promise<OneOnOneAgendaItem> {
    return requestJson<OneOnOneAgendaItem>(`/api/one-on-ones/agenda-items/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  removeAgendaItem(id: number): Promise<void> {
    return requestJson<void>(`/api/one-on-ones/agenda-items/${id}`, { method: 'DELETE' });
  },
  convertAgendaItemToAction(
    id: number,
    payload: ConvertAgendaItemToActionInput,
  ): Promise<{ agendaItem: OneOnOneAgendaItem; action: PdiAction }> {
    return requestJson(`/api/one-on-ones/agenda-items/${id}/convert-to-action`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getOneOnOneIcsUrl(id: number): string {
    return `/api/one-on-ones/${id}/ics`;
  },

  // Analytics Autoral
  getEmployeeDrivenAnalytics(cycleId?: number): Promise<EmployeeDrivenAnalytics> {
    const qs = cycleId ? toQueryString({ cycleId }) : '';
    return requestJson<EmployeeDrivenAnalytics>(`/api/reports/employee-driven-analytics${qs}`);
  },
};

import type {
  AcknowledgePdiInput,
  CarryOverPdiInput,
  ConvertFeedbackToObjectiveInput,
  CreateContinuousFeedbackInput,
  CreateStrategicOkrInput,
  UpdateStrategicOkrInput,
} from '../../shared/growthSchemas.js';
import type {
  ContinuousFeedback,
  EmployeeCompetencyEvolution,
  FeedbackKind,
  StrategicOkr,
} from '../../shared/growthTypes.js';
import type {
  CreateTrainingEvaluationInput,
  CreateTrainingRequestInput,
  DecideTrainingRequestInput,
  EvaluateTrainingApplicationInput,
} from '../../shared/trainingGovernanceSchemas.js';
import type {
  TrainingEffectivenessSummary,
  TrainingEvaluation,
  TrainingRequest,
  TrainingRequestStatus,
} from '../../shared/trainingGovernanceTypes.js';
import type { PdiDetail, PdiObjectiveWithActions } from '../../shared/types.js';
import { requestJson, toQueryString } from './client.js';

export const v4Client = {
  // Evolução longitudinal 180° por ciclo
  getEmployeeCompetencyEvolution(
    employeeId: number,
  ): Promise<EmployeeCompetencyEvolution> {
    return requestJson(`/api/employees/${employeeId}/competency-evolution`);
  },

  // Feedback contínuo (SBI)
  listFeedbacks(filters?: {
    employeeId?: number;
    department?: string;
    kind?: FeedbackKind;
  }): Promise<ContinuousFeedback[]> {
    return requestJson(
      `/api/feedbacks${toQueryString({
        employeeId: filters?.employeeId,
        department: filters?.department,
        kind: filters?.kind,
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
  convertFeedbackToObjective(
    feedbackId: number,
    input: ConvertFeedbackToObjectiveInput,
  ): Promise<{ feedback: ContinuousFeedback; objective: PdiObjectiveWithActions }> {
    return requestJson(`/api/feedbacks/${feedbackId}/convert-to-objective`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  deleteFeedback(id: number): Promise<void> {
    return requestJson(`/api/feedbacks/${id}`, { method: 'DELETE' });
  },

  // OKRs Estratégicos
  listOkrs(filters?: {
    cycleId?: number;
    department?: string;
  }): Promise<StrategicOkr[]> {
    return requestJson(
      `/api/okrs${toQueryString({
        cycleId: filters?.cycleId,
        department: filters?.department,
      })}`,
    );
  },
  createOkr(input: CreateStrategicOkrInput): Promise<StrategicOkr> {
    return requestJson('/api/okrs', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  updateOkr(
    id: number,
    input: UpdateStrategicOkrInput,
  ): Promise<StrategicOkr> {
    return requestJson(`/api/okrs/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  deleteOkr(id: number): Promise<void> {
    return requestJson(`/api/okrs/${id}`, { method: 'DELETE' });
  },

  // Solicitações & Alçadas de Treinamento
  listTrainingRequests(filters?: {
    cycleId?: number;
    employeeId?: number;
    department?: string;
    status?: TrainingRequestStatus;
  }): Promise<TrainingRequest[]> {
    return requestJson(
      `/api/training-requests${toQueryString({
        cycleId: filters?.cycleId,
        employeeId: filters?.employeeId,
        department: filters?.department,
        status: filters?.status,
      })}`,
    );
  },
  createTrainingRequest(
    input: CreateTrainingRequestInput,
  ): Promise<TrainingRequest> {
    return requestJson('/api/training-requests', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  decideTrainingRequest(
    id: number,
    input: DecideTrainingRequestInput,
  ): Promise<TrainingRequest> {
    return requestJson(`/api/training-requests/${id}/decide`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  deleteTrainingRequest(id: number): Promise<void> {
    return requestJson(`/api/training-requests/${id}`, { method: 'DELETE' });
  },

  // Eficácia de Treinamentos (Kirkpatrick L1 & L3)
  listTrainingEffectivenessSummaries(): Promise<TrainingEffectivenessSummary[]> {
    return requestJson('/api/training-evaluations/summary');
  },
  listTrainingEvaluations(filters?: {
    trainingId?: number;
    employeeId?: number;
  }): Promise<TrainingEvaluation[]> {
    return requestJson(
      `/api/training-evaluations${toQueryString({
        trainingId: filters?.trainingId,
        employeeId: filters?.employeeId,
      })}`,
    );
  },
  createTrainingEvaluation(
    input: CreateTrainingEvaluationInput,
  ): Promise<TrainingEvaluation> {
    return requestJson('/api/training-evaluations', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  evaluateTrainingApplication(
    id: number,
    input: EvaluateTrainingApplicationInput,
  ): Promise<TrainingEvaluation> {
    return requestJson(`/api/training-evaluations/${id}/application`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },

  // Ciência Formal & Carry-over de PDI
  acknowledgePdi(
    pdiId: number,
    input: AcknowledgePdiInput,
  ): Promise<PdiDetail> {
    return requestJson(`/api/pdis/${pdiId}/acknowledge`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  carryOverPdi(pdiId: number, input: CarryOverPdiInput): Promise<PdiDetail> {
    return requestJson(`/api/pdis/${pdiId}/carry-over`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
};

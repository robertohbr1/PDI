import type { GeneratePdiFromCareerPathInput } from '../../shared/careerPathSchemas.js';
import type { CareerTargetOption } from '../../shared/careerPathTypes.js';
import type {
  PerformanceReview,
  SuccessionCandidate,
} from '../../shared/catalogTypes.js';
import type {
  CareerSimulationResponse,
  EmployeeRecommendationBundle,
  PdiRecommendationBundle,
} from '../../shared/recommendationTypes.js';
import type {
  CalibrateReviewInput,
  GenerateSuccessionPdiInput,
  ReleaseCycleCalibrationInput,
  UpsertRetentionRiskInput,
} from '../../shared/talentGovernanceSchemas.js';
import type {
  CalibrationEvent,
  EmployeeRetentionRisk,
  NineBoxDistributionSummary,
  RetentionAlertLevel,
} from '../../shared/talentGovernanceTypes.js';
import type { PdiDetail } from '../../shared/types.js';
import { requestJson, toQueryString } from './client.js';

export const v3Client = {
  // Simulador de Carreira & Recomendações 70-20-10
  listCareerTargetOptions(employeeId: number): Promise<CareerTargetOption[]> {
    return requestJson(`/api/employees/${employeeId}/career-options`);
  },
  simulateCareerPath(
    employeeId: number,
    targetPositionId: number,
    cycleId?: number,
  ): Promise<CareerSimulationResponse> {
    return requestJson(
      `/api/employees/${employeeId}/career-simulation${toQueryString({
        targetPositionId,
        cycleId,
      })}`,
    );
  },
  generatePdiFromCareerPath(
    employeeId: number,
    input: GeneratePdiFromCareerPathInput,
  ): Promise<PdiDetail> {
    return requestJson(`/api/employees/${employeeId}/career-simulation/generate-pdi`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  getEmployeeRecommendations(
    employeeId: number,
    options?: { targetPositionId?: number; cycleId?: number },
  ): Promise<EmployeeRecommendationBundle> {
    return requestJson(
      `/api/employees/${employeeId}/recommendations${toQueryString({
        targetPositionId: options?.targetPositionId,
        cycleId: options?.cycleId,
      })}`,
    );
  },
  getPdiRecommendations(pdiId: number): Promise<PdiRecommendationBundle> {
    return requestJson(`/api/pdis/${pdiId}/recommendations`);
  },

  // Comitê de Calibração 9-Box
  getCalibrationSummary(filters?: {
    cycleId?: number;
    department?: string;
  }): Promise<NineBoxDistributionSummary> {
    return requestJson(
      `/api/performance-reviews/calibration-summary${toQueryString({
        cycleId: filters?.cycleId,
        department: filters?.department,
      })}`,
    );
  },
  listCalibrationEvents(reviewId: number): Promise<CalibrationEvent[]> {
    return requestJson(`/api/performance-reviews/${reviewId}/calibration-events`);
  },
  calibratePerformanceReview(
    reviewId: number,
    input: CalibrateReviewInput,
  ): Promise<PerformanceReview> {
    return requestJson(`/api/performance-reviews/${reviewId}/calibrate`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
  releaseCycleCalibration(
    input: ReleaseCycleCalibrationInput,
  ): Promise<{ releasedCount: number }> {
    return requestJson('/api/performance-reviews/release-cycle', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  // Matriz de Risco de Retenção & PDI de Sucessão
  listRetentionRisks(filters?: {
    department?: string;
    alertLevel?: RetentionAlertLevel;
  }): Promise<EmployeeRetentionRisk[]> {
    return requestJson(
      `/api/retention-risks${toQueryString({
        department: filters?.department,
        alertLevel: filters?.alertLevel,
      })}`,
    );
  },
  upsertRetentionRisk(
    employeeId: number,
    input: UpsertRetentionRiskInput,
  ): Promise<EmployeeRetentionRisk> {
    return requestJson(`/api/employees/${employeeId}/retention-risk`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
  },
  deleteRetentionRisk(employeeId: number): Promise<void> {
    return requestJson(`/api/employees/${employeeId}/retention-risk`, {
      method: 'DELETE',
    });
  },
  generateSuccessionPdi(
    candidateId: number,
    input: GenerateSuccessionPdiInput,
  ): Promise<{ candidate: SuccessionCandidate; pdi: PdiDetail }> {
    return requestJson(`/api/succession/candidates/${candidateId}/generate-pdi`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },
};

import type { TrainingRequestStatus } from './trainingGovernanceTypes.js';
import type { PersonaRole } from './types.js';

export const HR_APPROVAL_COST_THRESHOLD = 1500;

export function requiresHrBudgetApproval(estimatedCost: number): boolean {
  return estimatedCost > HR_APPROVAL_COST_THRESHOLD;
}

export interface TrainingRequestTransitionResult {
  allowed: boolean;
  nextStatus?: TrainingRequestStatus;
  reason?: string;
}

export function resolveTrainingRequestTransition(
  currentStatus: TrainingRequestStatus,
  decision: 'approve' | 'reject',
  actorRole: PersonaRole,
  estimatedCost: number,
): TrainingRequestTransitionResult {
  if (currentStatus === 'approved' || currentStatus === 'rejected') {
    return {
      allowed: false,
      reason: 'Esta solicitação já foi finalizada.',
    };
  }

  if (currentStatus === 'pending_manager') {
    if (actorRole !== 'manager' && actorRole !== 'hr') {
      return {
        allowed: false,
        reason: 'Apenas o gestor ou RH podem analisar esta etapa.',
      };
    }
    if (decision === 'reject') {
      return { allowed: true, nextStatus: 'rejected' };
    }
    const needsHr = requiresHrBudgetApproval(estimatedCost);
    if (needsHr && actorRole === 'manager') {
      return { allowed: true, nextStatus: 'pending_hr' };
    }
    if (needsHr && actorRole === 'hr') {
      return { allowed: true, nextStatus: 'approved' };
    }
    return { allowed: true, nextStatus: 'approved' };
  }

  if (currentStatus === 'pending_hr') {
    if (actorRole !== 'hr') {
      return {
        allowed: false,
        reason: 'Solicitações acima da alçada do gestor exigem aprovação do RH.',
      };
    }
    return {
      allowed: true,
      nextStatus: decision === 'approve' ? 'approved' : 'rejected',
    };
  }

  return { allowed: false, reason: 'Status de solicitação inválido.' };
}

export function calculateNpsFromScores(scores: ReadonlyArray<number>): number {
  if (scores.length === 0) {
    return 0;
  }
  let promoters = 0;
  let detractors = 0;
  for (const score of scores) {
    if (score >= 9) {
      promoters += 1;
    } else if (score <= 6) {
      detractors += 1;
    }
  }
  return Math.round(((promoters - detractors) / scores.length) * 100);
}

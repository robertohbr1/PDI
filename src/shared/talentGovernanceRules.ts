import type {
  PerformanceReview,
  SuccessionCandidate,
} from './catalogTypes.js';
import type {
  BenchStrengthStatus,
  CalibrationAction,
  CalibrationStatus,
  NineBoxDistributionAlert,
  NineBoxDistributionSummary,
  RetentionAlertLevel,
  RiskLevel,
} from './talentGovernanceTypes.js';
import type { PersonaRole } from './types.js';

export interface CalibrationTransitionCheck {
  allowed: boolean;
  targetStatus?: CalibrationStatus;
  reason?: string;
}

export function canTransitionCalibration(
  fromStatus: CalibrationStatus,
  action: CalibrationAction,
  actorRole: PersonaRole,
): CalibrationTransitionCheck {
  if (action === 'submitted_for_calibration') {
    if (actorRole !== 'manager' && actorRole !== 'hr') {
      return {
        allowed: false,
        reason: 'Apenas gestor ou RH podem enviar avaliações ao comitê.',
      };
    }
    if (fromStatus !== 'draft') {
      return {
        allowed: false,
        reason: 'Apenas avaliações em rascunho podem ser enviadas ao comitê.',
      };
    }
    return { allowed: true, targetStatus: 'in_calibration' };
  }

  if (actorRole !== 'hr') {
    return {
      allowed: false,
      reason: 'Apenas o RH / Comitê pode calibrar, liberar ou reabrir avaliações.',
    };
  }

  if (action === 'calibrated') {
    if (
      fromStatus !== 'draft' &&
      fromStatus !== 'in_calibration' &&
      fromStatus !== 'calibrated'
    ) {
      return {
        allowed: false,
        reason: 'Reabra a avaliação antes de recalibrar notas já liberadas.',
      };
    }
    return { allowed: true, targetStatus: 'calibrated' };
  }

  if (action === 'released') {
    if (fromStatus !== 'calibrated') {
      return {
        allowed: false,
        reason: 'A avaliação precisa estar calibrada antes da liberação para devolutiva.',
      };
    }
    return { allowed: true, targetStatus: 'released' };
  }

  if (action === 'reopened') {
    if (fromStatus !== 'calibrated' && fromStatus !== 'released') {
      return {
        allowed: false,
        reason: 'Apenas avaliações calibradas ou liberadas podem ser reabertas.',
      };
    }
    return { allowed: true, targetStatus: 'in_calibration' };
  }

  return { allowed: false, reason: 'Ação de calibração inválida.' };
}

export function requiresCalibrationJustification(
  action: CalibrationAction,
  previousPerf: 1 | 2 | 3,
  previousPot: 1 | 2 | 3,
  newPerf: 1 | 2 | 3,
  newPot: 1 | 2 | 3,
): boolean {
  if (action === 'reopened') {
    return true;
  }
  if (action === 'calibrated') {
    return previousPerf !== newPerf || previousPot !== newPot;
  }
  return false;
}

export function analyzeNineBoxDistribution(
  reviews: ReadonlyArray<
    Pick<
      PerformanceReview,
      | 'performance'
      | 'potential'
      | 'department'
      | 'calibrationStatus'
      | 'wasAdjustedInCalibration'
    >
  >,
): NineBoxDistributionSummary {
  const statusCounts: Record<CalibrationStatus, number> = {
    draft: 0,
    in_calibration: 0,
    calibrated: 0,
    released: 0,
  };

  const totalReviews = reviews.length;
  let highPotentialCount = 0;
  let highPerformanceCount = 0;
  let starCount = 0;
  let adjustedCount = 0;

  const deptMap = new Map<string, { total: number; highPot: number }>();

  for (const rev of reviews) {
    statusCounts[rev.calibrationStatus] += 1;
    if (rev.potential === 3) highPotentialCount += 1;
    if (rev.performance === 3) highPerformanceCount += 1;
    if (rev.performance === 3 && rev.potential === 3) starCount += 1;
    if (rev.wasAdjustedInCalibration) adjustedCount += 1;

    const deptEntry = deptMap.get(rev.department) ?? { total: 0, highPot: 0 };
    deptEntry.total += 1;
    if (rev.potential === 3) deptEntry.highPot += 1;
    deptMap.set(rev.department, deptEntry);
  }

  const pct = (value: number): number =>
    totalReviews === 0 ? 0 : Math.round((value / totalReviews) * 100);

  const highPotentialPercent = pct(highPotentialCount);
  const highPerformancePercent = pct(highPerformanceCount);
  const starPercent = pct(starCount);
  const adjustedPercent = pct(adjustedCount);

  const alerts: NineBoxDistributionAlert[] = [];

  if (totalReviews >= 3 && highPotentialPercent > 45) {
    alerts.push({
      code: 'HIGH_POTENTIAL_INFLATION',
      severity: 'warning',
      title: 'Concentração elevada em Alto Potencial',
      message: `${highPotentialPercent}% das avaliações estão no topo de potencial (meta sugerida até 40–45%). Revise critérios no comitê.`,
    });
  }

  if (totalReviews >= 3 && highPerformancePercent > 50) {
    alerts.push({
      code: 'HIGH_PERFORMANCE_INFLATION',
      severity: 'warning',
      title: 'Concentração elevada em Alto Desempenho',
      message: `${highPerformancePercent}% das avaliações estão com desempenho máximo (3/3). Verifique alinhamento de régua entre gestores.`,
    });
  }

  for (const [department, stats] of deptMap.entries()) {
    if (stats.total >= 2 && stats.highPot / stats.total >= 0.75) {
      alerts.push({
        code: `DEPARTMENT_SKEW_${department}`,
        severity: 'warning',
        title: `Viés potencial em ${department}`,
        message: `${Math.round((stats.highPot / stats.total) * 100)}% dos avaliados de ${department} estão em Alto Potencial.`,
        department,
      });
    }
  }

  const pendingCount = statusCounts.draft + statusCounts.in_calibration;
  if (pendingCount > 0) {
    alerts.push({
      code: 'PENDING_CALIBRATION',
      severity: 'info',
      title: 'Avaliações pendentes de calibração',
      message: `${pendingCount} avaliação(ões) ainda não foram calibradas pelo comitê.`,
    });
  }

  return {
    totalReviews,
    highPotentialCount,
    highPotentialPercent,
    highPerformanceCount,
    highPerformancePercent,
    starCount,
    starPercent,
    adjustedCount,
    adjustedPercent,
    statusCounts,
    alerts,
  };
}

export function classifyRetentionAlert(
  flightRisk: RiskLevel,
  impactOfLoss: RiskLevel,
): RetentionAlertLevel {
  if (flightRisk === 'high' && impactOfLoss === 'high') {
    return 'critical';
  }
  if (
    (flightRisk === 'high' && impactOfLoss === 'medium') ||
    (flightRisk === 'medium' && impactOfLoss === 'high')
  ) {
    return 'elevated';
  }
  if (flightRisk === 'low' && impactOfLoss === 'low') {
    return 'low';
  }
  return 'moderate';
}

export function evaluateBenchStrength(
  incumbents: ReadonlyArray<{
    id: number;
    name: string;
    flightRisk: RiskLevel | null;
    impactOfLoss: RiskLevel | null;
    alertLevel: RetentionAlertLevel | null;
  }>,
  candidates: ReadonlyArray<Pick<SuccessionCandidate, 'readiness'>>,
): {
  status: BenchStrengthStatus;
  readyNowCount: number;
  hasHighRiskIncumbent: boolean;
  coverageAlert: string | null;
} {
  const readyNowCount = candidates.filter((c) => c.readiness === 'ready_now').length;
  const ready12Count = candidates.filter(
    (c) => c.readiness === 'ready_1_2_years',
  ).length;
  const hasHighRiskIncumbent = incumbents.some(
    (inc) => inc.flightRisk === 'high' || inc.alertLevel === 'critical',
  );

  if (candidates.length === 0) {
    return {
      status: 'critical_gap',
      readyNowCount: 0,
      hasHighRiskIncumbent,
      coverageAlert: hasHighRiskIncumbent
        ? 'Ocupante em alto risco de saída e nenhum sucessor mapeado.'
        : 'Nenhum sucessor mapeado para este cargo crítico.',
    };
  }

  if (hasHighRiskIncumbent && readyNowCount === 0) {
    return {
      status: 'critical_gap',
      readyNowCount: 0,
      hasHighRiskIncumbent: true,
      coverageAlert:
        'Ocupante atual com risco de saída alto e nenhum sucessor pronto agora.',
    };
  }

  if (readyNowCount >= 1 && (candidates.length >= 2 || ready12Count >= 1)) {
    return {
      status: 'strong',
      readyNowCount,
      hasHighRiskIncumbent,
      coverageAlert: null,
    };
  }

  if (readyNowCount >= 1 || ready12Count >= 1) {
    return {
      status: 'moderate',
      readyNowCount,
      hasHighRiskIncumbent,
      coverageAlert:
        readyNowCount === 0
          ? 'Sem sucessor pronto imediatamente; acelerar PDI dos candidatos de 1 a 2 anos.'
          : null,
    };
  }

  return {
    status: 'vulnerable',
    readyNowCount: 0,
    hasHighRiskIncumbent,
    coverageAlert: 'Apenas sucessores de longo prazo (3+ anos) mapeados.',
  };
}

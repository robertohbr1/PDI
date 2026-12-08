export interface OpportunityGapInput {
  competencyId: number;
  competencyName: string;
  gap: number;
  requiredLevel: number;
  effectiveLevel: number | null;
}

export interface OpportunityMatchInput {
  competencyIds: number[];
  hoursPerWeek: number;
}

export interface OpportunityMatchResult {
  matchScore: number;
  matchedCompetencyNames: string[];
  reason: string;
}

/**
 * Ranqueia uma oportunidade interna (70% prática) de acordo com as lacunas reais
 * do colaborador na avaliação 180°.
 */
export function scoreOpportunityForEmployee(
  opportunity: OpportunityMatchInput,
  employeeGaps: ReadonlyArray<OpportunityGapInput>,
): OpportunityMatchResult {
  if (opportunity.competencyIds.length === 0) {
    return {
      matchScore: 40,
      matchedCompetencyNames: [],
      reason: 'Oportunidade transversal sem competência específica vinculada.',
    };
  }

  const gapMap = new Map<number, OpportunityGapInput>();
  for (const item of employeeGaps) {
    gapMap.set(item.competencyId, item);
  }

  const matchedWithGap: OpportunityGapInput[] = [];
  const matchedNoGap: OpportunityGapInput[] = [];

  for (const compId of opportunity.competencyIds) {
    const gapItem = gapMap.get(compId);
    if (!gapItem) continue;
    if (gapItem.gap > 0) {
      matchedWithGap.push(gapItem);
    } else {
      matchedNoGap.push(gapItem);
    }
  }

  if (matchedWithGap.length === 0 && matchedNoGap.length === 0) {
    return {
      matchScore: 30,
      matchedCompetencyNames: [],
      reason: 'Amplia exposição em competências fora do seu cargo atual.',
    };
  }

  const totalGapScore = matchedWithGap.reduce((acc, item) => acc + Math.min(3, item.gap) * 28, 0);
  const consolidationScore = matchedNoGap.length * 14;
  const workloadBonus = opportunity.hoursPerWeek <= 6 ? 12 : 6;
  const rawScore = Math.min(100, Math.round(25 + totalGapScore + consolidationScore + workloadBonus));

  const matchedCompetencyNames = [...matchedWithGap, ...matchedNoGap].map(
    (item) => item.competencyName,
  );

  const reason =
    matchedWithGap.length > 0
      ? `Ataca lacuna(s) prioritária(s): ${matchedWithGap.map((g) => `${g.competencyName} (gap ${g.gap})`).join(', ')}.`
      : `Consolida competência(s) avaliada(s): ${matchedNoGap.map((g) => g.competencyName).join(', ')}.`;

  return {
    matchScore: rawScore,
    matchedCompetencyNames,
    reason,
  };
}

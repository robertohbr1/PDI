import type {
  CompetencyGapItem,
  DepartmentCompetencyGapCell,
  EmployeeCompetencyAssessment,
} from './catalogTypes.js';
import type { CompetencyCategory } from './types.js';

export function resolveEffectiveLevel(
  selfLevel: number | null,
  managerLevel: number | null,
): number | null {
  return managerLevel ?? selfLevel;
}

export function computeCompetencyGap(
  expectedLevel: number | null,
  selfLevel: number | null,
  managerLevel: number | null,
): { effectiveLevel: number | null; gap: number | null } {
  const effectiveLevel = resolveEffectiveLevel(selfLevel, managerLevel);
  if (expectedLevel === null) {
    return { effectiveLevel, gap: null };
  }
  if (effectiveLevel === null) {
    return { effectiveLevel: null, gap: expectedLevel };
  }
  return {
    effectiveLevel,
    gap: Math.max(0, expectedLevel - effectiveLevel),
  };
}

export function extractTopGaps(
  assessments: ReadonlyArray<EmployeeCompetencyAssessment>,
  limit = 3,
): CompetencyGapItem[] {
  return assessments
    .filter((item): item is EmployeeCompetencyAssessment & { expectedLevel: number; gap: number } =>
      item.expectedLevel !== null && item.gap !== null && item.gap > 0,
    )
    .sort((a, b) => b.gap - a.gap || a.competencyName.localeCompare(b.competencyName))
    .slice(0, limit)
    .map((item) => ({
      competencyId: item.competencyId,
      competencyName: item.competencyName,
      category: item.category,
      expectedLevel: item.expectedLevel,
      effectiveLevel: item.effectiveLevel,
      gap: item.gap,
    }));
}

export interface RawDepartmentAssessmentEntry {
  department: string;
  competencyId: number;
  competencyName: string;
  category: CompetencyCategory;
  expectedLevel: number;
  effectiveLevel: number | null;
}

export function aggregateDepartmentCompetencyGaps(
  entries: ReadonlyArray<RawDepartmentAssessmentEntry>,
): Map<string, DepartmentCompetencyGapCell[]> {
  const grouped = new Map<
    string,
    Map<
      number,
      {
        competencyId: number;
        competencyName: string;
        category: CompetencyCategory;
        count: number;
        expectedSum: number;
        effectiveSum: number;
        effectiveCount: number;
        gapSum: number;
      }
    >
  >();

  for (const entry of entries) {
    let deptMap = grouped.get(entry.department);
    if (!deptMap) {
      deptMap = new Map();
      grouped.set(entry.department, deptMap);
    }

    const existing = deptMap.get(entry.competencyId) ?? {
      competencyId: entry.competencyId,
      competencyName: entry.competencyName,
      category: entry.category,
      count: 0,
      expectedSum: 0,
      effectiveSum: 0,
      effectiveCount: 0,
      gapSum: 0,
    };

    const gap =
      entry.effectiveLevel === null
        ? entry.expectedLevel
        : Math.max(0, entry.expectedLevel - entry.effectiveLevel);

    existing.count += 1;
    existing.expectedSum += entry.expectedLevel;
    if (entry.effectiveLevel !== null) {
      existing.effectiveSum += entry.effectiveLevel;
      existing.effectiveCount += 1;
    }
    existing.gapSum += gap;

    deptMap.set(entry.competencyId, existing);
  }

  const result = new Map<string, DepartmentCompetencyGapCell[]>();
  for (const [department, deptMap] of grouped.entries()) {
    const cells: DepartmentCompetencyGapCell[] = Array.from(deptMap.values())
      .map((cell) => ({
        competencyId: cell.competencyId,
        competencyName: cell.competencyName,
        category: cell.category,
        assessedCount: cell.count,
        averageExpected: Number((cell.expectedSum / cell.count).toFixed(2)),
        averageEffective:
          cell.effectiveCount > 0
            ? Number((cell.effectiveSum / cell.effectiveCount).toFixed(2))
            : 0,
        averageGap: Number((cell.gapSum / cell.count).toFixed(2)),
      }))
      .sort((a, b) => b.averageGap - a.averageGap || a.competencyName.localeCompare(b.competencyName));
    result.set(department, cells);
  }

  return result;
}

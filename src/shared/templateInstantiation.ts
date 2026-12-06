import type { PdiTemplateContent } from './engagementTypes.js';
import { getTodayIsoDate } from './pdiMetrics.js';
import type {
  CompetencyCategory,
  DevelopmentModel,
  PriorityLevel,
} from './types.js';

export interface MaterializedAction {
  title: string;
  description: string;
  model702010: DevelopmentModel;
  dueDate: string;
  estimatedCost: number;
}

export interface MaterializedObjective {
  title: string;
  competency: string;
  competencyId: number | null;
  category: CompetencyCategory;
  successIndicator: string;
  priority: PriorityLevel;
  actions: MaterializedAction[];
}

export function addDaysIsoDate(baseIsoDate: string, offsetDays: number): string {
  const baseMs = Date.parse(`${baseIsoDate}T00:00:00Z`);
  return new Date(baseMs + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

export function materializeTemplateItems(
  content: PdiTemplateContent,
  startDateIso: string = getTodayIsoDate(),
): MaterializedObjective[] {
  return content.objectives.map((objective) => ({
    title: objective.title,
    competency: objective.competency,
    competencyId: objective.competencyId,
    category: objective.category,
    successIndicator: objective.successIndicator,
    priority: objective.priority,
    actions: objective.actions.map((action) => ({
      title: action.title,
      description: action.description,
      model702010: action.model702010,
      dueDate: addDaysIsoDate(startDateIso, action.dueOffsetDays),
      estimatedCost: action.estimatedCost,
    })),
  }));
}

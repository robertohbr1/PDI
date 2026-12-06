import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Handshake,
  Plus,
  Sparkles,
} from 'lucide-react';
import { addDaysIsoDate } from '../../shared/templateInstantiation.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import type {
  CompetencyRecommendation,
  PdiRecommendationBundle,
} from '../../shared/recommendationTypes.js';
import type { DevelopmentModel, PdiDetail } from '../../shared/types.js';
import { ApiError, apiClient } from '../api/client.js';
import { formatCurrencyBr } from '../api/v2Client.js';
import { v3Client } from '../api/v3Client.js';

interface PdiRecommendationsPanelProps {
  pdi: PdiDetail;
  lockedForReview: boolean;
  onChanged: () => Promise<void>;
}

export function PdiRecommendationsPanel({
  pdi,
  lockedForReview,
  onChanged,
}: PdiRecommendationsPanelProps) {
  const [bundle, setBundle] = useState<PdiRecommendationBundle | null>(null);
  const [expanded, setExpanded] = useState(true);
  const [addingKey, setAddingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadRecommendations = useCallback(async () => {
    try {
      const data = await v3Client.getPdiRecommendations(pdi.id);
      setBundle(data);
    } catch {
      setBundle(null);
    }
  }, [pdi.id]);

  useEffect(() => {
    void loadRecommendations();
  }, [loadRecommendations, pdi.objectives.length, pdi.model702010.totalActions]);

  async function ensureObjectiveForCompetency(rec: CompetencyRecommendation): Promise<number> {
    const existing = pdi.objectives.find(
      (obj) =>
        obj.competencyId === rec.competencyId ||
        obj.competency.toLowerCase() === rec.competencyName.toLowerCase(),
    );
    if (existing) {
      return existing.id;
    }

    const createdObj = await apiClient.createObjective(pdi.id, {
      title: `Desenvolver ${rec.competencyName} (nível ${rec.expectedLevel}/5)`,
      competency: rec.competencyName,
      competencyId: rec.competencyId,
      okrId: null,
      category: rec.category,
      successIndicator: `Atingir nível ${rec.expectedLevel}/5 na avaliação 180° do ciclo.`,
      priority: rec.gap >= 2 ? 'high' : 'medium',
    });
    return createdObj.id;
  }

  async function handleQuickAdd(
    actionKey: string,
    rec: CompetencyRecommendation,
    payload: {
      title: string;
      description: string;
      model702010: DevelopmentModel;
      dueOffsetDays: number;
      trainingId?: number | null;
      mentorEmployeeId?: number | null;
      estimatedCost?: number;
    },
  ) {
    setAddingKey(actionKey);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const objectiveId = await ensureObjectiveForCompetency(rec);
      const dueDate = addDaysIsoDate(getTodayIsoDate(), payload.dueOffsetDays);
      await apiClient.createAction(objectiveId, {
        title: payload.title,
        description: payload.description,
        model702010: payload.model702010,
        dueDate,
        status: 'not_started',
        progress: 0,
        evidenceNotes: '',
        trainingId: payload.trainingId ?? null,
        mentorEmployeeId: payload.mentorEmployeeId ?? null,
        estimatedCost: payload.estimatedCost ?? 0,
      });
      setFeedback(`Ação "${payload.title}" adicionada ao PDI!`);
      await onChanged();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao adicionar ação recomendada.',
      );
    } finally {
      setAddingKey(null);
    }
  }

  if (!bundle) return null;

  return (
    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Assistente de Recomendações 70-20-10
            </h3>
            <p className="text-xs text-slate-600">
              Sugestões inteligentes com base nas lacunas de {pdi.employee.name}
              {bundle.hasBudgetConfigured && bundle.remainingDepartmentBudget !== null
                ? ` · Saldo orçamentário de ${pdi.employee.department}: ${formatCurrencyBr(bundle.remainingDepartmentBudget)}`
                : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
        >
          <span>{expanded ? 'Recolher' : 'Ver sugestões'}</span>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>
      </div>

      {bundle.alerts.length > 0 ? (
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {bundle.alerts.map((alert) => (
            <div
              key={`${alert.pillar}-${alert.message}`}
              className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                alert.severity === 'warning'
                  ? 'border-amber-200 bg-amber-50 text-amber-900'
                  : 'border-sky-200 bg-sky-50 text-sky-900'
              }`}
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <div>
                <p className="font-semibold">{alert.message}</p>
                <p className="mt-0.5 opacity-85">{alert.recommendedActionHint}</p>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {feedback ? (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
          {feedback}
        </div>
      ) : null}
      {errorMsg ? (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {expanded && bundle.recommendations.length > 0 ? (
        <div className="mt-4 space-y-3">
          {bundle.recommendations.slice(0, 3).map((rec) => (
            <div
              key={rec.competencyId}
              className="rounded-xl border border-slate-200 bg-white p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                <span className="text-xs font-bold text-slate-900">
                  {rec.competencyName}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                  Gap -{rec.gap} · Meta {rec.expectedLevel}/5
                </span>
              </div>

              <div className="grid gap-2.5 md:grid-cols-3">
                {/* 70% */}
                {rec.practice70[0] ? (
                  <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs">
                    <div>
                      <p className="flex items-center gap-1 text-[11px] font-bold text-indigo-700">
                        <Briefcase className="h-3 w-3" />
                        70% Prática
                      </p>
                      <p className="mt-1 font-semibold text-slate-900">
                        {rec.practice70[0].title}
                      </p>
                    </div>
                    {!lockedForReview ? (
                      <button
                        type="button"
                        disabled={addingKey === `70-${rec.competencyId}`}
                        onClick={() =>
                          void handleQuickAdd(`70-${rec.competencyId}`, rec, {
                            title: rec.practice70[0]!.title,
                            description: rec.practice70[0]!.description,
                            model702010: '70_experience',
                            dueOffsetDays: rec.practice70[0]!.suggestedDueOffsetDays,
                          })
                        }
                        className="mt-2 inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Adicionar ao PDI</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {/* 20% */}
                {rec.mentors20[0] ? (
                  <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs">
                    <div>
                      <p className="flex items-center gap-1 text-[11px] font-bold text-teal-700">
                        <Handshake className="h-3 w-3" />
                        20% Mentoria
                      </p>
                      <p className="mt-1 font-semibold text-slate-900">
                        Mentor(a): {rec.mentors20[0].name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {rec.mentors20[0].matchReason}
                      </p>
                    </div>
                    {!lockedForReview ? (
                      <button
                        type="button"
                        disabled={addingKey === `20-${rec.competencyId}`}
                        onClick={() =>
                          void handleQuickAdd(`20-${rec.competencyId}`, rec, {
                            title: `Mentoria em ${rec.competencyName} com ${rec.mentors20[0]!.name}`,
                            description: `Sessões quinzenais com foco em ${rec.mentors20[0]!.mentorExpertise || rec.competencyName}.`,
                            model702010: '20_social',
                            dueOffsetDays: 60,
                            mentorEmployeeId: rec.mentors20[0]!.employeeId,
                          })
                        }
                        className="mt-2 inline-flex items-center justify-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Vincular Mentor</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {/* 10% */}
                {rec.trainings10[0] ? (
                  <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs">
                    <div>
                      <p className="flex items-center gap-1 text-[11px] font-bold text-amber-700">
                        <BookOpen className="h-3 w-3" />
                        10% Curso
                      </p>
                      <p className="mt-1 font-semibold text-slate-900">
                        {rec.trainings10[0].title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {rec.trainings10[0].cost === 0
                          ? 'Gratuito'
                          : formatCurrencyBr(rec.trainings10[0].cost)}{' '}
                        · {rec.trainings10[0].fitsBudget ? 'No orçamento' : 'Acima do saldo'}
                      </p>
                    </div>
                    {!lockedForReview ? (
                      <button
                        type="button"
                        disabled={addingKey === `10-${rec.competencyId}`}
                        onClick={() =>
                          void handleQuickAdd(`10-${rec.competencyId}`, rec, {
                            title: `Concluir: ${rec.trainings10[0]!.title}`,
                            description: `${rec.trainings10[0]!.provider} (${rec.trainings10[0]!.workloadHours}h)`,
                            model702010: '10_formal',
                            dueOffsetDays: 75,
                            trainingId: rec.trainings10[0]!.trainingId,
                            estimatedCost: rec.trainings10[0]!.cost,
                          })
                        }
                        className="mt-2 inline-flex items-center justify-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                      >
                        <Plus className="h-3 w-3" />
                        <span>Incluir Curso</span>
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

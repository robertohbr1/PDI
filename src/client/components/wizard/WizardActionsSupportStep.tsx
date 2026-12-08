import { Handshake, Lightbulb, Plus, Trash2 } from 'lucide-react';
import {
  SUPPORT_CATEGORY_LABELS,
  type SupportCommitmentCategory,
} from '../../../shared/journeyTypes.js';
import type { EmployeeRecommendationBundle } from '../../../shared/recommendationTypes.js';
import {
  DEVELOPMENT_MODEL_LABELS,
  type DevelopmentModel,
} from '../../../shared/types.js';
import type { WizardActionDraft, WizardFormState, WizardSupportDraft } from './WizardTypes.js';

interface Props {
  state: WizardFormState;
  recommendations: EmployeeRecommendationBundle | null;
  defaultDueDate: string;
  onChange: (patch: Partial<WizardFormState>) => void;
}

export function WizardActionsSupportStep({
  state,
  recommendations,
  defaultDueDate,
  onChange,
}: Props) {
  function addAction(objId: string, preset?: Partial<WizardActionDraft>) {
    const newAction: WizardActionDraft = {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: preset?.title ?? '',
      description: preset?.description ?? '',
      model702010: preset?.model702010 ?? '70_experience',
      dueDate: preset?.dueDate ?? defaultDueDate,
      estimatedCost: preset?.estimatedCost ?? 0,
      trainingId: preset?.trainingId ?? null,
      mentorEmployeeId: preset?.mentorEmployeeId ?? null,
    };
    onChange({
      objectives: state.objectives.map((o) =>
        o.id === objId ? { ...o, actions: [...o.actions, newAction] } : o,
      ),
    });
  }

  function updateAction(objId: string, actId: string, patch: Partial<WizardActionDraft>) {
    onChange({
      objectives: state.objectives.map((o) =>
        o.id === objId
          ? {
              ...o,
              actions: o.actions.map((a) => (a.id === actId ? { ...a, ...patch } : a)),
            }
          : o,
      ),
    });
  }

  function removeAction(objId: string, actId: string) {
    onChange({
      objectives: state.objectives.map((o) =>
        o.id === objId && o.actions.length > 1
          ? { ...o, actions: o.actions.filter((a) => a.id !== actId) }
          : o,
      ),
    });
  }

  function addSupport() {
    const item: WizardSupportDraft = {
      id: `sup-${Date.now()}`,
      category: 'time',
      description: '',
      dueDate: defaultDueDate,
    };
    onChange({ supportCommitments: [...state.supportCommitments, item] });
  }

  function updateSupport(id: string, patch: Partial<WizardSupportDraft>) {
    onChange({
      supportCommitments: state.supportCommitments.map((s) =>
        s.id === id ? { ...s, ...patch } : s,
      ),
    });
  }

  function removeSupport(id: string) {
    onChange({
      supportCommitments: state.supportCommitments.filter((s) => s.id !== id),
    });
  }

  const allActions = state.objectives.flatMap((o) => o.actions);
  const count70 = allActions.filter((a) => a.model702010 === '70_experience').length;
  const count20 = allActions.filter((a) => a.model702010 === '20_social').length;
  const count10 = allActions.filter((a) => a.model702010 === '10_formal').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
        <div>
          <p className="font-semibold text-slate-900">
            Passos 5 e 6 — Ações 70-20-10 & Apoio do Avaliador
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Combine prática (70%), trocas/mentoria (20%) e cursos (10%) e explicite o que você
            precisa do seu gestor para destravar o plano.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-semibold">
          <span className="rounded-full bg-indigo-100 px-2.5 py-1 text-indigo-800">
            70%: {count70}
          </span>
          <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-800">
            20%: {count20}
          </span>
          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-800">
            10%: {count10}
          </span>
        </div>
      </div>

      {/* Sugestões automáticas */}
      {recommendations && recommendations.recommendations.length > 0 ? (
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-900">
            <Lightbulb className="h-4 w-4 text-indigo-600" />
            <span>Sugestões 70-20-10 baseadas nas suas lacunas</span>
          </div>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {recommendations.recommendations.slice(0, 2).map((rec) => {
              const targetObj =
                state.objectives.find((o) => o.competencyId === rec.competencyId) ??
                state.objectives[0];
              if (!targetObj) return null;
              return (
                <div key={rec.competencyId} className="rounded-xl bg-white p-3 text-xs shadow-xs">
                  <p className="font-semibold text-slate-900">{rec.competencyName}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {rec.practice70[0] ? (
                      <button
                        type="button"
                        onClick={() =>
                          addAction(targetObj.id, {
                            title: rec.practice70[0]!.title,
                            description: rec.practice70[0]!.description,
                            model702010: '70_experience',
                          })
                        }
                        className="rounded-lg bg-indigo-50 px-2 py-1 font-medium text-indigo-700 hover:bg-indigo-100"
                      >
                        + 70% {rec.practice70[0]!.title.slice(0, 28)}...
                      </button>
                    ) : null}
                    {rec.mentors20[0] ? (
                      <button
                        type="button"
                        onClick={() =>
                          addAction(targetObj.id, {
                            title: `Mentoria com ${rec.mentors20[0]!.name} em ${rec.competencyName}`,
                            model702010: '20_social',
                            mentorEmployeeId: rec.mentors20[0]!.employeeId,
                          })
                        }
                        className="rounded-lg bg-emerald-50 px-2 py-1 font-medium text-emerald-700 hover:bg-emerald-100"
                      >
                        + 20% Mentor {rec.mentors20[0]!.name}
                      </button>
                    ) : null}
                    {rec.trainings10[0] ? (
                      <button
                        type="button"
                        onClick={() =>
                          addAction(targetObj.id, {
                            title: rec.trainings10[0]!.title,
                            model702010: '10_formal',
                            trainingId: rec.trainings10[0]!.trainingId,
                            estimatedCost: rec.trainings10[0]!.cost,
                          })
                        }
                        className="rounded-lg bg-amber-50 px-2 py-1 font-medium text-amber-700 hover:bg-amber-100"
                      >
                        + 10% {rec.trainings10[0]!.title.slice(0, 26)}...
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* Ações por Objetivo */}
      {state.objectives.map((obj, idx) => (
        <div key={obj.id} className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase text-slate-400">
                Objetivo {idx + 1} · {obj.competency}
              </p>
              <h4 className="text-sm font-bold text-slate-900">
                {obj.title || 'Objetivo sem título'}
              </h4>
            </div>
            <button
              type="button"
              onClick={() => addAction(obj.id)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Nova ação</span>
            </button>
          </div>

          <div className="mt-3 space-y-2.5">
            {obj.actions.map((act) => (
              <div
                key={act.id}
                className="grid gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-5">
                  <input
                    type="text"
                    value={act.title}
                    onChange={(e) => updateAction(obj.id, act.id, { title: e.target.value })}
                    placeholder="Título da ação..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-3">
                  <select
                    value={act.model702010}
                    onChange={(e) =>
                      updateAction(obj.id, act.id, {
                        model702010: e.target.value as DevelopmentModel,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    {(Object.keys(DEVELOPMENT_MODEL_LABELS) as DevelopmentModel[]).map((m) => (
                      <option key={m} value={m}>
                        {DEVELOPMENT_MODEL_LABELS[m]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <input
                    type="date"
                    value={act.dueDate}
                    onChange={(e) => updateAction(obj.id, act.id, { dueDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  />
                </div>
                <div className="flex items-center justify-end sm:col-span-1">
                  {obj.actions.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeAction(obj.id, act.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label="Remover ação"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}

      {/* Apoio necessário do Avaliador */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Handshake className="h-4 w-4 text-indigo-600" />
            <h4 className="text-sm font-semibold text-slate-900">
              Acordo de Apoio do Avaliador ({state.supportCommitments.length})
            </h4>
          </div>
          <button
            type="button"
            onClick={addSupport}
            className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Solicitar apoio</span>
          </button>
        </div>

        {state.supportCommitments.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">
            Ex.: 4h protegidas por semana, orçamento de curso, indicação para projeto transversal
            ou mentor.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {state.supportCommitments.map((sup) => (
              <div
                key={sup.id}
                className="grid gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-4">
                  <select
                    value={sup.category}
                    onChange={(e) =>
                      updateSupport(sup.id, {
                        category: e.target.value as SupportCommitmentCategory,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {(Object.keys(SUPPORT_CATEGORY_LABELS) as SupportCommitmentCategory[]).map(
                      (cat) => (
                        <option key={cat} value={cat}>
                          {SUPPORT_CATEGORY_LABELS[cat]}
                        </option>
                      ),
                    )}
                  </select>
                </div>
                <div className="sm:col-span-7">
                  <input
                    type="text"
                    value={sup.description}
                    onChange={(e) => updateSupport(sup.id, { description: e.target.value })}
                    placeholder="Descreva o apoio esperado do avaliador..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="flex justify-end sm:col-span-1">
                  <button
                    type="button"
                    onClick={() => removeSupport(sup.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label="Remover apoio"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

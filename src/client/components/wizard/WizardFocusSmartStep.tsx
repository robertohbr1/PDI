import { useState } from 'react';
import { CheckCircle2, Plus, Sparkles, Trash2, Wand2 } from 'lucide-react';
import type { Competency } from '../../../shared/catalogTypes.js';
import type { StrategicOkr } from '../../../shared/growthTypes.js';
import type { DevelopmentBacklogItem } from '../../../shared/journeyTypes.js';
import { evaluateSmartGoal } from '../../../shared/smartGoalRules.js';
import {
  COMPETENCY_CATEGORY_LABELS,
  PRIORITY_LABELS,
  type CompetencyCategory,
  type PriorityLevel,
} from '../../../shared/types.js';
import { ecosystemClient } from '../../api/ecosystemClient.js';
import { usePersona } from '../../context/PersonaContext.js';
import type { WizardFormState, WizardObjectiveDraft } from './WizardTypes.js';

interface Props {
  state: WizardFormState;
  backlogItems: DevelopmentBacklogItem[];
  competencies: Competency[];
  okrs: StrategicOkr[];
  defaultDueDate: string;
  onChange: (patch: Partial<WizardFormState>) => void;
}

export function WizardFocusSmartStep({
  state,
  backlogItems,
  competencies,
  okrs,
  defaultDueDate,
  onChange,
}: Props) {
  const { persona } = usePersona();
  const [refiningId, setRefiningId] = useState<string | null>(null);
  const [aiMessage, setAiMessage] = useState<string | null>(null);

  function toggleBacklogItem(item: DevelopmentBacklogItem) {
    const exists = state.selectedBacklogIds.includes(item.id);
    if (exists) {
      onChange({
        selectedBacklogIds: state.selectedBacklogIds.filter((id) => id !== item.id),
      });
      return;
    }

    const nextIds = [...state.selectedBacklogIds, item.id];
    if (state.objectives.length < 3) {
      const comp = competencies.find((c) => c.id === item.competencyId);
      const newObj: WizardObjectiveDraft = {
        id: `obj-${Date.now()}-${item.id}`,
        title: `Desenvolver ${item.competencyName ?? item.title}`.slice(0, 140),
        competency: item.competencyName ?? comp?.name ?? 'Desenvolvimento Contínuo',
        competencyId: item.competencyId ?? null,
        okrId: null,
        category: comp?.category ?? 'technical',
        successIndicator: `Aplicar "${item.title.slice(0, 80)}" em 2 entregas reais até ${defaultDueDate}`,
        priority: item.priority,
        actions: [
          {
            id: `act-${Date.now()}-${item.id}`,
            title: `70% Prática: ${item.title}`.slice(0, 140),
            description: item.notes || 'Aplicação prática em projeto do ciclo.',
            model702010: '70_experience',
            dueDate: defaultDueDate,
            estimatedCost: 0,
            trainingId: null,
            mentorEmployeeId: null,
          },
        ],
      };
      onChange({
        selectedBacklogIds: nextIds,
        objectives: [...state.objectives, newObj],
      });
    } else {
      onChange({ selectedBacklogIds: nextIds });
    }
  }

  function addEmptyObjective() {
    if (state.objectives.length >= 3) return;
    const comp = competencies[0];
    const next: WizardObjectiveDraft = {
      id: `obj-${Date.now()}`,
      title: '',
      competency: comp?.name ?? 'Arquitetura & Liderança',
      competencyId: comp?.id ?? null,
      okrId: null,
      category: comp?.category ?? 'technical',
      successIndicator: '',
      priority: 'high',
      actions: [
        {
          id: `act-${Date.now()}`,
          title: 'Aplicar aprendizado em entrega real do squad (70%)',
          description: '',
          model702010: '70_experience',
          dueDate: defaultDueDate,
          estimatedCost: 0,
          trainingId: null,
          mentorEmployeeId: null,
        },
      ],
    };
    onChange({ objectives: [...state.objectives, next] });
  }

  function updateObjective(id: string, patch: Partial<WizardObjectiveDraft>) {
    onChange({
      objectives: state.objectives.map((o) => (o.id === id ? { ...o, ...patch } : o)),
    });
  }

  function removeObjective(id: string) {
    if (state.objectives.length <= 1) return;
    onChange({
      objectives: state.objectives.filter((o) => o.id !== id),
    });
  }

  async function handleAiRefine(obj: WizardObjectiveDraft) {
    setRefiningId(obj.id);
    setAiMessage(null);
    try {
      const res = await ecosystemClient.refineSmart({
        actorName: persona.actorName,
        actorRole: persona.role,
        optIn: true,
        title: obj.title || `Evoluir ${obj.competency}`,
        successIndicator: obj.successIndicator,
        competency: obj.competency,
        careerGoal: state.careerGoal,
        dueDate: obj.actions[0]?.dueDate ?? defaultDueDate,
      });
      updateObjective(obj.id, {
        title: res.improvedTitle,
        successIndicator: res.improvedSuccessIndicator,
      });
      setAiMessage(
        `Objetivo refinado via ${res.provider} (${res.piiRedactionsCount} mascaramento(s) de PII).`,
      );
    } finally {
      setRefiningId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm">
        <p className="font-semibold text-slate-900">
          Passos 3 e 4 — Foco (máx. 3 objetivos) & Validador SMART
        </p>
        <p className="mt-1 text-xs text-slate-600">
          Selecione itens do seu Backlog de Desenvolvimento ou escreva objetivos próprios. O
          validador verifica os 5 critérios SMART em tempo real.
        </p>
      </div>

      {/* Backlog */}
      {backlogItems.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Seu Backlog de Desenvolvimento ({backlogItems.length} em aberto)
          </p>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {backlogItems.map((item) => {
              const selected = state.selectedBacklogIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleBacklogItem(item)}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-left text-xs transition ${
                    selected
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-950'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <CheckCircle2
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      selected ? 'text-indigo-600' : 'text-slate-400'
                    }`}
                  />
                  <div>
                    <p className="font-semibold">{item.title}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {item.competencyName ?? 'Geral'} · Prioridade {PRIORITY_LABELS[item.priority]}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {aiMessage ? (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs text-indigo-900">
          {aiMessage}
        </div>
      ) : null}

      {/* Lista de Objetivos SMART */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Objetivos do Ciclo ({state.objectives.length}/3)
          </h3>
          {state.objectives.length < 3 ? (
            <button
              type="button"
              onClick={addEmptyObjective}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Adicionar objetivo</span>
            </button>
          ) : null}
        </div>

        {state.objectives.map((obj, idx) => {
          const smart = evaluateSmartGoal({
            title: obj.title,
            successIndicator: obj.successIndicator,
            competency: obj.competency,
            dueDate: obj.actions[0]?.dueDate ?? defaultDueDate,
            careerGoal: state.careerGoal,
          });

          return (
            <div key={obj.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-slate-900 px-2 py-0.5 text-xs font-bold text-white">
                    Objetivo {idx + 1}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      smart.level === 'strong'
                        ? 'bg-emerald-100 text-emerald-800'
                        : smart.level === 'good'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    SMART {smart.score}/100
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={refiningId === obj.id}
                    onClick={() => void handleAiRefine(obj)}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 disabled:opacity-60"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    <span>{refiningId === obj.id ? 'Refinando...' : 'Refinar SMART com IA'}</span>
                  </button>
                  {state.objectives.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeObjective(obj.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label="Remover objetivo"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Título do objetivo (com verbo de ação) *
                  </label>
                  <input
                    type="text"
                    value={obj.title}
                    onChange={(e) => updateObjective(obj.id, { title: e.target.value })}
                    placeholder="Ex.: Liderar 2 iniciativas de arquitetura escalável"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Competência vinculada *
                  </label>
                  <select
                    value={obj.competencyId ?? ''}
                    onChange={(e) => {
                      const compId = e.target.value ? Number(e.target.value) : null;
                      const found = competencies.find((c) => c.id === compId);
                      updateObjective(obj.id, {
                        competencyId: compId,
                        competency: found?.name ?? obj.competency,
                        category: found?.category ?? obj.category,
                      });
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">Personalizada: {obj.competency}</option>
                    {competencies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({COMPETENCY_CATEGORY_LABELS[c.category]})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Indicador de sucesso mensurável *
                  </label>
                  <input
                    type="text"
                    value={obj.successIndicator}
                    onChange={(e) => updateObjective(obj.id, { successIndicator: e.target.value })}
                    placeholder="Ex.: 2 RFCs aprovados e nota >= 4/5 na revisão técnica"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Prioridade
                    </label>
                    <select
                      value={obj.priority}
                      onChange={(e) =>
                        updateObjective(obj.id, { priority: e.target.value as PriorityLevel })
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
                    >
                      {(Object.keys(PRIORITY_LABELS) as PriorityLevel[]).map((p) => (
                        <option key={p} value={p}>
                          {PRIORITY_LABELS[p]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Categoria
                    </label>
                    <select
                      value={obj.category}
                      onChange={(e) =>
                        updateObjective(obj.id, { category: e.target.value as CompetencyCategory })
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
                    >
                      {(Object.keys(COMPETENCY_CATEGORY_LABELS) as CompetencyCategory[]).map(
                        (cat) => (
                          <option key={cat} value={cat}>
                            {COMPETENCY_CATEGORY_LABELS[cat]}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                </div>
              </div>

              {okrs.length > 0 ? (
                <div className="mt-3">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Alinhar a um OKR estratégico (opcional)
                  </label>
                  <select
                    value={obj.okrId ?? ''}
                    onChange={(e) =>
                      updateObjective(obj.id, {
                        okrId: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">Sem vínculo direto a OKR</option>
                    {okrs.map((okr) => (
                      <option key={okr.id} value={okr.id}>
                        {okr.department}: {okr.title}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {/* Pílulas SMART */}
              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                {(
                  [
                    ['S Específico', smart.criteria.specific],
                    ['M Mensurável', smart.criteria.measurable],
                    ['A Atingível', smart.criteria.achievable],
                    ['R Relevante', smart.criteria.relevant],
                    ['T Temporal', smart.criteria.timeBound],
                  ] as Array<[string, boolean]>
                ).map(([label, ok]) => (
                  <span
                    key={label}
                    className={`rounded-full px-2 py-0.5 font-medium ${
                      ok ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {ok ? '✓ ' : '○ '}
                    {label}
                  </span>
                ))}
              </div>
              {smart.tips.length > 0 ? (
                <div className="mt-2 flex items-start gap-1.5 text-xs text-amber-800">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>{smart.tips[0]}</span>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

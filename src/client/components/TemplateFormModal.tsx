import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { Competency, JobPosition } from '../../shared/catalogTypes.js';
import type {
  PdiTemplate,
  PdiTemplateActionItem,
  PdiTemplateObjectiveItem,
} from '../../shared/engagementTypes.js';
import {
  COMPETENCY_CATEGORY_LABELS,
  DEVELOPMENT_MODEL_LABELS,
  PRIORITY_LABELS,
  type CompetencyCategory,
  type DevelopmentModel,
  type PriorityLevel,
} from '../../shared/types.js';
import { ApiError } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';
import { Modal } from './Modal.js';

interface TemplateFormModalProps {
  open: boolean;
  editing: PdiTemplate | null;
  positions: JobPosition[];
  competencies: Competency[];
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}

function emptyAction(): PdiTemplateActionItem {
  return {
    title: '',
    description: '',
    model702010: '70_experience',
    dueOffsetDays: 30,
    estimatedCost: 0,
  };
}

function emptyObjective(): PdiTemplateObjectiveItem {
  return {
    title: '',
    competency: '',
    competencyId: null,
    category: 'technical',
    successIndicator: '',
    priority: 'medium',
    actions: [emptyAction()],
  };
}

export function TemplateFormModal({
  open,
  editing,
  positions,
  competencies,
  onClose,
  onSaved,
}: TemplateFormModalProps) {
  const [name, setName] = useState('');
  const [positionId, setPositionId] = useState<number | null>(null);
  const [description, setDescription] = useState('');
  const [careerGoalSuggestion, setCareerGoalSuggestion] = useState('');
  const [objectives, setObjectives] = useState<PdiTemplateObjectiveItem[]>([emptyObjective()]);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setName(editing.name);
      setPositionId(editing.positionId);
      setDescription(editing.description);
      setCareerGoalSuggestion(editing.careerGoalSuggestion);
      setObjectives(
        editing.content.objectives.length > 0
          ? editing.content.objectives.map((o) => ({
              ...o,
              actions: o.actions.map((a) => ({ ...a })),
            }))
          : [emptyObjective()],
      );
    } else {
      setName('');
      setPositionId(null);
      setDescription('');
      setCareerGoalSuggestion('');
      setObjectives([emptyObjective()]);
    }
    setFormError(null);
  }, [open, editing]);

  function updateObjective(
    objIdx: number,
    patch: Partial<PdiTemplateObjectiveItem>,
  ) {
    setObjectives((prev) =>
      prev.map((obj, idx) => (idx === objIdx ? { ...obj, ...patch } : obj)),
    );
  }

  function handleCompetencyChange(objIdx: number, value: string) {
    const matched = competencies.find(
      (c) => c.name.toLowerCase() === value.trim().toLowerCase(),
    );
    updateObjective(objIdx, {
      competency: value,
      competencyId: matched ? matched.id : null,
      category: matched ? matched.category : undefined,
    });
  }

  function updateAction(
    objIdx: number,
    actIdx: number,
    patch: Partial<PdiTemplateActionItem>,
  ) {
    setObjectives((prev) =>
      prev.map((obj, idx) =>
        idx === objIdx
          ? {
              ...obj,
              actions: obj.actions.map((act, aIdx) =>
                aIdx === actIdx ? { ...act, ...patch } : act,
              ),
            }
          : obj,
      ),
    );
  }

  function addAction(objIdx: number) {
    setObjectives((prev) =>
      prev.map((obj, idx) =>
        idx === objIdx ? { ...obj, actions: [...obj.actions, emptyAction()] } : obj,
      ),
    );
  }

  function removeAction(objIdx: number, actIdx: number) {
    setObjectives((prev) =>
      prev.map((obj, idx) =>
        idx === objIdx
          ? { ...obj, actions: obj.actions.filter((_, aIdx) => aIdx !== actIdx) }
          : obj,
      ),
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const payload = {
        name,
        description,
        positionId,
        careerGoalSuggestion,
        content: { objectives },
      };
      if (editing) {
        await v2Client.updateTemplate(editing.id, payload);
      } else {
        await v2Client.createTemplate(payload);
      }
      onClose();
      await onSaved();
    } catch (error) {
      setFormError(
        error instanceof ApiError ? error.message : 'Erro ao salvar template de PDI.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Editar Template de PDI' : 'Novo Template de PDI'}
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {formError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
            {formError}
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Nome do Template *
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Cargo Vinculado (opcional)
            </label>
            <select
              value={positionId ?? ''}
              onChange={(e) =>
                setPositionId(e.target.value ? Number(e.target.value) : null)
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Uso Geral</option>
              {positions.map((pos) => (
                <option key={pos.id} value={pos.id}>
                  {pos.name} — {pos.department}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Descrição
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Sugestão de Objetivo de Carreira
            </label>
            <input
              type="text"
              value={careerGoalSuggestion}
              onChange={(e) => setCareerGoalSuggestion(e.target.value)}
              placeholder="Ex.: Consolidar atuação sênior na trilha"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <datalist id="template-competencies-list">
          {competencies.map((c) => (
            <option key={c.id} value={c.name} />
          ))}
        </datalist>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-800">
              Objetivos do Template ({objectives.length})
            </h3>
            <button
              type="button"
              onClick={() => setObjectives((prev) => [...prev, emptyObjective()])}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Adicionar Objetivo</span>
            </button>
          </div>

          {objectives.map((obj, objIdx) => (
            <div
              key={objIdx}
              className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Objetivo {objIdx + 1}
                </span>
                {objectives.length > 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setObjectives((prev) => prev.filter((_, i) => i !== objIdx))
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remover</span>
                  </button>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Título do Objetivo *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={obj.title}
                    onChange={(e) => updateObjective(objIdx, { title: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Competência *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    list="template-competencies-list"
                    value={obj.competency}
                    onChange={(e) => handleCompetencyChange(objIdx, e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Categoria
                  </label>
                  <select
                    value={obj.category}
                    onChange={(e) =>
                      updateObjective(objIdx, {
                        category: e.target.value as CompetencyCategory,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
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
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Prioridade
                  </label>
                  <select
                    value={obj.priority}
                    onChange={(e) =>
                      updateObjective(objIdx, {
                        priority: e.target.value as PriorityLevel,
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {(Object.keys(PRIORITY_LABELS) as PriorityLevel[]).map((prio) => (
                      <option key={prio} value={prio}>
                        {PRIORITY_LABELS[prio]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Indicador de Sucesso *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={obj.successIndicator}
                    onChange={(e) =>
                      updateObjective(objIdx, { successIndicator: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-200 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600">
                    Ações 70-20-10 ({obj.actions.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => addAction(objIdx)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Adicionar Ação</span>
                  </button>
                </div>

                {obj.actions.map((act, actIdx) => (
                  <div
                    key={actIdx}
                    className="space-y-2 rounded-xl border border-slate-200 bg-white p-2.5"
                  >
                    <div className="grid gap-2 sm:grid-cols-4">
                      <div className="sm:col-span-2">
                        <input
                          type="text"
                          required
                          minLength={3}
                          placeholder="Título da ação *"
                          value={act.title}
                          onChange={(e) =>
                            updateAction(objIdx, actIdx, { title: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 px-2 py-1 text-xs"
                        />
                      </div>
                      <select
                        value={act.model702010}
                        onChange={(e) =>
                          updateAction(objIdx, actIdx, {
                            model702010: e.target.value as DevelopmentModel,
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                      >
                        {(Object.keys(DEVELOPMENT_MODEL_LABELS) as DevelopmentModel[]).map(
                          (m) => (
                            <option key={m} value={m}>
                              {DEVELOPMENT_MODEL_LABELS[m]}
                            </option>
                          ),
                        )}
                      </select>
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          max={730}
                          title="Prazo em dias"
                          value={act.dueOffsetDays}
                          onChange={(e) =>
                            updateAction(objIdx, actIdx, {
                              dueOffsetDays: Number(e.target.value) || 30,
                            })
                          }
                          className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                        />
                        <span className="text-[11px] text-slate-500">dias</span>
                        <input
                          type="number"
                          min={0}
                          step="50"
                          title="Custo estimado (R$)"
                          value={act.estimatedCost}
                          onChange={(e) =>
                            updateAction(objIdx, actIdx, {
                              estimatedCost: Number(e.target.value) || 0,
                            })
                          }
                          className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                        />
                        <button
                          type="button"
                          title="Remover ação"
                          onClick={() => removeAction(objIdx, actIdx)}
                          className="ml-auto rounded p-1 text-rose-500 hover:bg-rose-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <input
                      type="text"
                      placeholder="Descrição opcional da ação"
                      value={act.description}
                      onChange={(e) =>
                        updateAction(objIdx, actIdx, { description: e.target.value })
                      }
                      className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {submitting
              ? 'Salvando...'
              : editing
                ? 'Salvar Alterações'
                : 'Criar Template'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

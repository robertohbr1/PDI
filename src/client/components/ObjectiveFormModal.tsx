import { useEffect, useState, type FormEvent } from 'react';
import type { Competency } from '../../shared/catalogTypes.js';
import type { StrategicOkr } from '../../shared/growthTypes.js';
import {
  COMPETENCY_CATEGORY_LABELS,
  PRIORITY_LABELS,
  type CompetencyCategory,
  type PdiObjectiveWithActions,
  type PriorityLevel,
} from '../../shared/types.js';
import { ApiError, apiClient } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';
import { v4Client } from '../api/v4Client.js';
import { Modal } from './Modal.js';

interface ObjectiveFormModalProps {
  open: boolean;
  pdiId: number;
  cycleId?: number;
  editingObjective?: PdiObjectiveWithActions | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ObjectiveFormModal({
  open,
  pdiId,
  cycleId,
  editingObjective,
  onClose,
  onSaved,
}: ObjectiveFormModalProps) {
  const [catalog, setCatalog] = useState<Competency[]>([]);
  const [okrs, setOkrs] = useState<StrategicOkr[]>([]);
  const [competencyId, setCompetencyId] = useState<number | null>(
    editingObjective?.competencyId ?? null,
  );
  const [okrId, setOkrId] = useState<number | null>(
    editingObjective?.okrId ?? null,
  );
  const [title, setTitle] = useState(editingObjective?.title ?? '');
  const [competency, setCompetency] = useState(editingObjective?.competency ?? '');
  const [category, setCategory] = useState<CompetencyCategory>(
    editingObjective?.category ?? 'technical',
  );
  const [priority, setPriority] = useState<PriorityLevel>(
    editingObjective?.priority ?? 'medium',
  );
  const [successIndicator, setSuccessIndicator] = useState(
    editingObjective?.successIndicator ?? '',
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    void v2Client.listCompetencies().then(setCatalog).catch(() => {});
    void v4Client.listOkrs({ cycleId }).then(setOkrs).catch(() => {});
  }, [open, cycleId]);

  function handleCatalogSelect(rawValue: string) {
    if (!rawValue) {
      setCompetencyId(null);
      return;
    }
    const id = Number(rawValue);
    const found = catalog.find((c) => c.id === id);
    if (found) {
      setCompetencyId(found.id);
      setCompetency(found.name);
      setCategory(found.category);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (editingObjective) {
        await apiClient.updateObjective(editingObjective.id, {
          title,
          competency,
          competencyId,
          okrId,
          category,
          priority,
          successIndicator,
        });
      } else {
        await apiClient.createObjective(pdiId, {
          title,
          competency,
          competencyId,
          okrId,
          category,
          priority,
          successIndicator,
        });
      }
      onSaved();
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao salvar objetivo de desenvolvimento.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingObjective ? 'Editar Objetivo' : 'Novo Objetivo de Desenvolvimento'}
      subtitle="Associe uma competência do catálogo (ou personalizada) e o critério objetivo de sucesso."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {errorMsg}
          </div>
        ) : null}

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Título do Objetivo *
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            minLength={3}
            placeholder="Ex.: Dominar arquitetura orientada a eventos"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        {catalog.length > 0 ? (
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Competência do Catálogo (opcional)
            </label>
            <select
              value={competencyId ?? ''}
              onChange={(e) => handleCatalogSelect(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Personalizada (digitar abaixo)</option>
              {catalog.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({COMPETENCY_CATEGORY_LABELS[c.category]})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {okrs.length > 0 ? (
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Alinhamento com OKR Estratégico (opcional)
            </label>
            <select
              value={okrId ?? ''}
              onChange={(e) =>
                setOkrId(e.target.value ? Number(e.target.value) : null)
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Sem vínculo direto a OKR</option>
              {okrs.map((o) => (
                <option key={o.id} value={o.id}>
                  [{o.department}] {o.title}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Competência *
            </label>
            <input
              type="text"
              value={competency}
              onChange={(e) => setCompetency(e.target.value)}
              required
              minLength={2}
              placeholder="Ex.: Arquitetura de Software"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Categoria *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CompetencyCategory)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {(Object.keys(COMPETENCY_CATEGORY_LABELS) as CompetencyCategory[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {COMPETENCY_CATEGORY_LABELS[key]}
                  </option>
                ),
              )}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Prioridade *
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as PriorityLevel)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {(Object.keys(PRIORITY_LABELS) as PriorityLevel[]).map((key) => (
                <option key={key} value={key}>
                  {PRIORITY_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Indicador de Sucesso *
          </label>
          <textarea
            rows={2}
            value={successIndicator}
            onChange={(e) => setSuccessIndicator(e.target.value)}
            required
            minLength={3}
            placeholder="Como saberemos que este objetivo foi atingido?"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60"
          >
            {submitting
              ? 'Salvando...'
              : editingObjective
                ? 'Salvar objetivo'
                : 'Adicionar objetivo'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

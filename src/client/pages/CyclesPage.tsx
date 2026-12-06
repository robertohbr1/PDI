import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CalendarPlus, Edit3, Trash2 } from 'lucide-react';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import {
  CYCLE_STATUS_LABELS,
  type Cycle,
  type CycleStatus,
} from '../../shared/types.js';
import { ApiError, apiClient, formatDateBr } from '../api/client.js';
import { Modal } from '../components/Modal.js';
import { CycleStatusBadge } from '../components/StatusBadge.js';

export function CyclesPage() {
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Cycle | null>(null);

  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(getTodayIsoDate());
  const [endDate, setEndDate] = useState(getTodayIsoDate());
  const [status, setStatus] = useState<CycleStatus>('planned');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadCycles = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await apiClient.listCycles();
      setCycles(list);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao carregar ciclos.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCycles();
  }, [loadCycles]);

  function openCreateModal() {
    setEditing(null);
    setName('');
    setStartDate(getTodayIsoDate());
    setEndDate(getTodayIsoDate());
    setStatus('planned');
    setDescription('');
    setFormError(null);
    setModalOpen(true);
  }

  function openEditModal(cycle: Cycle) {
    setEditing(cycle);
    setName(cycle.name);
    setStartDate(cycle.startDate);
    setEndDate(cycle.endDate);
    setStatus(cycle.status);
    setDescription(cycle.description);
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (editing) {
        await apiClient.updateCycle(editing.id, {
          name,
          startDate,
          endDate,
          status,
          description,
        });
      } else {
        await apiClient.createCycle({
          name,
          startDate,
          endDate,
          status,
          description,
        });
      }
      setModalOpen(false);
      await loadCycles();
    } catch (error) {
      setFormError(
        error instanceof ApiError ? error.message : 'Erro ao salvar ciclo.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(cycle: Cycle) {
    if (cycle.pdiCount > 0) {
      setErrorMsg(
        `Não é possível excluir "${cycle.name}" pois existem ${cycle.pdiCount} PDI(s) vinculado(s).`,
      );
      return;
    }
    if (!window.confirm(`Excluir o ciclo "${cycle.name}"?`)) {
      return;
    }
    try {
      await apiClient.deleteCycle(cycle.id);
      await loadCycles();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao excluir ciclo.',
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Ciclos de Desenvolvimento
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Organize os períodos semestrais ou anuais de acompanhamento dos PDIs.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
        >
          <CalendarPlus className="h-4 w-4" />
          <span>Novo Ciclo</span>
        </button>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-36 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : cycles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <p className="font-semibold text-slate-800">Nenhum ciclo cadastrado.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {cycles.map((cycle) => (
            <div
              key={cycle.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <CycleStatusBadge status={cycle.status} />
                    <span className="text-xs font-medium text-slate-500">
                      {cycle.pdiCount} {cycle.pdiCount === 1 ? 'PDI' : 'PDIs'}
                    </span>
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-slate-900">
                    {cycle.name}
                  </h2>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(cycle)}
                    title="Editar"
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(cycle)}
                    title="Excluir"
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <p className="mt-2 text-xs font-medium text-slate-500">
                Vigência: {formatDateBr(cycle.startDate)} até{' '}
                {formatDateBr(cycle.endDate)}
              </p>

              {cycle.description ? (
                <p className="mt-2 text-sm text-slate-600">{cycle.description}</p>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar Ciclo' : 'Novo Ciclo de PDI'}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {formError}
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Nome do Ciclo *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                placeholder="Ex.: Ciclo 2027.1 — Liderança e Escala"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Status *
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as CycleStatus)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              >
                {(Object.keys(CYCLE_STATUS_LABELS) as CycleStatus[]).map((key) => (
                  <option key={key} value={key}>
                    {CYCLE_STATUS_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Data de Início *
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                Data de Término *
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Descrição / Diretrizes
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Foco estratégico e rituais previstos para o período..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? 'Salvando...' : editing ? 'Salvar alterações' : 'Criar ciclo'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

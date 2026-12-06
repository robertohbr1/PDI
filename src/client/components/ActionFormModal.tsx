import { useEffect, useState, type FormEvent } from 'react';
import type { MentorProfile, Training } from '../../shared/learningTypes.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import {
  ACTION_STATUS_LABELS,
  DEVELOPMENT_MODEL_LABELS,
  type ActionStatus,
  type DevelopmentModel,
  type PdiAction,
} from '../../shared/types.js';
import { ApiError, apiClient } from '../api/client.js';
import { formatCurrencyBr, v2Client } from '../api/v2Client.js';
import { Modal } from './Modal.js';

interface ActionFormModalProps {
  open: boolean;
  objectiveId: number;
  editingAction?: PdiAction | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ActionFormModal({
  open,
  objectiveId,
  editingAction,
  onClose,
  onSaved,
}: ActionFormModalProps) {
  const [title, setTitle] = useState(editingAction?.title ?? '');
  const [description, setDescription] = useState(editingAction?.description ?? '');
  const [model702010, setModel702010] = useState<DevelopmentModel>(
    editingAction?.model702010 ?? '70_experience',
  );
  const [dueDate, setDueDate] = useState(editingAction?.dueDate ?? getTodayIsoDate());
  const [status, setStatus] = useState<ActionStatus>(
    editingAction?.status ?? 'not_started',
  );
  const [progress, setProgress] = useState<number>(editingAction?.progress ?? 0);
  const [evidenceNotes, setEvidenceNotes] = useState(
    editingAction?.evidenceNotes ?? '',
  );
  const [trainingId, setTrainingId] = useState<number | null>(
    editingAction?.trainingId ?? null,
  );
  const [mentorEmployeeId, setMentorEmployeeId] = useState<number | null>(
    editingAction?.mentorEmployeeId ?? null,
  );
  const [estimatedCost, setEstimatedCost] = useState<number>(
    editingAction?.estimatedCost ?? 0,
  );
  const [trainings, setTrainings] = useState<Training[]>([]);
  const [mentors, setMentors] = useState<MentorProfile[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    void v2Client.listTrainings(true).then(setTrainings).catch(() => {});
    void v2Client.listMentors().then(setMentors).catch(() => {});
  }, [open]);

  function handleStatusChange(nextStatus: ActionStatus) {
    setStatus(nextStatus);
    if (nextStatus === 'completed') {
      setProgress(100);
    } else if (nextStatus === 'not_started') {
      setProgress(0);
    } else if (nextStatus === 'in_progress' && progress === 0) {
      setProgress(25);
    }
  }

  function handleSelectTraining(rawValue: string) {
    if (!rawValue) {
      setTrainingId(null);
      return;
    }
    const id = Number(rawValue);
    const found = trainings.find((t) => t.id === id);
    if (found) {
      setTrainingId(found.id);
      if (!title.trim()) setTitle(found.title);
      setEstimatedCost(found.cost);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const payload = {
        title,
        description,
        model702010,
        dueDate,
        status,
        progress,
        evidenceNotes,
        trainingId: model702010 === '10_formal' ? trainingId : null,
        mentorEmployeeId: model702010 === '20_social' ? mentorEmployeeId : null,
        estimatedCost,
      };

      if (editingAction) {
        await apiClient.updateAction(editingAction.id, payload);
      } else {
        await apiClient.createAction(objectiveId, payload);
      }
      onSaved();
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao salvar ação do PDI.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingAction ? 'Editar Ação' : 'Nova Ação (Modelo 70-20-10)'}
      subtitle="Classifique a ação entre prática no trabalho (70%), trocas/mentoria (20%) ou ensino formal (10%)."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {errorMsg}
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Pilar 70-20-10 *
            </label>
            <select
              value={model702010}
              onChange={(e) => setModel702010(e.target.value as DevelopmentModel)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {(Object.keys(DEVELOPMENT_MODEL_LABELS) as DevelopmentModel[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {DEVELOPMENT_MODEL_LABELS[key]}
                  </option>
                ),
              )}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Prazo *
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Status *
            </label>
            <select
              value={status}
              onChange={(e) => handleStatusChange(e.target.value as ActionStatus)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {(Object.keys(ACTION_STATUS_LABELS) as ActionStatus[]).map((key) => (
                <option key={key} value={key}>
                  {ACTION_STATUS_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {model702010 === '10_formal' && trainings.length > 0 ? (
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Treinamento do Catálogo (opcional)
            </label>
            <select
              value={trainingId ?? ''}
              onChange={(e) => handleSelectTraining(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Sem vínculo com catálogo</option>
              {trainings.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} — {t.provider} ({formatCurrencyBr(t.cost)})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {model702010 === '20_social' && mentors.length > 0 ? (
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Mentor(a) Vinculado(a) (opcional)
            </label>
            <select
              value={mentorEmployeeId ?? ''}
              onChange={(e) =>
                setMentorEmployeeId(e.target.value ? Number(e.target.value) : null)
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Sem mentor definido</option>
              {mentors.map((m) => (
                <option key={m.employeeId} value={m.employeeId}>
                  {m.name} ({m.department}) — {m.mentorExpertise || m.role}
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Título da Ação *
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            minLength={3}
            placeholder="Ex.: Liderar migração do módulo de pagamentos"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Descrição / Escopo
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalhe entregas esperadas, responsáveis ou recursos necessários."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Custo Estimado (R$)
            </label>
            <input
              type="number"
              min={0}
              step="50"
              value={estimatedCost}
              onChange={(e) => setEstimatedCost(Number(e.target.value) || 0)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-sm font-medium text-slate-700">
            <span>Progresso</span>
            <span className="font-semibold text-indigo-700">{progress}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={progress}
            onChange={(e) => {
              const val = Number(e.target.value);
              setProgress(val);
              if (val === 100) {
                setStatus('completed');
              } else if (val === 0 && status === 'completed') {
                setStatus('not_started');
              } else if (val > 0 && status === 'not_started') {
                setStatus('in_progress');
              }
            }}
            className="w-full accent-indigo-600"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Evidências / Notas de Acompanhamento
          </label>
          <textarea
            rows={2}
            value={evidenceNotes}
            onChange={(e) => setEvidenceNotes(e.target.value)}
            placeholder="Links, entregas concluídas, feedbacks recebidos ou impedimentos."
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
              : editingAction
                ? 'Salvar ação'
                : 'Adicionar ação'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

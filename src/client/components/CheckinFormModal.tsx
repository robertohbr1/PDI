import { useState, type FormEvent } from 'react';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import {
  CHECKIN_AUTHOR_ROLE_LABELS,
  CHECKIN_SENTIMENT_LABELS,
  type CheckinAuthorRole,
  type CheckinSentiment,
} from '../../shared/types.js';
import { ApiError, apiClient } from '../api/client.js';
import { Modal } from './Modal.js';

interface CheckinFormModalProps {
  open: boolean;
  pdiId: number;
  defaultAuthorName: string;
  onClose: () => void;
  onSaved: () => void;
}

export function CheckinFormModal({
  open,
  pdiId,
  defaultAuthorName,
  onClose,
  onSaved,
}: CheckinFormModalProps) {
  const [checkinDate, setCheckinDate] = useState(getTodayIsoDate());
  const [authorName, setAuthorName] = useState(defaultAuthorName);
  const [authorRole, setAuthorRole] = useState<CheckinAuthorRole>('manager');
  const [sentiment, setSentiment] = useState<CheckinSentiment>('on_track');
  const [summary, setSummary] = useState('');
  const [achievements, setAchievements] = useState('');
  const [blockers, setBlockers] = useState('');
  const [nextSteps, setNextSteps] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await apiClient.createCheckin(pdiId, {
        checkinDate,
        authorName,
        authorRole,
        sentiment,
        summary,
        achievements,
        blockers,
        nextSteps,
      });
      onSaved();
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao registrar check-in de acompanhamento.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Registrar Check-in / 1:1"
      subtitle="Documente a evolução, feedbacks, bloqueios e combinados para a próxima conversa."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {errorMsg}
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Data do Check-in *
            </label>
            <input
              type="date"
              value={checkinDate}
              onChange={(e) => setCheckinDate(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Semáforo de Evolução *
            </label>
            <select
              value={sentiment}
              onChange={(e) => setSentiment(e.target.value as CheckinSentiment)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {(Object.keys(CHECKIN_SENTIMENT_LABELS) as CheckinSentiment[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {CHECKIN_SENTIMENT_LABELS[key]}
                  </option>
                ),
              )}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Responsável pelo Registro *
            </label>
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              required
              minLength={2}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Papel *
            </label>
            <select
              value={authorRole}
              onChange={(e) => setAuthorRole(e.target.value as CheckinAuthorRole)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {(Object.keys(CHECKIN_AUTHOR_ROLE_LABELS) as CheckinAuthorRole[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {CHECKIN_AUTHOR_ROLE_LABELS[key]}
                  </option>
                ),
              )}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Resumo da Conversa / Feedback *
          </label>
          <textarea
            rows={2}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            required
            minLength={3}
            placeholder="Principais percepções do 1:1..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Conquistas e Avanços
            </label>
            <textarea
              rows={2}
              value={achievements}
              onChange={(e) => setAchievements(e.target.value)}
              placeholder="Entregas e comportamentos observados..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Impedimentos / Riscos
            </label>
            <textarea
              rows={2}
              value={blockers}
              onChange={(e) => setBlockers(e.target.value)}
              placeholder="Dependências, falta de tempo ou suporte..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Próximos Passos Combinados
          </label>
          <textarea
            rows={2}
            value={nextSteps}
            onChange={(e) => setNextSteps(e.target.value)}
            placeholder="Combinados até o próximo check-in..."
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
            {submitting ? 'Registrando...' : 'Salvar Check-in'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, History, RotateCcw, Send, ShieldCheck } from 'lucide-react';
import type { PerformanceReview } from '../../shared/catalogTypes.js';
import {
  CALIBRATION_ACTION_LABELS,
  CALIBRATION_STATUS_LABELS,
  type CalibrationEvent,
} from '../../shared/talentGovernanceTypes.js';
import type { PersonaRole } from '../../shared/types.js';
import { ApiError, formatDateBr } from '../api/client.js';
import { v3Client } from '../api/v3Client.js';
import { Modal } from './Modal.js';

interface CalibrationModalProps {
  review: PerformanceReview | null;
  actorName: string;
  actorRole: PersonaRole;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

export function CalibrationModal({
  review,
  actorName,
  actorRole,
  onClose,
  onUpdated,
}: CalibrationModalProps) {
  const [performance, setPerformance] = useState<1 | 2 | 3>(2);
  const [potential, setPotential] = useState<1 | 2 | 3>(2);
  const [justification, setJustification] = useState('');
  const [events, setEvents] = useState<CalibrationEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!review) return;
    setPerformance(review.performance);
    setPotential(review.potential);
    setJustification('');
    setErrorMsg(null);

    let active = true;
    setLoadingEvents(true);
    v3Client
      .listCalibrationEvents(review.id)
      .then((data) => {
        if (active) setEvents(data);
      })
      .catch(() => {
        if (active) setEvents([]);
      })
      .finally(() => {
        if (active) setLoadingEvents(false);
      });
    return () => {
      active = false;
    };
  }, [review]);

  if (!review) return null;

  const isScoreChanged =
    performance !== review.performance || potential !== review.potential;

  async function runAction(
    action: 'submitted_for_calibration' | 'calibrated' | 'released' | 'reopened',
  ) {
    if (!review) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await v3Client.calibratePerformanceReview(review.id, {
        action,
        performance: action === 'calibrated' ? performance : undefined,
        potential: action === 'calibrated' ? potential : undefined,
        actorName,
        actorRole,
        justification,
      });
      await onUpdated();
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao executar ação do comitê de calibração.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCalibrateSubmit(e: FormEvent) {
    e.preventDefault();
    await runAction('calibrated');
  }

  return (
    <Modal
      open={Boolean(review)}
      onClose={onClose}
      title={`Comitê de Calibração — ${review.employeeName}`}
      subtitle={`${review.cycleName} · ${review.department} · Status atual: ${CALIBRATION_STATUS_LABELS[review.calibrationStatus]}`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5">
        {errorMsg ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
            {errorMsg}
          </div>
        ) : null}

        <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Nota Inicial do Gestor
            </p>
            <p className="mt-1 text-sm font-bold text-slate-900">
              {review.initialQuadrant.label}
            </p>
            <p className="text-xs text-slate-600">
              Desempenho {review.initialPerformance}/3 · Potencial{' '}
              {review.initialPotential}/3
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              Posição Atual no Comitê
            </p>
            <p className="mt-1 text-sm font-bold text-indigo-800">
              {review.quadrant.label}
            </p>
            <p className="text-xs text-slate-600">
              Desempenho {review.performance}/3 · Potencial {review.potential}/3
              {review.wasAdjustedInCalibration ? ' · Ajustado na calibração' : ''}
            </p>
          </div>
        </div>

        {/* Fluxo para Gestor ou RH enviar ao comitê */}
        {review.calibrationStatus === 'draft' &&
        (actorRole === 'manager' || actorRole === 'hr') ? (
          <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5">
            <div className="text-xs text-indigo-900">
              <p className="font-semibold">Pronto para discussão do Comitê?</p>
              <p className="mt-0.5 opacity-80">
                Envie a avaliação inicial para análise e consenso do RH.
              </p>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void runAction('submitted_for_calibration')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Enviar ao Comitê</span>
            </button>
          </div>
        ) : null}

        {/* Painel de decisão do Comitê (RH) */}
        {actorRole === 'hr' && review.calibrationStatus !== 'released' ? (
          <form
            onSubmit={handleCalibrateSubmit}
            className="space-y-3 rounded-xl border border-slate-200 p-4"
          >
            <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <ShieldCheck className="h-4 w-4 text-indigo-600" />
              Decisão do Comitê (RH)
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Desempenho Calibrado (1–3)
                </label>
                <select
                  value={performance}
                  onChange={(e) =>
                    setPerformance(Number(e.target.value) as 1 | 2 | 3)
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value={1}>1 - Abaixo do esperado</option>
                  <option value={2}>2 - Atende plenamente</option>
                  <option value={3}>3 - Supera expectativas</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Potencial Calibrado (1–3)
                </label>
                <select
                  value={potential}
                  onChange={(e) =>
                    setPotential(Number(e.target.value) as 1 | 2 | 3)
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value={1}>1 - Especialização no nível</option>
                  <option value={2}>2 - Crescimento consistente</option>
                  <option value={3}>3 - Alto potencial de expansão</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Justificativa do Comitê {isScoreChanged ? '* (obrigatória ao alterar nota)' : '(opcional)'}
              </label>
              <textarea
                rows={2}
                required={isScoreChanged}
                value={justification}
                onChange={(e) => setJustification(e.target.value)}
                placeholder="Registre o racional de consenso entre liderança e RH..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              {review.calibrationStatus === 'calibrated' ? (
                <>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void runAction('reopened')}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reabrir</span>
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void runAction('released')}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Liberar Devolutiva</span>
                  </button>
                </>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <span>Confirmar Calibração</span>
              </button>
            </div>
          </form>
        ) : null}

        {actorRole === 'hr' && review.calibrationStatus === 'released' ? (
          <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
            <p className="text-xs font-semibold text-emerald-900">
              Avaliação liberada para devolutiva ao colaborador em{' '}
              {review.releasedAt ? formatDateBr(review.releasedAt) : '—'}.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <input
                type="text"
                value={justification}
                onChange={(e) => setJustification(e.target.value)}
                placeholder="Motivo para reabrir calibração (mín. 5 caracteres)"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={submitting}
                onClick={() => void runAction('reopened')}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reabrir Calibração</span>
              </button>
            </div>
          </div>
        ) : null}

        {/* Auditoria */}
        <div>
          <h4 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <History className="h-3.5 w-3.5" />
            Trilha de Auditoria da Calibração ({events.length})
          </h4>
          {loadingEvents ? (
            <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
          ) : events.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 p-3 text-xs text-slate-500">
              Nenhum evento de comitê registrado ainda.
            </p>
          ) : (
            <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
              {events.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">
                      {CALIBRATION_ACTION_LABELS[ev.action]}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {ev.actorName} · {formatDateBr(ev.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600">
                    Desempenho {ev.previousPerformance}→{ev.newPerformance} · Potencial{' '}
                    {ev.previousPotential}→{ev.newPotential}
                  </p>
                  {ev.justification ? (
                    <p className="mt-1 text-slate-700">"{ev.justification}"</p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

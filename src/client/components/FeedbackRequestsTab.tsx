import { useEffect, useState, type FormEvent } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  MessageSquarePlus,
  Send,
  XCircle,
} from 'lucide-react';
import type { Competency } from '../../shared/catalogTypes.js';
import {
  FEEDBACK_REQUEST_STATUS_LABELS,
  type FeedbackRequest,
  type FeedbackRequestStatus,
} from '../../shared/feedbackTypes.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import { addDaysIsoDate } from '../../shared/templateInstantiation.js';
import {
  PERSONA_ROLE_LABELS,
  type Cycle,
  type Employee,
  type PersonaRole,
} from '../../shared/types.js';
import { ApiError, formatDateBr } from '../api/client.js';
import { feedbackClient } from '../api/feedbackClient.js';
import { usePersona } from '../context/PersonaContext.js';
import { Modal } from './Modal.js';

interface FeedbackRequestsTabProps {
  requests: FeedbackRequest[];
  employees: Employee[];
  competencies: Competency[];
  cycles: Cycle[];
  onRefresh: () => void | Promise<void>;
  onFulfillRequest: (req: FeedbackRequest) => void;
}

const REQUEST_STATUS_BADGE: Record<FeedbackRequestStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  fulfilled: 'bg-emerald-100 text-emerald-800',
  declined: 'bg-slate-100 text-slate-600',
};

export function FeedbackRequestsTab({
  requests,
  employees,
  competencies,
  cycles,
  onRefresh,
  onFulfillRequest,
}: FeedbackRequestsTabProps) {
  const { persona } = usePersona();
  const [modalOpen, setModalOpen] = useState(false);
  const [requesterId, setRequesterId] = useState(0);
  const [responderName, setResponderName] = useState('');
  const [responderRole, setResponderRole] = useState<PersonaRole>('manager');
  const [cycleId, setCycleId] = useState<number | null>(null);
  const [competencyId, setCompetencyId] = useState<number | null>(null);
  const [context, setContext] = useState('');
  const [questions, setQuestions] = useState('');
  const [dueDate, setDueDate] = useState(addDaysIsoDate(getTodayIsoDate(), 7));
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!modalOpen) return;
    const defaultEmp =
      employees.find(
        (e) =>
          persona.role === 'employee'
            ? e.id === persona.employeeId
            : e.id === employees[0]?.id,
      ) ?? employees[0];
    setRequesterId(defaultEmp?.id ?? 0);
    setResponderName(defaultEmp?.managerName ?? 'Gestor Direto');
    setResponderRole('manager');
    setCycleId(cycles.find((c) => c.status === 'active')?.id ?? null);
    setCompetencyId(competencies[0]?.id ?? null);
    setContext('');
    setQuestions('');
    setDueDate(addDaysIsoDate(getTodayIsoDate(), 7));
    setErrorMsg(null);
  }, [modalOpen, employees, competencies, cycles, persona.role, persona.employeeId]);

  function handleRequesterChange(nextId: number) {
    setRequesterId(nextId);
    const emp = employees.find((e) => e.id === nextId);
    if (emp && responderRole === 'manager') {
      setResponderName(emp.managerName);
    }
  }

  async function handleCreateRequest(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      await feedbackClient.createRequest({
        requesterEmployeeId: requesterId,
        responderName,
        responderRole,
        cycleId,
        competencyId,
        context,
        questions,
        dueDate,
      });
      setModalOpen(false);
      await onRefresh();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao criar solicitação de feedback.',
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDecline(req: FeedbackRequest) {
    if (!window.confirm(`Recusar a solicitação de ${req.requesterEmployeeName}?`)) {
      return;
    }
    try {
      await feedbackClient.declineRequest(req.id, {});
      await onRefresh();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao recusar solicitação.',
      );
    }
  }

  const today = getTodayIsoDate();

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-bold text-slate-900">
            Pull Feedback 180° — Solicitações Sob Demanda
          </h2>
          <p className="text-xs text-slate-500">
            Colaboradores pedem retorno objetivo sobre entregas e competências antes de estruturar ou ajustar o PDI.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Solicitar Feedback 180°</span>
        </button>
      </div>

      {errorMsg ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {requests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <CalendarClock className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm text-slate-500">
            Nenhuma solicitação de feedback registrada ainda.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {requests.map((req) => {
            const isOverdue =
              req.status === 'pending' && req.dueDate < today;
            return (
              <div
                key={req.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs ${
                  isOverdue ? 'border-rose-200' : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${REQUEST_STATUS_BADGE[req.status]}`}
                    >
                      {FEEDBACK_REQUEST_STATUS_LABELS[req.status]}
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        isOverdue ? 'text-rose-600' : 'text-slate-500'
                      }`}
                    >
                      Prazo: {formatDateBr(req.dueDate)}
                      {isOverdue ? ' (em atraso)' : ''}
                    </span>
                  </div>

                  <p className="mt-2.5 text-sm font-bold text-slate-900">
                    {req.requesterEmployeeName}{' '}
                    <span className="font-normal text-slate-500">
                      ({req.requesterDepartment}) → {req.responderName} (
                      {PERSONA_ROLE_LABELS[req.responderRole]})
                    </span>
                  </p>

                  {req.competencyName ? (
                    <p className="mt-1 text-xs font-medium text-indigo-700">
                      Competência foco: {req.competencyName}
                    </p>
                  ) : null}

                  <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                    <p>
                      <strong>Entrega / Contexto:</strong> {req.context}
                    </p>
                    {req.questions ? (
                      <p>
                        <strong>Perguntas-guia:</strong> {req.questions}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                  {req.status === 'pending' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onFulfillRequest(req)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700"
                      >
                        <MessageSquarePlus className="h-3.5 w-3.5" />
                        <span>Responder com Feedback</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDecline(req)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-slate-600 hover:bg-slate-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Recusar</span>
                      </button>
                    </>
                  ) : req.status === 'fulfilled' ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        Feedback #{req.fulfilledFeedbackId} registrado
                      </span>
                    </span>
                  ) : (
                    <span className="text-slate-400">Solicitação recusada</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Solicitar Feedback 180° (Pull Feedback)"
        subtitle="Peça retorno estruturado ao seu gestor(a) ou RH sobre uma entrega recente."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreateRequest} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Solicitante *
              </label>
              <select
                value={requesterId}
                disabled={persona.role === 'employee'}
                onChange={(e) => handleRequesterChange(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Papel do Respondente (180°) *
              </label>
              <select
                value={responderRole}
                onChange={(e) => {
                  const nextRole = e.target.value as PersonaRole;
                  setResponderRole(nextRole);
                  if (nextRole === 'hr') setResponderName('RH / People');
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="manager">Gestor(a) Direto(a)</option>
                <option value="hr">RH / People Partner</option>
                <option value="employee">Liderado(a) (Upward 180°)</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Nome do Respondente *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={responderName}
                onChange={(e) => setResponderName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Prazo desejado *
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Competência Relacionada
              </label>
              <select
                value={competencyId ?? ''}
                onChange={(e) =>
                  setCompetencyId(e.target.value ? Number(e.target.value) : null)
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Geral</option>
                {competencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Ciclo
              </label>
              <select
                value={cycleId ?? ''}
                onChange={(e) =>
                  setCycleId(e.target.value ? Number(e.target.value) : null)
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Opcional</option>
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Projeto / Entrega para avaliação *
            </label>
            <input
              type="text"
              required
              minLength={5}
              placeholder="Ex.: Apresentação de resultados Q4 e facilitação do alinhamento..."
              value={context}
              onChange={(e) => setContext(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Perguntas específicas para orientar o feedback
            </label>
            <textarea
              rows={2}
              placeholder="Ex.: O que posso ajustar para elevar minha influência executiva no próximo PDI?"
              value={questions}
              onChange={(e) => setQuestions(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {saving ? 'Enviando...' : 'Enviar Solicitação'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

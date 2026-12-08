import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Calendar,
  CheckCircle2,
  MessageSquarePlus,
  Plus,
  XCircle,
} from 'lucide-react';
import type { Competency } from '../../shared/catalogTypes.js';
import {
  MENTORSHIP_REQUEST_STATUS_LABELS,
  type MentorshipRequest,
  type MentorshipRequestStatus,
  type MentorshipSession,
} from '../../shared/enterpriseOpsTypes.js';
import type { MentorProfile } from '../../shared/learningTypes.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import type { Employee } from '../../shared/types.js';
import { ApiError, formatDateBr } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';
import { v5Client } from '../api/v5Client.js';
import { usePersona } from '../context/PersonaContext.js';
import { Modal } from './Modal.js';

const STATUS_BADGE: Record<MentorshipRequestStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  accepted: 'bg-emerald-100 text-emerald-800',
  declined: 'bg-rose-100 text-rose-800',
  completed: 'bg-indigo-100 text-indigo-800',
};

interface MentorshipWorkflowSectionProps {
  mentors: MentorProfile[];
  employees: Employee[];
  onChanged: () => Promise<void>;
}

export function MentorshipWorkflowSection({
  mentors,
  employees,
  onChanged,
}: MentorshipWorkflowSectionProps) {
  const { persona } = usePersona();
  const [requests, setRequests] = useState<MentorshipRequest[]>([]);
  const [competencies, setCompetencies] = useState<Competency[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modal solicitar mentoria
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [mentorId, setMentorId] = useState(0);
  const [menteeId, setMenteeId] = useState(0);
  const [compId, setCompId] = useState<number | null>(null);
  const [goal, setGoal] = useState('');

  // Modal sessões de mentoria
  const [sessionsModalReq, setSessionsModalReq] =
    useState<MentorshipRequest | null>(null);
  const [sessions, setSessions] = useState<MentorshipSession[]>([]);
  const [sessDate, setSessDate] = useState(getTodayIsoDate());
  const [sessDuration, setSessDuration] = useState(45);
  const [sessTopics, setSessTopics] = useState('');
  const [sessActions, setSessActions] = useState('');

  const loadRequests = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [reqList, compList] = await Promise.all([
        v5Client.listMentorshipRequests(),
        v2Client.listCompetencies(),
      ]);
      const scoped =
        persona.role === 'employee' && persona.employeeId
          ? reqList.filter(
              (r) =>
                r.mentorEmployeeId === persona.employeeId ||
                r.menteeEmployeeId === persona.employeeId,
            )
          : reqList;
      setRequests(scoped);
      setCompetencies(compList);
      if (!mentorId && mentors[0]) setMentorId(mentors[0].employeeId);
      const defaultMentee =
        (persona.role === 'employee' ? persona.employeeId : undefined) ??
        employees[0]?.id ??
        0;
      if (!menteeId && defaultMentee) setMenteeId(defaultMentee);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar solicitações de mentoria.',
      );
    }
  }, [persona.role, persona.employeeId, mentors, employees, mentorId, menteeId]);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  async function handleCreateRequest(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await v5Client.createMentorshipRequest({
        mentorEmployeeId: mentorId,
        menteeEmployeeId: menteeId,
        competencyId: compId,
        goal,
      });
      setReqModalOpen(false);
      setGoal('');
      await loadRequests();
      await onChanged();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao enviar solicitação de mentoria.',
      );
    }
  }

  async function handleDecide(
    reqItem: MentorshipRequest,
    action: 'accept' | 'decline' | 'complete',
  ) {
    setErrorMsg(null);
    try {
      await v5Client.decideMentorshipRequest(reqItem.id, {
        action,
        actorName: persona.actorName,
        actorRole: persona.role,
        notes:
          action === 'accept'
            ? 'Aceita conforme disponibilidade de agenda.'
            : action === 'complete'
              ? 'Ciclo de mentoria concluído.'
              : 'Sem disponibilidade no momento.',
      });
      await loadRequests();
      await onChanged();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao atualizar solicitação de mentoria.',
      );
    }
  }

  async function openSessionsModal(reqItem: MentorshipRequest) {
    setSessionsModalReq(reqItem);
    try {
      const list = await v5Client.listMentorshipSessions(reqItem.id);
      setSessions(list);
    } catch {
      setSessions([]);
    }
  }

  async function handleAddSession(e: FormEvent) {
    e.preventDefault();
    if (!sessionsModalReq) return;
    setErrorMsg(null);
    try {
      await v5Client.addMentorshipSession(sessionsModalReq.id, {
        sessionDate: sessDate,
        durationMinutes: sessDuration,
        topics: sessTopics,
        actionItems: sessActions,
        recordedBy: persona.actorName,
      });
      setSessTopics('');
      setSessActions('');
      const updated = await v5Client.listMentorshipSessions(sessionsModalReq.id);
      setSessions(updated);
      await loadRequests();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao registrar sessão de mentoria.',
      );
    }
  }

  return (
    <div className="space-y-4">
      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <p className="text-xs text-slate-600">
          Solicitações formais respeitam a capacidade máxima de mentorados (`max_mentees`) e mantêm diário de sessões separado dos 1:1 com o gestor.
        </p>
        <button
          type="button"
          disabled={mentors.length === 0}
          onClick={() => setReqModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Solicitar Mentoria</span>
        </button>
      </div>

      {requests.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          Nenhuma solicitação de mentoria registrada.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {requests.map((reqItem) => {
            const isMentorActor =
              persona.role === 'hr' ||
              persona.role === 'manager' ||
              (persona.role === 'employee' &&
                persona.employeeId === reqItem.mentorEmployeeId);

            return (
              <div
                key={reqItem.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[reqItem.status]}`}
                    >
                      {MENTORSHIP_REQUEST_STATUS_LABELS[reqItem.status]}
                    </span>
                    <h3 className="mt-2 text-base font-bold text-slate-900">
                      Mentor(a): {reqItem.mentorName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Mentorado(a): {reqItem.menteeName} ({reqItem.menteeDepartment})
                    </p>
                    {reqItem.competencyName ? (
                      <p className="mt-0.5 text-xs font-medium text-indigo-700">
                        Competência: {reqItem.competencyName}
                      </p>
                    ) : null}
                  </div>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                    {reqItem.sessionCount} sessão(ões)
                  </span>
                </div>

                <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                  <strong>Objetivo:</strong> {reqItem.goal}
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  {reqItem.status === 'accepted' ||
                  reqItem.status === 'completed' ? (
                    <button
                      type="button"
                      onClick={() => void openSessionsModal(reqItem)}
                      className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                      <span>Sessões ({reqItem.sessionCount})</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  {isMentorActor && reqItem.status === 'pending' ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void handleDecide(reqItem, 'decline')}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Recusar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDecide(reqItem, 'accept')}
                        className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Aceitar</span>
                      </button>
                    </div>
                  ) : isMentorActor && reqItem.status === 'accepted' ? (
                    <button
                      type="button"
                      onClick={() => void handleDecide(reqItem, 'complete')}
                      className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Concluir Mentoria
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Solicitar Mentoria */}
      <Modal
        open={reqModalOpen}
        onClose={() => setReqModalOpen(false)}
        title="Solicitar Mentoria Estruturada"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreateRequest} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Mentor(a) *
              </label>
              <select
                value={mentorId}
                onChange={(e) => setMentorId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {mentors.map((m) => (
                  <option key={m.employeeId} value={m.employeeId}>
                    {m.name} ({m.acceptedRequestCount}/{m.maxMentees} vagas)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Mentorado(a) *
              </label>
              <select
                value={menteeId}
                disabled={persona.role === 'employee'}
                onChange={(e) => setMenteeId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Competência Foco (opcional)
            </label>
            <select
              value={compId ?? ''}
              onChange={(e) =>
                setCompId(e.target.value ? Number(e.target.value) : null)
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Geral / Carreira</option>
              {competencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Objetivo da Mentoria *
            </label>
            <textarea
              rows={2}
              required
              minLength={5}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReqModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Enviar Solicitação
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Sessões de Mentoria */}
      <Modal
        open={Boolean(sessionsModalReq)}
        onClose={() => setSessionsModalReq(null)}
        title={
          sessionsModalReq
            ? `Sessões: ${sessionsModalReq.mentorName} & ${sessionsModalReq.menteeName}`
            : 'Sessões'
        }
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          <form
            onSubmit={handleAddSession}
            className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Data *
                </label>
                <input
                  type="date"
                  required
                  value={sessDate}
                  onChange={(e) => setSessDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Duração (min)
                </label>
                <input
                  type="number"
                  min={15}
                  max={240}
                  value={sessDuration}
                  onChange={(e) => setSessDuration(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Tópicos discutidos *
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={sessTopics}
                onChange={(e) => setSessTopics(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Combinados / Próximos passos
              </label>
              <input
                type="text"
                value={sessActions}
                onChange={(e) => setSessActions(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white"
              >
                Registrar Sessão
              </button>
            </div>
          </form>

          <div className="max-h-56 space-y-2 overflow-y-auto">
            {sessions.length === 0 ? (
              <p className="text-xs text-slate-500">Nenhuma sessão registrada ainda.</p>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-slate-200 p-3 text-xs"
                >
                  <div className="flex items-center justify-between text-slate-500">
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                      <Calendar className="h-3.5 w-3.5 text-indigo-600" />
                      {formatDateBr(s.sessionDate)} · {s.durationMinutes} min
                    </span>
                    <span>Por {s.recordedBy}</span>
                  </div>
                  <p className="mt-1 font-medium text-slate-900">{s.topics}</p>
                  {s.actionItems ? (
                    <p className="mt-0.5 text-slate-600">
                      Combinados: {s.actionItems}
                    </p>
                  ) : null}
                  <div className="mt-2">
                    <a
                      href={`/api/mentorship/sessions/${s.id}/ics`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Calendar className="h-3 w-3" />
                      <span>Baixar convite (.ics)</span>
                    </a>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}

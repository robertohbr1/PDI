import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CalendarPlus,
  CheckCircle2,
  Download,
  Plus,
  Repeat,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  ONE_ON_ONE_STATUS_LABELS,
  type OneOnOneMeeting,
} from '../../shared/journeyTypes.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import { addDaysIsoDate } from '../../shared/templateInstantiation.js';
import type { Employee, PdiDetail, PdiSummary } from '../../shared/types.js';
import { ApiError, apiClient } from '../api/client.js';
import { ecosystemClient } from '../api/ecosystemClient.js';
import { journeyClient } from '../api/journeyClient.js';
import { Modal } from '../components/Modal.js';
import { usePersona } from '../context/PersonaContext.js';

export function OneOnOnePage() {
  const { persona, employees } = usePersona();
  const [meetings, setMeetings] = useState<OneOnOneMeeting[]>([]);
  const [pdis, setPdis] = useState<PdiSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Novo 1:1
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState<number>(persona.employeeId ?? 0);
  const [scheduledAt, setScheduledAt] = useState(`${addDaysIsoDate(getTodayIsoDate(), 3)}T15:00`);
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [pdiId, setPdiId] = useState<number | null>(null);
  const [summaryNotes, setSummaryNotes] = useState('');
  const [carryRecurring, setCarryRecurring] = useState(true);

  // Novo item de pauta por reunião
  const [agendaInputs, setAgendaInputs] = useState<Record<number, { title: string; recurring: boolean }>>({});
  const [aiSuggestion, setAiSuggestion] = useState<{
    meetingId: number;
    openingPrompt: string;
    topics: Array<{ title: string; notes: string }>;
  } | null>(null);

  // Converter tópico em ação do PDI
  const [convertModal, setConvertModal] = useState<{
    meeting: OneOnOneMeeting;
    agendaItemId: number;
    title: string;
  } | null>(null);
  const [pdiDetail, setPdiDetail] = useState<PdiDetail | null>(null);
  const [targetObjectiveId, setTargetObjectiveId] = useState(0);
  const [dueDate, setDueDate] = useState(addDaysIsoDate(getTodayIsoDate(), 21));

  const targetEmployeeList: Employee[] =
    persona.role === 'employee'
      ? employees.filter((e) => e.id === persona.employeeId)
      : persona.role === 'manager'
        ? employees.filter((e) => e.managerName === persona.managerName)
        : employees;

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [list, pdiList] = await Promise.all([
        journeyClient.listOneOnOnes({
          employeeId: persona.role === 'employee' ? persona.employeeId : undefined,
          managerName: persona.role === 'manager' ? persona.managerName : undefined,
        }),
        apiClient.listPdis({
          employeeId: persona.role === 'employee' ? persona.employeeId : undefined,
          managerName: persona.role === 'manager' ? persona.managerName : undefined,
          excludePip: persona.role === 'employee',
        }),
      ]);
      setMeetings(list);
      setPdis(pdiList);
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'Erro ao carregar reuniões 1:1.');
    } finally {
      setLoading(false);
    }
  }, [persona.role, persona.employeeId, persona.managerName]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const defaultEmp = targetEmployeeList[0];
    if (defaultEmp && !selectedEmpId) {
      setSelectedEmpId(defaultEmp.id);
    }
  }, [targetEmployeeList, selectedEmpId]);

  async function handleCreateMeeting(e: FormEvent) {
    e.preventDefault();
    const emp = employees.find((item) => item.id === selectedEmpId) ?? targetEmployeeList[0];
    if (!emp) return;
    await journeyClient.createOneOnOne({
      employeeId: emp.id,
      managerName: emp.managerName,
      pdiId,
      scheduledAt,
      durationMinutes,
      summaryNotes,
      carryRecurringFromPrevious: carryRecurring,
      initialAgendaItems: [],
    });
    setModalOpen(false);
    setSummaryNotes('');
    await loadData();
  }

  async function handleAddAgendaItem(meetingId: number) {
    const entry = agendaInputs[meetingId];
    if (!entry || entry.title.trim().length < 2) return;
    await journeyClient.addAgendaItem(meetingId, {
      title: entry.title,
      notes: '',
      proposedByRole: persona.role,
      proposedByName: persona.actorName,
      recurring: entry.recurring,
    });
    setAgendaInputs((prev) => ({ ...prev, [meetingId]: { title: '', recurring: false } }));
    await loadData();
  }

  async function handleAiSuggest(meeting: OneOnOneMeeting) {
    const res = await ecosystemClient.suggestOneOnOneAgenda({
      actorName: persona.actorName,
      actorRole: persona.role,
      optIn: true,
      employeeId: meeting.employeeId,
      pdiId: meeting.pdiId,
    });
    setAiSuggestion({
      meetingId: meeting.id,
      openingPrompt: res.openingPrompt,
      topics: res.topics,
    });
  }

  async function openConvertModal(meeting: OneOnOneMeeting, agendaItemId: number, title: string) {
    const targetPdi =
      meeting.pdiId ?? pdis.find((p) => p.employeeId === meeting.employeeId)?.id ?? null;
    if (!targetPdi) {
      setErrorMsg('Este colaborador ainda não possui um PDI para vincular a ação.');
      return;
    }
    const detail = await apiClient.getPdiDetail(targetPdi);
    setPdiDetail(detail);
    setTargetObjectiveId(detail.objectives[0]?.id ?? 0);
    setConvertModal({ meeting, agendaItemId, title });
  }

  async function handleConvert(e: FormEvent) {
    e.preventDefault();
    if (!convertModal || !targetObjectiveId) return;
    await journeyClient.convertAgendaItemToAction(convertModal.agendaItemId, {
      objectiveId: targetObjectiveId,
      dueDate,
      model702010: '70_experience',
    });
    setConvertModal(null);
    await loadData();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            1:1 Colaborativo & Pautas Co-criadas
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            O avaliado propõe a pauta, carrega tópicos recorrentes, gera sugestões com IA e
            transforma combinados em ações do PDI.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
        >
          <CalendarPlus className="h-4 w-4" />
          <span>Agendar 1:1</span>
        </button>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : meetings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          Nenhuma reunião 1:1 cadastrada neste escopo.
        </div>
      ) : (
        <div className="space-y-4">
          {meetings.map((m) => {
            const draftAgenda = agendaInputs[m.id] ?? { title: '', recurring: false };
            return (
              <div key={m.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-slate-900">
                        1:1 {m.employeeName} ↔ {m.managerName}
                      </h2>
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-800">
                        {ONE_ON_ONE_STATUS_LABELS[m.status]}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {m.scheduledAt.replace('T', ' às ')} · {m.durationMinutes} min
                      {m.pdiTitle ? ` · PDI: ${m.pdiTitle}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleAiSuggest(m)}
                      className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      <Wand2 className="h-3.5 w-3.5" />
                      <span>IA: Sugerir pauta</span>
                    </button>
                    <a
                      href={journeyClient.getOneOnOneIcsUrl(m.id)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Calendário (.ics)</span>
                    </a>
                    {m.status === 'scheduled' ? (
                      <button
                        type="button"
                        onClick={() =>
                          void journeyClient
                            .updateOneOnOne(m.id, { status: 'completed' })
                            .then(loadData)
                        }
                        className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Concluir 1:1
                      </button>
                    ) : null}
                  </div>
                </div>

                {aiSuggestion?.meetingId === m.id ? (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs space-y-2">
                    <p className="font-bold text-indigo-950">{aiSuggestion.openingPrompt}</p>
                    <div className="space-y-1.5">
                      {aiSuggestion.topics.map((t) => (
                        <div
                          key={t.title}
                          className="flex items-center justify-between gap-2 rounded-lg bg-white p-2"
                        >
                          <div>
                            <p className="font-semibold text-slate-800">{t.title}</p>
                            <p className="text-slate-500">{t.notes}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void journeyClient
                                .addAgendaItem(m.id, {
                                  title: t.title,
                                  notes: t.notes,
                                  proposedByRole: persona.role,
                                  proposedByName: persona.actorName,
                                  recurring: false,
                                })
                                .then(loadData)
                            }
                            className="shrink-0 rounded-lg bg-indigo-600 px-2.5 py-1 font-semibold text-white"
                          >
                            + Incluir
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* Itens da Pauta */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Pauta compartilhada ({m.agendaItems.length})
                  </p>
                  {m.agendaItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() =>
                            void journeyClient
                              .updateAgendaItem(item.id, { completed: !item.completed })
                              .then(loadData)
                          }
                          className={`mt-0.5 rounded-full p-0.5 ${
                            item.completed ? 'text-emerald-600' : 'text-slate-400'
                          }`}
                          aria-label="Alternar conclusão"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                        <div>
                          <p
                            className={`font-semibold ${
                              item.completed ? 'line-through text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Proposto por {item.proposedByName} ({item.proposedByRole})
                            {item.recurring ? ' · Recorrente' : ''}
                            {item.convertedActionId ? ' · Convertido em ação do PDI' : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {!item.convertedActionId ? (
                          <button
                            type="button"
                            onClick={() => void openConvertModal(m, item.id, item.title)}
                            className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50"
                          >
                            Virar ação no PDI
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => void journeyClient.removeAgendaItem(item.id).then(loadData)}
                          className="rounded-lg p-1 text-slate-400 hover:text-rose-600"
                          aria-label="Excluir tópico"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={draftAgenda.title}
                      onChange={(e) =>
                        setAgendaInputs((prev) => ({
                          ...prev,
                          [m.id]: { ...draftAgenda, title: e.target.value },
                        }))
                      }
                      placeholder="Propor novo tópico de pauta..."
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <label className="inline-flex items-center gap-1 text-xs text-slate-600">
                      <input
                        type="checkbox"
                        checked={draftAgenda.recurring}
                        onChange={(e) =>
                          setAgendaInputs((prev) => ({
                            ...prev,
                            [m.id]: { ...draftAgenda, recurring: e.target.checked },
                          }))
                        }
                      />
                      <Repeat className="h-3.5 w-3.5" />
                      <span>Recorrente</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleAddAgendaItem(m.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Adicionar</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Agendar 1:1 */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Agendar Reunião 1:1">
        <form onSubmit={(e) => void handleCreateMeeting(e)} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Colaborador</label>
            <select
              value={selectedEmpId}
              onChange={(e) => setSelectedEmpId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {targetEmployeeList.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} (Gestor: {emp.managerName})
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Data e hora</label>
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Duração (min)</label>
              <input
                type="number"
                min={15}
                max={180}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              PDI associado (opcional)
            </label>
            <select
              value={pdiId ?? ''}
              onChange={(e) => setPdiId(e.target.value ? Number(e.target.value) : null)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Sem vínculo específico</option>
              {pdis
                .filter((p) => p.employeeId === selectedEmpId)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={carryRecurring}
              onChange={(e) => setCarryRecurring(e.target.checked)}
            />
            <span>Carregar tópicos recorrentes da última reunião 1:1</span>
          </label>
          <textarea
            rows={2}
            value={summaryNotes}
            onChange={(e) => setSummaryNotes(e.target.value)}
            placeholder="Objetivo ou contexto desta conversa..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="w-full rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Confirmar Agendamento
          </button>
        </form>
      </Modal>

      {/* Modal Converter em Ação */}
      <Modal
        open={Boolean(convertModal)}
        onClose={() => setConvertModal(null)}
        title="Transformar tópico em Ação 70% do PDI"
      >
        <form onSubmit={(e) => void handleConvert(e)} className="space-y-4">
          <p className="text-xs text-slate-600">
            Tópico: <strong>{convertModal?.title}</strong>
          </p>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Objetivo de destino ({pdiDetail?.title})
            </label>
            <select
              value={targetObjectiveId}
              onChange={(e) => setTargetObjectiveId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {pdiDetail?.objectives.map((obj) => (
                <option key={obj.id} value={obj.id}>
                  {obj.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Data-alvo</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Criar Ação no PDI
          </button>
        </form>
      </Modal>
    </div>
  );
}

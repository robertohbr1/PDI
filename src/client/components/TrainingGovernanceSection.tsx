import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Award, CheckCircle2, Plus, Star, XCircle } from 'lucide-react';
import type { Training } from '../../shared/learningTypes.js';
import { HR_APPROVAL_COST_THRESHOLD } from '../../shared/trainingGovernanceRules.js';
import {
  TRAINING_REQUEST_STATUS_LABELS,
  type TrainingEffectivenessSummary,
  type TrainingEvaluation,
  type TrainingRequest,
  type TrainingRequestStatus,
} from '../../shared/trainingGovernanceTypes.js';
import type { Cycle, Employee } from '../../shared/types.js';
import { ApiError, apiClient, formatDateBr } from '../api/client.js';
import { formatCurrencyBr } from '../api/v2Client.js';
import { v4Client } from '../api/v4Client.js';
import { usePersona } from '../context/PersonaContext.js';
import { Modal } from './Modal.js';

const REQ_BADGE: Record<TrainingRequestStatus, string> = {
  pending_manager: 'bg-amber-100 text-amber-800',
  pending_hr: 'bg-indigo-100 text-indigo-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-rose-100 text-rose-800',
};

interface TrainingGovernanceSectionProps {
  mode: 'requests' | 'kirkpatrick';
  trainings: Training[];
  cycles: Cycle[];
}

export function TrainingGovernanceSection({
  mode,
  trainings,
  cycles,
}: TrainingGovernanceSectionProps) {
  const { persona } = usePersona();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [requests, setRequests] = useState<TrainingRequest[]>([]);
  const [evaluations, setEvaluations] = useState<TrainingEvaluation[]>([]);
  const [summaries, setSummaries] = useState<TrainingEffectivenessSummary[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modal Nova Solicitação
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [reqEmployeeId, setReqEmployeeId] = useState(0);
  const [reqCycleId, setReqCycleId] = useState(0);
  const [reqTrainingId, setReqTrainingId] = useState<number | null>(null);
  const [reqCustomTitle, setReqCustomTitle] = useState('');
  const [reqProvider, setReqProvider] = useState('');
  const [reqCost, setReqCost] = useState(0);
  const [reqJustification, setReqJustification] = useState('');

  // Modal L1 Reação/NPS
  const [evalModalOpen, setEvalModalOpen] = useState(false);
  const [evalTrainingId, setEvalTrainingId] = useState(0);
  const [evalEmployeeId, setEvalEmployeeId] = useState(0);
  const [evalReaction, setEvalReaction] = useState(5);
  const [evalNps, setEvalNps] = useState(9);
  const [evalRecommend, setEvalRecommend] = useState(true);
  const [evalNotes, setEvalNotes] = useState('');

  // Modal L3 Aplicação Prática
  const [appModalEval, setAppModalEval] = useState<TrainingEvaluation | null>(
    null,
  );
  const [appScore, setAppScore] = useState(4);
  const [appNotes, setAppNotes] = useState('');

  const loadData = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [empList, reqList, evalList, sumList] = await Promise.all([
        apiClient.listEmployees({ activeOnly: true }),
        v4Client.listTrainingRequests({
          employeeId:
            persona.role === 'employee' ? persona.employeeId : undefined,
        }),
        v4Client.listTrainingEvaluations({
          employeeId:
            persona.role === 'employee' ? persona.employeeId : undefined,
        }),
        v4Client.listTrainingEffectivenessSummaries(),
      ]);
      setEmployees(empList);
      setRequests(reqList);
      setEvaluations(evalList);
      setSummaries(sumList);

      const defaultEmp =
        (persona.role === 'employee' ? persona.employeeId : undefined) ??
        empList[0]?.id ??
        0;
      if (!reqEmployeeId) setReqEmployeeId(defaultEmp);
      if (!evalEmployeeId) setEvalEmployeeId(defaultEmp);
      if (!reqCycleId && cycles[0]) {
        setReqCycleId(
          cycles.find((c) => c.status === 'active')?.id ?? cycles[0].id,
        );
      }
      if (!evalTrainingId && trainings[0]) setEvalTrainingId(trainings[0].id);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar alçadas e eficácia de treinamentos.',
      );
    }
  }, [
    persona.role,
    persona.employeeId,
    cycles,
    trainings,
    reqEmployeeId,
    evalEmployeeId,
    reqCycleId,
    evalTrainingId,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function handleSelectCatalogTraining(raw: string) {
    if (!raw) {
      setReqTrainingId(null);
      return;
    }
    const id = Number(raw);
    const found = trainings.find((t) => t.id === id);
    if (found) {
      setReqTrainingId(found.id);
      setReqCustomTitle(found.title);
      setReqProvider(found.provider);
      setReqCost(found.cost);
    }
  }

  async function handleCreateRequest(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await v4Client.createTrainingRequest({
        employeeId: reqEmployeeId,
        cycleId: reqCycleId,
        trainingId: reqTrainingId,
        pdiActionId: null,
        customTitle: reqCustomTitle,
        provider: reqProvider,
        estimatedCost: reqCost,
        justification: reqJustification,
      });
      setReqModalOpen(false);
      setReqJustification('');
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao criar solicitação.',
      );
    }
  }

  async function handleDecide(
    reqItem: TrainingRequest,
    decision: 'approve' | 'reject',
  ) {
    let notes = '';
    if (decision === 'reject') {
      const input = window.prompt(
        `Motivo da reprovação para "${reqItem.trainingTitle}":`,
      );
      if (!input || input.trim().length < 3) return;
      notes = input.trim();
    } else {
      notes = 'Aprovado conforme alinhamento ao PDI.';
    }

    setErrorMsg(null);
    try {
      await v4Client.decideTrainingRequest(reqItem.id, {
        decision,
        actorName: persona.actorName,
        actorRole: persona.role,
        notes,
      });
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao registrar decisão na solicitação.',
      );
    }
  }

  async function handleCreateEvaluation(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await v4Client.createTrainingEvaluation({
        trainingId: evalTrainingId,
        employeeId: evalEmployeeId,
        pdiActionId: null,
        reactionScore: evalReaction,
        npsScore: evalNps,
        wouldRecommend: evalRecommend,
        reactionNotes: evalNotes,
      });
      setEvalModalOpen(false);
      setEvalNotes('');
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao registrar avaliação L1.',
      );
    }
  }

  async function handleSaveApplication(e: FormEvent) {
    e.preventDefault();
    if (!appModalEval) return;
    setErrorMsg(null);
    try {
      await v4Client.evaluateTrainingApplication(appModalEval.id, {
        applicationScore: appScore,
        applicationNotes: appNotes,
        evaluatedBy: persona.actorName,
      });
      setAppModalEval(null);
      setAppNotes('');
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao registrar avaliação de aplicação L3.',
      );
    }
  }

  return (
    <div className="space-y-5">
      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {mode === 'requests' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs text-slate-600">
              Regra de alçada: cursos até{' '}
              <strong>{formatCurrencyBr(HR_APPROVAL_COST_THRESHOLD)}</strong> são
              aprovados diretamente pelo gestor; acima disso passam por{' '}
              <strong>Gestor → RH / Orçamento</strong>.
            </p>
            <button
              type="button"
              onClick={() => setReqModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Solicitar Treinamento / Verba</span>
            </button>
          </div>

          {requests.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              Nenhuma solicitação de treinamento registrada.
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {requests.map((reqItem) => {
                const canDecide =
                  (reqItem.status === 'pending_manager' &&
                    (persona.role === 'manager' || persona.role === 'hr')) ||
                  (reqItem.status === 'pending_hr' && persona.role === 'hr');

                return (
                  <div
                    key={reqItem.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${REQ_BADGE[reqItem.status]}`}
                        >
                          {TRAINING_REQUEST_STATUS_LABELS[reqItem.status]}
                        </span>
                        <h3 className="mt-2 text-base font-bold text-slate-900">
                          {reqItem.trainingTitle}
                        </h3>
                        <p className="text-xs text-slate-500">
                          {reqItem.employeeName} ({reqItem.employeeDepartment}) ·{' '}
                          {reqItem.cycleName}
                        </p>
                      </div>
                      <span className="text-sm font-bold text-slate-900">
                        {reqItem.estimatedCost === 0
                          ? 'Gratuito'
                          : formatCurrencyBr(reqItem.estimatedCost)}
                      </span>
                    </div>

                    <p className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                      <strong>Justificativa:</strong> {reqItem.justification}
                    </p>

                    <div className="mt-3 space-y-1 text-[11px] text-slate-500">
                      {reqItem.managerDecisionAt ? (
                        <p>
                          Gestor ({reqItem.managerDecisionBy}):{' '}
                          {formatDateBr(reqItem.managerDecisionAt)}
                        </p>
                      ) : null}
                      {reqItem.hrDecisionAt ? (
                        <p>
                          RH ({reqItem.hrDecisionBy}):{' '}
                          {formatDateBr(reqItem.hrDecisionAt)}
                        </p>
                      ) : null}
                      {reqItem.decisionNotes ? (
                        <p className="text-slate-700">
                          Nota: {reqItem.decisionNotes}
                        </p>
                      ) : null}
                    </div>

                    {canDecide ? (
                      <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={() => void handleDecide(reqItem, 'reject')}
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          <span>Reprovar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDecide(reqItem, 'approve')}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Aprovar Etapa</span>
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Kirkpatrick L1 & L3 */
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <p className="text-xs text-slate-600">
              Avalie a <strong>Reação / NPS (Nível 1)</strong> após o curso e a{' '}
              <strong>Aplicação Prática no Trabalho (Nível 3)</strong> após 30–60 dias.
            </p>
            <button
              type="button"
              onClick={() => setEvalModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Star className="h-3.5 w-3.5" />
              <span>Registrar Reação / NPS (L1)</span>
            </button>
          </div>

          {summaries.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {summaries.map((sum) => (
                <div
                  key={sum.trainingId}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <p className="text-sm font-bold text-slate-900">
                    {sum.trainingTitle}
                  </p>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-lg bg-slate-50 p-2">
                      <p className="text-[11px] text-slate-500">Reação L1</p>
                      <p className="font-bold text-slate-900">
                        {sum.averageReactionScore}/5
                      </p>
                    </div>
                    <div className="rounded-lg bg-indigo-50 p-2">
                      <p className="text-[11px] text-indigo-700">NPS</p>
                      <p className="font-bold text-indigo-900">{sum.nps}</p>
                    </div>
                    <div className="rounded-lg bg-emerald-50 p-2">
                      <p className="text-[11px] text-emerald-700">Aplicação L3</p>
                      <p className="font-bold text-emerald-900">
                        {sum.averageApplicationScore !== null
                          ? `${sum.averageApplicationScore}/5`
                          : 'Pendente'}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          <div className="space-y-3">
            {evaluations.map((ev) => (
              <div
                key={ev.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">
                      {ev.trainingTitle}
                    </p>
                    <p className="text-xs text-slate-500">
                      {ev.employeeName} · Reação L1: {ev.reactionScore}/5 · NPS:{' '}
                      {ev.npsScore}/10
                    </p>
                  </div>

                  {ev.applicationScore !== null ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                      <Award className="h-3.5 w-3.5" />
                      Aplicação L3: {ev.applicationScore}/5
                    </span>
                  ) : persona.role !== 'employee' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAppModalEval(ev);
                        setAppScore(4);
                        setAppNotes('');
                      }}
                      className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                    >
                      Avaliar Aplicação L3 (Gestor)
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400">
                      Aguardando L3 do gestor
                    </span>
                  )}
                </div>

                {ev.reactionNotes ? (
                  <p className="mt-2 text-xs text-slate-700">
                    <strong>Reação:</strong> {ev.reactionNotes}
                  </p>
                ) : null}
                {ev.applicationNotes ? (
                  <p className="mt-1 text-xs text-emerald-800">
                    <strong>Aplicação ({ev.applicationEvaluatedBy}):</strong>{' '}
                    {ev.applicationNotes}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Solicitar Treinamento */}
      <Modal
        open={reqModalOpen}
        onClose={() => setReqModalOpen(false)}
        title="Solicitar Treinamento / Verba"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleCreateRequest} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Colaborador *
              </label>
              <select
                value={reqEmployeeId}
                disabled={persona.role === 'employee'}
                onChange={(e) => setReqEmployeeId(Number(e.target.value))}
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
                Ciclo *
              </label>
              <select
                value={reqCycleId}
                onChange={(e) => setReqCycleId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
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
              Curso do Catálogo (opcional)
            </label>
            <select
              value={reqTrainingId ?? ''}
              onChange={(e) => handleSelectCatalogTraining(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Curso externo personalizado</option>
              {trainings.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({formatCurrencyBr(t.cost)})
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Título do Treinamento *
              </label>
              <input
                type="text"
                required
                minLength={3}
                value={reqCustomTitle}
                onChange={(e) => setReqCustomTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Investimento (R$) *
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={reqCost}
                onChange={(e) => setReqCost(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Justificativa vinculada ao PDI *
            </label>
            <textarea
              rows={2}
              required
              minLength={5}
              value={reqJustification}
              onChange={(e) => setReqJustification(e.target.value)}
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

      {/* Modal L1 Reação */}
      <Modal
        open={evalModalOpen}
        onClose={() => setEvalModalOpen(false)}
        title="Avaliação de Reação & NPS (Kirkpatrick Nível 1)"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateEvaluation} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Treinamento *
            </label>
            <select
              value={evalTrainingId}
              onChange={(e) => setEvalTrainingId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {trainings.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Colaborador *
            </label>
            <select
              value={evalEmployeeId}
              disabled={persona.role === 'employee'}
              onChange={(e) => setEvalEmployeeId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Nota de Reação (1 a 5)
              </label>
              <input
                type="number"
                min={1}
                max={5}
                value={evalReaction}
                onChange={(e) => setEvalReaction(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                NPS (0 a 10)
              </label>
              <input
                type="number"
                min={0}
                max={10}
                value={evalNps}
                onChange={(e) => setEvalNps(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={evalRecommend}
              onChange={(e) => setEvalRecommend(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600"
            />
            <span>Recomendaria este treinamento para colegas</span>
          </label>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Comentários
            </label>
            <textarea
              rows={2}
              value={evalNotes}
              onChange={(e) => setEvalNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEvalModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Salvar Avaliação L1
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal L3 Aplicação Prática */}
      <Modal
        open={Boolean(appModalEval)}
        onClose={() => setAppModalEval(null)}
        title="Avaliar Aplicação Prática (Kirkpatrick Nível 3)"
        subtitle={
          appModalEval
            ? `${appModalEval.trainingTitle} — ${appModalEval.employeeName}`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveApplication} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Nota de Aplicação no Trabalho (1 a 5) *
            </label>
            <input
              type="number"
              min={1}
              max={5}
              value={appScore}
              onChange={(e) => setAppScore(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Evidências observadas no dia a dia *
            </label>
            <textarea
              rows={3}
              required
              minLength={3}
              value={appNotes}
              onChange={(e) => setAppNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAppModalEval(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Confirmar Aplicação L3
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

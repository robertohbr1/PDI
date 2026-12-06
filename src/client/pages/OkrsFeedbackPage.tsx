import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Flag, Plus, Trash2, Wand2 } from 'lucide-react';
import type { Competency } from '../../shared/catalogTypes.js';
import type {
  ContinuousFeedback,
  FeedbackAnalytics,
  FeedbackFramework,
  FeedbackKind,
  FeedbackRequest,
  FeedbackVisibility,
} from '../../shared/feedbackTypes.js';
import {
  OKR_STATUS_LABELS,
  type OkrStatus,
  type StrategicOkr,
} from '../../shared/growthTypes.js';
import type { Cycle, Employee, PdiSummary } from '../../shared/types.js';
import { ApiError, apiClient } from '../api/client.js';
import { feedbackClient } from '../api/feedbackClient.js';
import { v2Client } from '../api/v2Client.js';
import { v4Client } from '../api/v4Client.js';
import { FeedbackFormModal } from '../components/FeedbackFormModal.js';
import { FeedbackHubSection } from '../components/FeedbackHubSection.js';
import { FeedbackRequestsTab } from '../components/FeedbackRequestsTab.js';
import { GeneratePdiFromFeedbackModal } from '../components/GeneratePdiFromFeedbackModal.js';
import { Modal } from '../components/Modal.js';
import { usePersona } from '../context/PersonaContext.js';

const OKR_BADGE: Record<OkrStatus, string> = {
  on_track: 'bg-emerald-100 text-emerald-800',
  at_risk: 'bg-amber-100 text-amber-800',
  completed: 'bg-indigo-100 text-indigo-800',
};

export function OkrsFeedbackPage() {
  const navigate = useNavigate();
  const { persona } = usePersona();
  const [tab, setTab] = useState<'feedbacks' | 'requests' | 'okrs'>('feedbacks');

  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [competencies, setCompetencies] = useState<Competency[]>([]);
  const [feedbacks, setFeedbacks] = useState<ContinuousFeedback[]>([]);
  const [requests, setRequests] = useState<FeedbackRequest[]>([]);
  const [analytics, setAnalytics] = useState<FeedbackAnalytics | null>(null);
  const [okrs, setOkrs] = useState<StrategicOkr[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState<number | undefined>(
    undefined,
  );
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filtros de Feedback
  const [filterEmployeeId, setFilterEmployeeId] = useState<number | undefined>(
    undefined,
  );
  const [filterKind, setFilterKind] = useState<FeedbackKind | undefined>(
    undefined,
  );
  const [filterFramework, setFilterFramework] = useState<
    FeedbackFramework | undefined
  >(undefined);
  const [filterVisibility, setFilterVisibility] = useState<
    FeedbackVisibility | undefined
  >(undefined);
  const [pendingPdiOnly, setPendingPdiOnly] = useState(false);

  // Modais Feedback & Motor PDI
  const [fbModalOpen, setFbModalOpen] = useState(false);
  const [editingFeedback, setEditingFeedback] =
    useState<ContinuousFeedback | null>(null);
  const [fulfillingRequest, setFulfillingRequest] =
    useState<FeedbackRequest | null>(null);

  const [generatePdiModal, setGeneratePdiModal] = useState<{
    open: boolean;
    employeeId?: number;
    selectedIds?: number[];
  }>({ open: false });

  // Modal Converter em Objetivo de PDI Existente
  const [convertFeedback, setConvertFeedback] =
    useState<ContinuousFeedback | null>(null);
  const [employeePdis, setEmployeePdis] = useState<PdiSummary[]>([]);
  const [targetPdiId, setTargetPdiId] = useState(0);
  const [convertTitle, setConvertTitle] = useState('');
  const [convertOkrId, setConvertOkrId] = useState<number | null>(null);
  const [convertAuto702010, setConvertAuto702010] = useState(true);

  // Modal OKR
  const [okrModalOpen, setOkrModalOpen] = useState(false);
  const [editingOkr, setEditingOkr] = useState<StrategicOkr | null>(null);
  const [okrCycleId, setOkrCycleId] = useState(0);
  const [okrDepartment, setOkrDepartment] = useState('Corporativo');
  const [okrTitle, setOkrTitle] = useState('');
  const [okrKeyResults, setOkrKeyResults] = useState('');
  const [okrOwner, setOkrOwner] = useState('');
  const [okrProgress, setOkrProgress] = useState(0);
  const [okrStatus, setOkrStatus] = useState<OkrStatus>('on_track');

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const effectiveEmpId =
        persona.role === 'employee' ? persona.employeeId : filterEmployeeId;
      const [cycleList, empList, compList, fbList, reqList, stats, okrList] =
        await Promise.all([
          apiClient.listCycles(),
          apiClient.listEmployees({ activeOnly: true }),
          v2Client.listCompetencies(),
          feedbackClient.listFeedbacks({
            employeeId: effectiveEmpId,
            kind: filterKind,
            framework: filterFramework,
            visibility:
              persona.role === 'employee' ? undefined : filterVisibility,
            viewerRole: persona.role,
            pendingPdiOnly,
          }),
          feedbackClient.listRequests({
            employeeId:
              persona.role === 'employee' ? persona.employeeId : undefined,
          }),
          feedbackClient.getAnalytics({ cycleId: selectedCycleId }),
          v4Client.listOkrs({ cycleId: selectedCycleId }),
        ]);

      setCycles(cycleList);
      setEmployees(empList);
      setCompetencies(compList);
      setFeedbacks(fbList);
      setRequests(reqList);
      setAnalytics(stats);
      setOkrs(okrList);
      if (!okrCycleId && cycleList[0]) setOkrCycleId(cycleList[0].id);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar Feedbacks e OKRs.',
      );
    } finally {
      setLoading(false);
    }
  }, [
    persona.role,
    persona.employeeId,
    selectedCycleId,
    filterEmployeeId,
    filterKind,
    filterFramework,
    filterVisibility,
    pendingPdiOnly,
    okrCycleId,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function openConvertModal(fb: ContinuousFeedback) {
    setConvertFeedback(fb);
    setConvertTitle(
      fb.competencyName
        ? `Desenvolver ${fb.competencyName} (Feedback)`
        : 'Plano de ação a partir de feedback contínuo',
    );
    setConvertOkrId(null);
    setConvertAuto702010(true);
    try {
      const pdis = await apiClient.listPdis({ employeeId: fb.employeeId });
      const editable = pdis.filter((p) => p.status !== 'submitted');
      setEmployeePdis(editable);
      setTargetPdiId(editable[0]?.id ?? 0);
    } catch {
      setEmployeePdis([]);
      setTargetPdiId(0);
    }
  }

  async function handleConvertFeedback(e: FormEvent) {
    e.preventDefault();
    if (!convertFeedback || !targetPdiId) return;
    setErrorMsg(null);
    try {
      await feedbackClient.convertFeedbackToObjective(convertFeedback.id, {
        pdiId: targetPdiId,
        title: convertTitle.trim() || undefined,
        priority: 'high',
        okrId: convertOkrId,
        autoGenerate702010: convertAuto702010,
      });
      setConvertFeedback(null);
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao converter feedback em objetivo de PDI.',
      );
    }
  }

  function openCreateOkr() {
    setEditingOkr(null);
    setOkrCycleId(
      selectedCycleId ??
        cycles.find((c) => c.status === 'active')?.id ??
        cycles[0]?.id ??
        0,
    );
    setOkrDepartment('Engenharia');
    setOkrTitle('');
    setOkrKeyResults('');
    setOkrOwner(persona.actorName);
    setOkrProgress(0);
    setOkrStatus('on_track');
    setOkrModalOpen(true);
  }

  function openEditOkr(okr: StrategicOkr) {
    setEditingOkr(okr);
    setOkrCycleId(okr.cycleId);
    setOkrDepartment(okr.department);
    setOkrTitle(okr.title);
    setOkrKeyResults(okr.keyResults);
    setOkrOwner(okr.ownerName);
    setOkrProgress(okr.progress);
    setOkrStatus(okr.status);
    setOkrModalOpen(true);
  }

  async function handleSaveOkr(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const payload = {
        cycleId: okrCycleId,
        department: okrDepartment,
        title: okrTitle,
        keyResults: okrKeyResults,
        ownerName: okrOwner,
        progress: okrProgress,
        status: okrStatus,
      };
      if (editingOkr) {
        await v4Client.updateOkr(editingOkr.id, payload);
      } else {
        await v4Client.createOkr(payload);
      }
      setOkrModalOpen(false);
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao salvar OKR.',
      );
    }
  }

  async function handleDeleteOkr(okr: StrategicOkr) {
    if (!window.confirm(`Remover OKR "${okr.title}"?`)) return;
    try {
      await v4Client.deleteOkr(okr.id);
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao excluir OKR.',
      );
    }
  }

  const pendingReqCount = requests.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Feedback Contínuo 180° → PDI & OKRs
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Feedback estruturado com Coach anti-viés, Pull Feedback sob demanda e motor que origina o PDI em 70-20-10.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'okrs' ? (
            <>
              <select
                value={selectedCycleId ?? ''}
                onChange={(e) =>
                  setSelectedCycleId(
                    e.target.value ? Number(e.target.value) : undefined,
                  )
                }
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Todos os ciclos</option>
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              {persona.role !== 'employee' ? (
                <button
                  type="button"
                  onClick={openCreateOkr}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-4 w-4" />
                  <span>Novo OKR</span>
                </button>
              ) : null}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() =>
                  setGeneratePdiModal({
                    open: true,
                    employeeId:
                      persona.role === 'employee'
                        ? persona.employeeId
                        : filterEmployeeId,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-sm font-semibold text-indigo-800 hover:bg-indigo-100"
              >
                <Wand2 className="h-4 w-4" />
                <span>Gerar PDI de Feedbacks</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingFeedback(null);
                  setFulfillingRequest(null);
                  setFbModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-4 w-4" />
                <span>Registrar Feedback</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab('feedbacks')}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold ${
            tab === 'feedbacks'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Feedback & Origem de PDI ({feedbacks.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('requests')}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold ${
            tab === 'requests'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Solicitações 180° ({pendingReqCount} pendente(s))
        </button>
        <button
          type="button"
          onClick={() => setTab('okrs')}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold ${
            tab === 'okrs'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          OKRs Estratégicos ({okrs.length})
        </button>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : tab === 'feedbacks' ? (
        <FeedbackHubSection
          analytics={analytics}
          feedbacks={feedbacks}
          employees={employees}
          filterEmployeeId={filterEmployeeId}
          filterKind={filterKind}
          filterFramework={filterFramework}
          filterVisibility={filterVisibility}
          pendingPdiOnly={pendingPdiOnly}
          onFilterEmployeeChange={setFilterEmployeeId}
          onFilterKindChange={setFilterKind}
          onFilterFrameworkChange={setFilterFramework}
          onFilterVisibilityChange={setFilterVisibility}
          onPendingPdiOnlyChange={setPendingPdiOnly}
          onOpenConvertToObjective={(fb) => void openConvertModal(fb)}
          onOpenGeneratePdi={(employeeId, selectedIds) =>
            setGeneratePdiModal({ open: true, employeeId, selectedIds })
          }
          onEditDraft={(fb) => {
            setEditingFeedback(fb);
            setFulfillingRequest(null);
            setFbModalOpen(true);
          }}
          onRefresh={loadData}
        />
      ) : tab === 'requests' ? (
        <FeedbackRequestsTab
          requests={requests}
          employees={employees}
          competencies={competencies}
          cycles={cycles}
          onRefresh={loadData}
          onFulfillRequest={(req) => {
            setEditingFeedback(null);
            setFulfillingRequest(req);
            setFbModalOpen(true);
          }}
        />
      ) : okrs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Flag className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm text-slate-500">
            Nenhum OKR estratégico cadastrado para este filtro.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {okrs.map((okr) => (
            <div
              key={okr.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                      {okr.department}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${OKR_BADGE[okr.status]}`}
                    >
                      {OKR_STATUS_LABELS[okr.status]}
                    </span>
                  </div>
                  {persona.role !== 'employee' ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditOkr(okr)}
                        className="rounded px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-100"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteOkr(okr)}
                        className="rounded p-1 text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}
                </div>

                <h3 className="mt-2.5 text-base font-bold text-slate-900">
                  {okr.title}
                </h3>
                <p className="mt-1 text-xs text-slate-600">{okr.keyResults}</p>
              </div>

              <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Owner: {okr.ownerName}</span>
                  <span className="font-bold text-slate-900">
                    {okr.progress}%
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-indigo-600"
                    style={{ width: `${okr.progress}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  {okr.cycleName} · {okr.linkedObjectivesCount} objetivo(s) de PDI alinhado(s)
                </p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Feedback 180° + Coach ao vivo */}
      <FeedbackFormModal
        open={fbModalOpen}
        onClose={() => {
          setFbModalOpen(false);
          setEditingFeedback(null);
          setFulfillingRequest(null);
        }}
        employees={employees}
        competencies={competencies}
        cycles={cycles}
        editingFeedback={editingFeedback}
        fulfillingRequest={fulfillingRequest}
        onSaved={loadData}
        onSavedAndGeneratePdi={async (saved) => {
          await loadData();
          setGeneratePdiModal({
            open: true,
            employeeId: saved.employeeId,
            selectedIds: [saved.id],
          });
        }}
      />

      {/* Modal Gerar PDI Completo a partir de Feedbacks */}
      <GeneratePdiFromFeedbackModal
        open={generatePdiModal.open}
        onClose={() => setGeneratePdiModal({ open: false })}
        employees={employees}
        cycles={cycles}
        okrs={okrs}
        feedbacks={feedbacks}
        initialEmployeeId={generatePdiModal.employeeId}
        initialSelectedFeedbackIds={generatePdiModal.selectedIds}
        onGenerated={(pdi) => {
          navigate(`/pdis/${pdi.id}`);
        }}
      />

      {/* Modal Adicionar Feedback a PDI Existente */}
      <Modal
        open={Boolean(convertFeedback)}
        onClose={() => setConvertFeedback(null)}
        title="Transformar Feedback em Objetivo do PDI"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleConvertFeedback} className="space-y-4">
          {employeePdis.length === 0 ? (
            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
              Este colaborador não possui nenhum PDI editável aberto. Use o botão "Gerar Novo PDI".
            </p>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  PDI de Destino *
                </label>
                <select
                  value={targetPdiId}
                  onChange={(e) => setTargetPdiId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {employeePdis.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.cycleName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Título do Objetivo *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={convertTitle}
                  onChange={(e) => setConvertTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Vincular a OKR (opcional)
                </label>
                <select
                  value={convertOkrId ?? ''}
                  onChange={(e) =>
                    setConvertOkrId(
                      e.target.value ? Number(e.target.value) : null,
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="">Sem OKR</option>
                  {okrs.map((o) => (
                    <option key={o.id} value={o.id}>
                      [{o.department}] {o.title}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={convertAuto702010}
                  onChange={(e) => setConvertAuto702010(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <span>
                  Gerar automaticamente ações 70-20-10 (Feedforward + Mentor + Curso)
                </span>
              </label>
            </>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setConvertFeedback(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            {employeePdis.length > 0 ? (
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
              >
                Criar Objetivo no PDI
              </button>
            ) : null}
          </div>
        </form>
      </Modal>

      {/* Modal OKR */}
      <Modal
        open={okrModalOpen}
        onClose={() => setOkrModalOpen(false)}
        title={editingOkr ? 'Editar OKR Estratégico' : 'Novo OKR Estratégico'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveOkr} className="space-y-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Ciclo *
              </label>
              <select
                value={okrCycleId}
                onChange={(e) => setOkrCycleId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Departamento / Área *
              </label>
              <input
                type="text"
                required
                value={okrDepartment}
                onChange={(e) => setOkrDepartment(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Objetivo Estratégico (O) *
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={okrTitle}
              onChange={(e) => setOkrTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Resultados-Chave (KRs) *
            </label>
            <textarea
              rows={2}
              required
              minLength={3}
              value={okrKeyResults}
              onChange={(e) => setOkrKeyResults(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Responsável *
              </label>
              <input
                type="text"
                required
                value={okrOwner}
                onChange={(e) => setOkrOwner(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Progresso (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={okrProgress}
                onChange={(e) => setOkrProgress(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Status
              </label>
              <select
                value={okrStatus}
                onChange={(e) => setOkrStatus(e.target.value as OkrStatus)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {(Object.keys(OKR_STATUS_LABELS) as OkrStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {OKR_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setOkrModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Salvar OKR
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ClipboardList,
  Edit3,
  GitBranch,
  Plus,
  Settings2,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  SUCCESSION_READINESS_LABELS,
  type CriticalPositionSuccession,
  type JobPosition,
  type SuccessionCandidate,
  type SuccessionReadiness,
} from '../../shared/catalogTypes.js';
import {
  BENCH_STRENGTH_LABELS,
  RETENTION_ALERT_LABELS,
  RISK_LEVEL_LABELS,
  type BenchStrengthStatus,
  type EmployeeRetentionRisk,
  type RetentionAlertLevel,
  type RiskLevel,
} from '../../shared/talentGovernanceTypes.js';
import type { Cycle, Employee } from '../../shared/types.js';
import { ApiError, apiClient } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';
import { v3Client } from '../api/v3Client.js';
import { Modal } from '../components/Modal.js';
import { RetentionRiskModal } from '../components/RetentionRiskModal.js';
import { usePersona } from '../context/PersonaContext.js';

const READINESS_BADGE: Record<SuccessionReadiness, string> = {
  ready_now: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  ready_1_2_years: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  ready_3_plus: 'bg-amber-100 text-amber-800 border-amber-200',
};

const BENCH_BADGE: Record<BenchStrengthStatus, string> = {
  strong: 'bg-emerald-100 text-emerald-800',
  moderate: 'bg-indigo-100 text-indigo-800',
  vulnerable: 'bg-amber-100 text-amber-800',
  critical_gap: 'bg-rose-100 text-rose-800',
};

const ALERT_BADGE: Record<RetentionAlertLevel, string> = {
  critical: 'bg-rose-100 text-rose-800',
  elevated: 'bg-amber-100 text-amber-800',
  moderate: 'bg-sky-100 text-sky-800',
  low: 'bg-emerald-100 text-emerald-800',
};

export function SuccessionPage() {
  const { persona } = usePersona();
  const [activeTab, setActiveTab] = useState<'pipeline' | 'retention'>('pipeline');
  const [positions, setPositions] = useState<CriticalPositionSuccession[]>([]);
  const [allPositions, setAllPositions] = useState<JobPosition[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [retentionRisks, setRetentionRisks] = useState<EmployeeRetentionRisk[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [modalPosId, setModalPosId] = useState<number | null>(null);
  const [editingCandidate, setEditingCandidate] = useState<SuccessionCandidate | null>(null);
  const [employeeId, setEmployeeId] = useState(0);
  const [readiness, setReadiness] = useState<SuccessionReadiness>('ready_1_2_years');
  const [notes, setNotes] = useState('');

  const [criticalModalOpen, setCriticalModalOpen] = useState(false);

  const [riskModalState, setRiskModalState] = useState<{
    open: boolean;
    employee: Employee | null;
    existing: EmployeeRetentionRisk | null;
  }>({ open: false, employee: null, existing: null });

  const [pdiCandidate, setPdiCandidate] = useState<SuccessionCandidate | null>(null);
  const [pdiCycleId, setPdiCycleId] = useState(0);
  const [generatingPdi, setGeneratingPdi] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [succList, posList, empList, cycleList, riskList] = await Promise.all([
        v2Client.listSuccession(),
        v2Client.listPositions(),
        apiClient.listEmployees({ activeOnly: true }),
        apiClient.listCycles(),
        v3Client.listRetentionRisks(),
      ]);
      setPositions(succList);
      setAllPositions(posList);
      setEmployees(empList);
      setCycles(cycleList);
      setRetentionRisks(riskList);
      if (!employeeId && empList[0]) setEmployeeId(empList[0].id);
      if (!pdiCycleId) {
        const activeCycle = cycleList.find((c) => c.status === 'active') ?? cycleList[0];
        if (activeCycle) setPdiCycleId(activeCycle.id);
      }
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar mapa de sucessão e risco de retenção.',
      );
    } finally {
      setLoading(false);
    }
  }, [employeeId, pdiCycleId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openAddCandidate(positionId: number) {
    setEditingCandidate(null);
    setModalPosId(positionId);
    setEmployeeId(employees[0]?.id ?? 0);
    setReadiness('ready_1_2_years');
    setNotes('');
  }

  function openEditCandidate(candidate: SuccessionCandidate) {
    setEditingCandidate(candidate);
    setModalPosId(candidate.positionId);
    setEmployeeId(candidate.employeeId);
    setReadiness(candidate.readiness);
    setNotes(candidate.notes);
  }

  async function handleSaveCandidate(e: FormEvent) {
    e.preventDefault();
    if (!modalPosId) return;
    setErrorMsg(null);
    try {
      if (editingCandidate) {
        await v2Client.updateSuccessionCandidate(editingCandidate.id, {
          readiness,
          notes,
        });
      } else {
        await v2Client.addSuccessionCandidate({
          positionId: modalPosId,
          employeeId,
          readiness,
          notes,
        });
      }
      setModalPosId(null);
      setEditingCandidate(null);
      setNotes('');
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao salvar sucessor.',
      );
    }
  }

  async function handleDeleteCandidate(cand: SuccessionCandidate) {
    if (!window.confirm(`Remover "${cand.employeeName}" como sucessor?`)) return;
    setErrorMsg(null);
    try {
      await v2Client.deleteSuccessionCandidate(cand.id);
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao remover sucessor.',
      );
    }
  }

  async function handleToggleCritical(posId: number, isCritical: boolean) {
    setErrorMsg(null);
    try {
      await v2Client.updatePosition(posId, { isCritical });
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao atualizar criticidade do cargo.',
      );
    }
  }

  async function handleRemoveCriticalPosition(pos: CriticalPositionSuccession) {
    if (
      !window.confirm(
        `Remover "${pos.positionName}" da lista de cargos críticos para sucessão?`,
      )
    ) {
      return;
    }
    await handleToggleCritical(pos.positionId, false);
  }

  async function handleGenerateSuccessionPdi(e: FormEvent) {
    e.preventDefault();
    if (!pdiCandidate || !pdiCycleId) return;
    setGeneratingPdi(true);
    setErrorMsg(null);
    try {
      await v3Client.generateSuccessionPdi(pdiCandidate.id, {
        cycleId: pdiCycleId,
        actorName: persona.actorName,
        actorRole: persona.role,
      });
      setPdiCandidate(null);
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao gerar PDI de sucessão.',
      );
    } finally {
      setGeneratingPdi(false);
    }
  }

  function openRiskModalForEmployee(empId: number) {
    const emp = employees.find((e) => e.id === empId) ?? null;
    if (!emp) return;
    const existing = retentionRisks.find((r) => r.employeeId === empId) ?? null;
    setRiskModalState({ open: true, employee: emp, existing });
  }

  const strongCount = positions.filter((p) => p.benchStrength === 'strong').length;
  const criticalGapCount = positions.filter(
    (p) => p.benchStrength === 'critical_gap',
  ).length;
  const highRiskTalentsCount = retentionRisks.filter(
    (r) => r.alertLevel === 'critical' || r.alertLevel === 'elevated',
  ).length;

  const riskLevelsDesc: RiskLevel[] = ['high', 'medium', 'low'];
  const impactLevelsAsc: RiskLevel[] = ['low', 'medium', 'high'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sucessão, Cobertura & Risco de Retenção
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Mapeamento de prontidão de sucessores, força de bancada (*bench strength*) e matriz de risco de saída × impacto da perda.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCriticalModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Settings2 className="h-4 w-4" />
          <span>Gerenciar Cargos Críticos</span>
        </button>
      </div>

      {/* KPIs de Cobertura & Retenção */}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Cargos Críticos</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{positions.length}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs">
          <p className="text-xs font-medium text-emerald-700">Cobertura Sólida</p>
          <p className="mt-1 text-2xl font-bold text-emerald-900">{strongCount}</p>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-xs">
          <p className="text-xs font-medium text-rose-700">Risco Crítico de Sucessão</p>
          <p className="mt-1 text-2xl font-bold text-rose-900">{criticalGapCount}</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
          <p className="text-xs font-medium text-amber-800">Risco Alto / Elevado</p>
          <p className="mt-1 text-2xl font-bold text-amber-900">
            {highRiskTalentsCount}
          </p>
        </div>
      </div>

      {/* Abas */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('pipeline')}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'pipeline'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Pipeline de Sucessão ({positions.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('retention')}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'retention'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Matriz de Risco de Retenção ({retentionRisks.length})
        </button>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : activeTab === 'pipeline' ? (
        positions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <GitBranch className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-2 text-sm text-slate-500">
              Nenhum cargo crítico cadastrado.
            </p>
            <button
              type="button"
              onClick={() => setCriticalModalOpen(true)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Incluir Cargo Crítico</span>
            </button>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {positions.map((pos) => (
              <div
                key={pos.positionId}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                          {pos.department}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${BENCH_BADGE[pos.benchStrength]}`}
                        >
                          {BENCH_STRENGTH_LABELS[pos.benchStrength]}
                        </span>
                      </div>
                      <h2 className="mt-2 text-lg font-bold text-slate-900">
                        {pos.positionName}
                      </h2>
                      {pos.trackName ? (
                        <p className="text-xs text-slate-500">{pos.trackName}</p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openAddCandidate(pos.positionId)}
                        className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Sucessor</span>
                      </button>
                      <button
                        type="button"
                        title="Remover cargo de críticos"
                        onClick={() => void handleRemoveCriticalPosition(pos)}
                        className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Ocupantes atuais & Risco */}
                  {pos.currentIncumbents.length > 0 ? (
                    <div className="mt-3 rounded-xl bg-slate-50 p-2.5 text-xs">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Ocupante(s) Atual(is)
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {pos.currentIncumbents.map((inc) => (
                          <button
                            key={inc.id}
                            type="button"
                            onClick={() => openRiskModalForEmployee(inc.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:border-indigo-300"
                          >
                            <span>{inc.name}</span>
                            {inc.alertLevel ? (
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${ALERT_BADGE[inc.alertLevel]}`}
                              >
                                Risco {RETENTION_ALERT_LABELS[inc.alertLevel]}
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400">
                                Avaliar risco
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {pos.coverageAlert ? (
                    <div className="mt-3 flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{pos.coverageAlert}</span>
                    </div>
                  ) : null}

                  <div className="mt-4 space-y-2.5">
                    {pos.candidates.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
                        Alerta de risco: nenhum sucessor mapeado para este cargo crítico.
                      </p>
                    ) : (
                      pos.candidates.map((cand) => (
                        <div
                          key={cand.id}
                          className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <Link
                                to={`/colaboradores/${cand.employeeId}`}
                                className="font-semibold text-slate-900 hover:text-indigo-600"
                              >
                                {cand.employeeName}
                              </Link>
                              <p className="text-[11px] text-slate-500">
                                {cand.employeeRole} · {cand.employeeDepartment}
                              </p>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                title="Editar sucessor"
                                onClick={() => openEditCandidate(cand)}
                                className="rounded p-0.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title="Remover sucessor"
                                onClick={() => void handleDeleteCandidate(cand)}
                                className="rounded p-0.5 text-rose-500 hover:bg-rose-50 hover:text-rose-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${READINESS_BADGE[cand.readiness]}`}
                            >
                              {SUCCESSION_READINESS_LABELS[cand.readiness]}
                            </span>
                            {cand.targetReadinessPercent !== null ? (
                              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                                Aderência: {cand.targetReadinessPercent}%
                              </span>
                            ) : null}
                          </div>

                          {cand.notes ? (
                            <p className="mt-1.5 text-slate-600">{cand.notes}</p>
                          ) : null}

                          <div className="mt-2 border-t border-slate-200 pt-2">
                            {cand.developmentPdiId ? (
                              <Link
                                to={`/pdis/${cand.developmentPdiId}`}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:underline"
                              >
                                <ClipboardList className="h-3.5 w-3.5" />
                                <span>
                                  {cand.developmentPdiTitle ?? 'PDI de Sucessão'} (
                                  {cand.developmentPdiProgress ?? 0}%)
                                </span>
                              </Link>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPdiCandidate(cand)}
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 hover:text-indigo-900"
                              >
                                <Sparkles className="h-3.5 w-3.5" />
                                <span>Gerar PDI de Sucessão</span>
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : (
        /* Aba Matriz de Risco de Retenção */
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="mb-4 flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-indigo-600" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Matriz 3×3: Risco de Saída × Impacto da Perda
                </h2>
                <p className="text-xs text-slate-500">
                  Clique em qualquer colaborador abaixo para atualizar fatores de risco e plano de retenção.
                </p>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              {riskLevelsDesc.map((flight) =>
                impactLevelsAsc.map((impact) => {
                  const cellItems = retentionRisks.filter(
                    (r) => r.flightRisk === flight && r.impactOfLoss === impact,
                  );
                  const isCriticalCell = flight === 'high' && impact === 'high';
                  const isElevatedCell =
                    (flight === 'high' && impact === 'medium') ||
                    (flight === 'medium' && impact === 'high');

                  return (
                    <div
                      key={`${flight}-${impact}`}
                      className={`min-h-32 rounded-xl border p-3.5 ${
                        isCriticalCell
                          ? 'border-rose-300 bg-rose-50/60'
                          : isElevatedCell
                            ? 'border-amber-300 bg-amber-50/50'
                            : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-semibold uppercase text-slate-600">
                        <span>
                          Saída: {RISK_LEVEL_LABELS[flight]} · Impacto:{' '}
                          {RISK_LEVEL_LABELS[impact]}
                        </span>
                        <span className="rounded-full bg-white px-2 py-0.5 text-slate-800 ring-1 ring-slate-200">
                          {cellItems.length}
                        </span>
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {cellItems.map((item) => (
                          <button
                            key={item.employeeId}
                            type="button"
                            onClick={() => openRiskModalForEmployee(item.employeeId)}
                            className="w-full rounded-lg bg-white px-2.5 py-2 text-left text-xs shadow-2xs ring-1 ring-slate-200 hover:ring-indigo-300"
                          >
                            <p className="font-semibold text-slate-900">
                              {item.employeeName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {item.positionName ?? item.employeeRole} ·{' '}
                              {item.department}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                }),
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">
              Colaboradores Ativos — Avaliar Risco de Retenção
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="pb-2.5 pr-4">Colaborador</th>
                    <th className="pb-2.5 pr-4">Departamento</th>
                    <th className="pb-2.5 pr-4">Alerta</th>
                    <th className="pb-2.5 pr-4">Plano de Mitigação</th>
                    <th className="pb-2.5 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {employees.map((emp) => {
                    const risk = retentionRisks.find(
                      (r) => r.employeeId === emp.id,
                    );
                    return (
                      <tr key={emp.id}>
                        <td className="py-2.5 pr-4">
                          <p className="font-semibold text-slate-900">{emp.name}</p>
                          <p className="text-xs text-slate-500">
                            {emp.positionName ?? emp.role}
                          </p>
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-slate-600">
                          {emp.department}
                        </td>
                        <td className="py-2.5 pr-4">
                          {risk ? (
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ALERT_BADGE[risk.alertLevel]}`}
                            >
                              {RETENTION_ALERT_LABELS[risk.alertLevel]}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">
                              Não avaliado
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-4 text-xs text-slate-600">
                          {risk?.mitigationPlan || '—'}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => openRiskModalForEmployee(emp.id)}
                            className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            {risk ? 'Editar' : 'Avaliar'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Modal Indicar / Editar Sucessor */}
      <Modal
        open={modalPosId !== null}
        onClose={() => {
          setModalPosId(null);
          setEditingCandidate(null);
        }}
        title={
          editingCandidate
            ? `Editar Sucessor — ${editingCandidate.employeeName}`
            : 'Indicar Sucessor'
        }
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveCandidate} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Colaborador(a) Sucessor(a) *
            </label>
            <select
              value={employeeId}
              disabled={Boolean(editingCandidate)}
              onChange={(e) => setEmployeeId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.department})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Prontidão *
            </label>
            <select
              value={readiness}
              onChange={(e) => setReadiness(e.target.value as SuccessionReadiness)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {(Object.keys(SUCCESSION_READINESS_LABELS) as SuccessionReadiness[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {SUCCESSION_READINESS_LABELS[key]}
                  </option>
                ),
              )}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Plano de preparação / Notas
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setModalPosId(null);
                setEditingCandidate(null);
              }}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              {editingCandidate ? 'Salvar Alterações' : 'Salvar Sucessor'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Gerenciar Cargos Críticos */}
      <Modal
        open={criticalModalOpen}
        onClose={() => setCriticalModalOpen(false)}
        title="Gerenciar Cargos Críticos"
        subtitle="Marque os cargos estratégicos que devem compor o pipeline de sucessão."
        maxWidthClass="max-w-lg"
      >
        {allPositions.length === 0 ? (
          <p className="text-sm text-slate-500">
            Nenhum cargo cadastrado. Cadastre cargos em Competências & Carreira primeiro.
          </p>
        ) : (
          <div className="space-y-2">
            {allPositions.map((pos) => (
              <label
                key={pos.id}
                className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 px-3.5 py-2.5 hover:bg-slate-50"
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">{pos.name}</p>
                  <p className="text-xs text-slate-500">
                    {pos.department}
                    {pos.trackName ? ` · ${pos.trackName}` : ''}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={pos.isCritical}
                  onChange={(e) => void handleToggleCritical(pos.id, e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
              </label>
            ))}
          </div>
        )}
      </Modal>

      {/* Modal Gerar PDI de Sucessão */}
      <Modal
        open={Boolean(pdiCandidate)}
        onClose={() => setPdiCandidate(null)}
        title={
          pdiCandidate
            ? `Gerar PDI de Sucessão — ${pdiCandidate.employeeName}`
            : 'Gerar PDI de Sucessão'
        }
        subtitle={
          pdiCandidate
            ? `Cargo-alvo crítico: ${pdiCandidate.positionName}`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleGenerateSuccessionPdi} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Ciclo do PDI *
            </label>
            <select
              value={pdiCycleId}
              onChange={(e) => setPdiCycleId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPdiCandidate(null)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={generatingPdi}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {generatingPdi ? 'Gerando...' : 'Gerar PDI e Vincular'}
            </button>
          </div>
        </form>
      </Modal>

      <RetentionRiskModal
        open={riskModalState.open}
        employee={riskModalState.employee}
        existingRisk={riskModalState.existing}
        assessedBy={persona.actorName}
        onClose={() =>
          setRiskModalState({ open: false, employee: null, existing: null })
        }
        onSaved={loadData}
      />
    </div>
  );
}

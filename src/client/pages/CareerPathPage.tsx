import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Compass,
  Handshake,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  CAREER_MOVE_TYPE_LABELS,
  type CareerMoveType,
  type CareerTargetOption,
} from '../../shared/careerPathTypes.js';
import { PROFICIENCY_LEVEL_LABELS } from '../../shared/catalogTypes.js';
import type { CareerSimulationResponse } from '../../shared/recommendationTypes.js';
import type { Cycle, Employee } from '../../shared/types.js';
import { ApiError, apiClient } from '../api/client.js';
import { formatCurrencyBr } from '../api/v2Client.js';
import { v3Client } from '../api/v3Client.js';
import { Modal } from '../components/Modal.js';
import { CategoryBadge } from '../components/StatusBadge.js';
import { usePersona } from '../context/PersonaContext.js';

const MOVE_BADGE_STYLE: Record<CareerMoveType, string> = {
  same_role: 'bg-slate-100 text-slate-700',
  vertical: 'bg-indigo-100 text-indigo-800',
  lateral: 'bg-sky-100 text-sky-800',
  cross_department: 'bg-amber-100 text-amber-800',
};

export function CareerPathPage() {
  const { persona } = usePersona();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number>(0);
  const [options, setOptions] = useState<CareerTargetOption[]>([]);
  const [moveFilter, setMoveFilter] = useState<'all' | 'vertical' | 'lateral'>('all');
  const [selectedTargetId, setSelectedTargetId] = useState<number | null>(null);
  const [simulationData, setSimulationData] =
    useState<CareerSimulationResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [simLoading, setSimLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [generateModalOpen, setGenerateModalOpen] = useState(false);
  const [genCycleId, setGenCycleId] = useState<number>(0);
  const [genTitle, setGenTitle] = useState('');
  const [genCareerGoal, setGenCareerGoal] = useState('');
  const [genMaxObjectives, setGenMaxObjectives] = useState(3);
  const [genBudgetFriendlyOnly, setGenBudgetFriendlyOnly] = useState(false);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadBase() {
      setLoading(true);
      setErrorMsg(null);
      try {
        const [empList, cycleList] = await Promise.all([
          apiClient.listEmployees({ activeOnly: true }),
          apiClient.listCycles(),
        ]);
        if (!active) return;

        const scopedEmps =
          persona.role === 'employee' && persona.employeeId
            ? empList.filter((e) => e.id === persona.employeeId)
            : persona.role === 'manager' && persona.managerName
              ? empList.filter((e) => e.managerName === persona.managerName)
              : empList;

        setEmployees(scopedEmps);
        setCycles(cycleList);

        const activeCycle =
          cycleList.find((c) => c.status === 'active') ?? cycleList[0];
        if (activeCycle) setGenCycleId(activeCycle.id);

        const paramEmpId = Number(searchParams.get('employeeId'));
        const preferred =
          (persona.role === 'employee' ? persona.employeeId : undefined) ??
          (Number.isInteger(paramEmpId) &&
          scopedEmps.some((e) => e.id === paramEmpId)
            ? paramEmpId
            : undefined) ??
          scopedEmps[0]?.id ??
          0;
        setSelectedEmployeeId(preferred);
      } catch (error) {
        if (active) {
          setErrorMsg(
            error instanceof ApiError
              ? error.message
              : 'Erro ao carregar simulador de carreira.',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadBase();
    return () => {
      active = false;
    };
  }, [persona.role, persona.employeeId, persona.managerName, searchParams]);

  const loadOptions = useCallback(async (empId: number) => {
    if (!empId) {
      setOptions([]);
      setSelectedTargetId(null);
      setSimulationData(null);
      return;
    }
    setSimLoading(true);
    setErrorMsg(null);
    try {
      const targetOptions = await v3Client.listCareerTargetOptions(empId);
      setOptions(targetOptions);
      const firstNonSame =
        targetOptions.find((o) => o.moveType === 'vertical') ??
        targetOptions.find((o) => o.moveType !== 'same_role') ??
        targetOptions[0];
      setSelectedTargetId(firstNonSame ? firstNonSame.positionId : null);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar cargos-alvo.',
      );
    } finally {
      setSimLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOptions(selectedEmployeeId);
  }, [selectedEmployeeId, loadOptions]);

  useEffect(() => {
    let active = true;
    async function runSimulation() {
      if (!selectedEmployeeId || !selectedTargetId) {
        setSimulationData(null);
        return;
      }
      setSimLoading(true);
      try {
        const result = await v3Client.simulateCareerPath(
          selectedEmployeeId,
          selectedTargetId,
          genCycleId || undefined,
        );
        if (active) setSimulationData(result);
      } catch (error) {
        if (active) {
          setErrorMsg(
            error instanceof ApiError
              ? error.message
              : 'Erro ao simular aderência ao cargo.',
          );
        }
      } finally {
        if (active) setSimLoading(false);
      }
    }
    void runSimulation();
    return () => {
      active = false;
    };
  }, [selectedEmployeeId, selectedTargetId, genCycleId]);

  function openGenerateModal() {
    if (!simulationData) return;
    const sim = simulationData.simulation;
    setGenTitle(`Plano de Carreira: ${sim.targetPositionName}`);
    setGenCareerGoal(
      sim.currentPositionName
        ? `Evoluir de ${sim.currentPositionName} para ${sim.targetPositionName} (aderência inicial de ${sim.readinessPercent}%).`
        : `Preparação para assumir ${sim.targetPositionName} (aderência inicial de ${sim.readinessPercent}%).`,
    );
    setGenMaxObjectives(Math.min(3, Math.max(1, sim.gapCount || 3)));
    setGenBudgetFriendlyOnly(false);
    setGenerateModalOpen(true);
  }

  async function handleGeneratePdi(e: FormEvent) {
    e.preventDefault();
    if (!selectedEmployeeId || !selectedTargetId || !genCycleId) return;
    setGenerating(true);
    setErrorMsg(null);
    try {
      const createdPdi = await v3Client.generatePdiFromCareerPath(
        selectedEmployeeId,
        {
          targetPositionId: selectedTargetId,
          cycleId: genCycleId,
          title: genTitle.trim() || undefined,
          careerGoal: genCareerGoal.trim() || undefined,
          maxObjectives: genMaxObjectives,
          includeBudgetFriendlyOnly: genBudgetFriendlyOnly,
          actorName: persona.actorName,
          actorRole: persona.role,
        },
      );
      setGenerateModalOpen(false);
      navigate(`/pdis/${createdPdi.id}`);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao gerar rascunho de PDI.',
      );
    } finally {
      setGenerating(false);
    }
  }

  const filteredOptions = options.filter((opt) => {
    if (moveFilter === 'vertical') return opt.moveType === 'vertical';
    if (moveFilter === 'lateral') {
      return opt.moveType === 'lateral' || opt.moveType === 'cross_department';
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Simulador de Carreira & Mobilidade Interna
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Simule aderência a cargos futuros (trilha vertical ou movimentação entre áreas) e gere um rascunho de PDI 70-20-10 automaticamente.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedEmployeeId}
            disabled={persona.role === 'employee'}
            onChange={(e) => setSelectedEmployeeId(Number(e.target.value))}
            aria-label="Selecionar colaborador"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
          >
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} ({emp.department})
              </option>
            ))}
          </select>

          <select
            value={moveFilter}
            onChange={(e) =>
              setMoveFilter(e.target.value as 'all' | 'vertical' | 'lateral')
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="all">Todas as movimentações</option>
            <option value="vertical">Progressão na trilha</option>
            <option value="lateral">Lateral / Outras áreas</option>
          </select>
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Lista de cargos-alvo */}
          <div className="space-y-3 lg:col-span-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                Cargos-Alvo ({filteredOptions.length})
              </h2>
            </div>

            {filteredOptions.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">
                Nenhum cargo disponível para esse filtro.
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredOptions.map((opt) => {
                  const isSelected = opt.positionId === selectedTargetId;
                  return (
                    <button
                      key={opt.positionId}
                      type="button"
                      onClick={() => setSelectedTargetId(opt.positionId)}
                      className={`w-full rounded-2xl border p-4 text-left transition ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-200'
                          : 'border-slate-200 bg-white hover:border-indigo-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${MOVE_BADGE_STYLE[opt.moveType]}`}
                            >
                              {CAREER_MOVE_TYPE_LABELS[opt.moveType]}
                            </span>
                            {opt.isCritical ? (
                              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                                Cargo crítico
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-2 text-sm font-bold text-slate-900">
                            {opt.positionName}
                          </p>
                          <p className="text-xs text-slate-500">
                            {opt.department}
                            {opt.trackName ? ` · ${opt.trackName}` : ''}
                          </p>
                        </div>
                        <span className="text-base font-bold text-indigo-700">
                          {opt.readinessPercent}%
                        </span>
                      </div>

                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-indigo-600"
                          style={{ width: `${opt.readinessPercent}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        {opt.gapCount === 0
                          ? 'Todas as competências atendidas'
                          : `${opt.gapCount} lacuna(s) de ${opt.competencyCount} competências`}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Detalhe da simulação */}
          <div className="space-y-6 lg:col-span-8">
            {simLoading || !simulationData ? (
              <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
            ) : (
              <>
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Compass className="h-5 w-5 text-indigo-600" />
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${MOVE_BADGE_STYLE[simulationData.simulation.moveType]}`}
                        >
                          {CAREER_MOVE_TYPE_LABELS[simulationData.simulation.moveType]}
                        </span>
                        {simulationData.simulation.targetIsCritical ? (
                          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
                            Posição Crítica de Sucessão
                          </span>
                        ) : null}
                      </div>
                      <h2 className="mt-2 text-xl font-bold text-slate-900">
                        {simulationData.simulation.currentPositionName ?? 'Cargo atual não vinculado'} →{' '}
                        {simulationData.simulation.targetPositionName}
                      </h2>
                      <p className="mt-1 text-xs text-slate-500">
                        Colaborador(a):{' '}
                        <Link
                          to={`/colaboradores/${simulationData.simulation.employeeId}`}
                          className="font-semibold text-indigo-600 hover:underline"
                        >
                          {simulationData.simulation.employeeName}
                        </Link>{' '}
                        · Departamento alvo: {simulationData.simulation.targetDepartment}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={openGenerateModal}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
                    >
                      <Sparkles className="h-4 w-4" />
                      <span>Gerar Rascunho de PDI 70-20-10</span>
                    </button>
                  </div>

                  <div className="mt-5 grid gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-indigo-50 p-3.5">
                      <p className="text-xs font-medium text-indigo-700">Aderência</p>
                      <p className="mt-1 text-2xl font-bold text-indigo-900">
                        {simulationData.simulation.readinessPercent}%
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-50 p-3.5">
                      <p className="text-xs font-medium text-emerald-700">Atendidas</p>
                      <p className="mt-1 text-2xl font-bold text-emerald-900">
                        {simulationData.simulation.metCount}
                      </p>
                    </div>
                    <div className="rounded-xl bg-amber-50 p-3.5">
                      <p className="text-xs font-medium text-amber-800">Lacunas</p>
                      <p className="mt-1 text-2xl font-bold text-amber-900">
                        {simulationData.simulation.gapCount}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-100 p-3.5">
                      <p className="text-xs font-medium text-slate-600">
                        Saldo Orçamento Área
                      </p>
                      <p className="mt-1 text-lg font-bold text-slate-900">
                        {simulationData.hasBudgetConfigured &&
                        simulationData.remainingDepartmentBudget !== null
                          ? formatCurrencyBr(simulationData.remainingDepartmentBudget)
                          : 'Não definido'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Tabela comparativa de competências */}
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                  <div className="mb-4 flex items-center gap-2">
                    <Target className="h-5 w-5 text-indigo-600" />
                    <h3 className="text-base font-semibold text-slate-900">
                      Comparativo de Competências (Avaliação 180° × Cargo-Alvo)
                    </h3>
                  </div>

                  {simulationData.simulation.items.length === 0 ? (
                    <p className="text-sm text-slate-500">
                      Este cargo-alvo ainda não possui competências vinculadas na matriz.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                            <th className="pb-2.5 pr-4">Competência</th>
                            <th className="pb-2.5 pr-4">Meta Alvo</th>
                            <th className="pb-2.5 pr-4">Nível Efetivo 180°</th>
                            <th className="pb-2.5 pr-4">Lacuna</th>
                            <th className="pb-2.5 text-right">Aderência</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {simulationData.simulation.items.map((item) => (
                            <tr key={item.competencyId}>
                              <td className="py-3 pr-4">
                                <p className="font-semibold text-slate-900">
                                  {item.competencyName}
                                </p>
                                <div className="mt-1">
                                  <CategoryBadge category={item.category} />
                                </div>
                              </td>
                              <td className="py-3 pr-4 text-xs font-semibold text-slate-700">
                                {PROFICIENCY_LEVEL_LABELS[item.targetExpectedLevel]}
                              </td>
                              <td className="py-3 pr-4 text-xs text-slate-600">
                                {item.effectiveLevel !== null ? (
                                  <span>
                                    {PROFICIENCY_LEVEL_LABELS[item.effectiveLevel]}{' '}
                                    <span className="text-[11px] text-slate-400">
                                      (Auto: {item.selfLevel ?? '—'} · Gestor:{' '}
                                      {item.managerLevel ?? '—'})
                                    </span>
                                  </span>
                                ) : (
                                  <span className="text-slate-400">Não avaliado</span>
                                )}
                              </td>
                              <td className="py-3 pr-4">
                                {item.meetsTarget ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Atende
                                  </span>
                                ) : (
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                      item.gap >= 2
                                        ? 'bg-rose-100 text-rose-800'
                                        : 'bg-amber-100 text-amber-800'
                                    }`}
                                  >
                                    Gap -{item.gap}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 text-right font-semibold text-slate-800">
                                {item.adherencePercent}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Recomendações 70-20-10 */}
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                  <div className="mb-4 flex items-center gap-2">
                    <TrendingUp className="h-5 w-5 text-indigo-600" />
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">
                        Recomendações 70-20-10 para Fechar Lacunas
                      </h3>
                      <p className="text-xs text-slate-500">
                        Sugestões automáticas cruzando playbooks práticos, mentores disponíveis e cursos compatíveis com o orçamento.
                      </p>
                    </div>
                  </div>

                  {simulationData.recommendations.length === 0 ? (
                    <p className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">
                      Nenhuma lacuna aberta para este cargo-alvo! Você já pode gerar um PDI focado em consolidação ou assumir novos desafios.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {simulationData.recommendations.map((rec) => (
                        <div
                          key={rec.competencyId}
                          className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                            <span className="font-bold text-slate-900">
                              {rec.competencyName}
                            </span>
                            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                              Meta {rec.expectedLevel}/5 · Atual{' '}
                              {rec.effectiveLevel ?? 0}/5 (Gap -{rec.gap})
                            </span>
                          </div>

                          <div className="mt-3 grid gap-3 md:grid-cols-3">
                            {/* 70% */}
                            <div className="rounded-xl border border-slate-200 bg-white p-3">
                              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-indigo-700">
                                <Briefcase className="h-3.5 w-3.5" />
                                70% Prática
                              </p>
                              <ul className="mt-2 space-y-2 text-xs text-slate-700">
                                {rec.practice70.slice(0, 2).map((act, idx) => (
                                  <li key={idx}>
                                    <p className="font-semibold text-slate-900">
                                      {act.title}
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                      {act.sourceName}
                                    </p>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            {/* 20% */}
                            <div className="rounded-xl border border-slate-200 bg-white p-3">
                              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-teal-700">
                                <Handshake className="h-3.5 w-3.5" />
                                20% Mentores
                              </p>
                              {rec.mentors20.length === 0 ? (
                                <p className="mt-2 text-xs text-slate-500">
                                  Nenhum mentor interno específico encontrado; sugerir trocas com pares/gestor.
                                </p>
                              ) : (
                                <ul className="mt-2 space-y-2 text-xs text-slate-700">
                                  {rec.mentors20.slice(0, 2).map((mentor) => (
                                    <li key={mentor.employeeId}>
                                      <p className="font-semibold text-slate-900">
                                        {mentor.name}
                                      </p>
                                      <p className="text-[11px] text-slate-500">
                                        {mentor.matchReason}
                                      </p>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>

                            {/* 10% */}
                            <div className="rounded-xl border border-slate-200 bg-white p-3">
                              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-700">
                                <BookOpen className="h-3.5 w-3.5" />
                                10% Cursos
                              </p>
                              {rec.trainings10.length === 0 ? (
                                <p className="mt-2 text-xs text-slate-500">
                                  Sem curso específico no catálogo; usar estudo dirigido.
                                </p>
                              ) : (
                                <ul className="mt-2 space-y-2 text-xs text-slate-700">
                                  {rec.trainings10.slice(0, 2).map((tr) => (
                                    <li key={tr.trainingId}>
                                      <p className="font-semibold text-slate-900">
                                        {tr.title}
                                      </p>
                                      <p className="text-[11px] text-slate-500">
                                        {tr.cost === 0
                                          ? 'Gratuito'
                                          : formatCurrencyBr(tr.cost)}{' '}
                                        · {tr.fitsBudget ? 'No orçamento' : 'Acima do saldo'}
                                      </p>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <Modal
        open={generateModalOpen}
        onClose={() => setGenerateModalOpen(false)}
        title="Gerar Rascunho de PDI 70-20-10"
        subtitle="O plano será criado em rascunho com objetivos e ações recomendadas para revisão antes do envio."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleGeneratePdi} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Ciclo de Desenvolvimento *
            </label>
            <select
              value={genCycleId}
              onChange={(e) => setGenCycleId(Number(e.target.value))}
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
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Título do PDI *
            </label>
            <input
              type="text"
              required
              minLength={3}
              value={genTitle}
              onChange={(e) => setGenTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Objetivo de Carreira *
            </label>
            <textarea
              rows={2}
              required
              minLength={5}
              value={genCareerGoal}
              onChange={(e) => setGenCareerGoal(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Máximo de Objetivos
              </label>
              <select
                value={genMaxObjectives}
                onChange={(e) => setGenMaxObjectives(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    Até {n} objetivo(s)
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 pt-6 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={genBudgetFriendlyOnly}
                onChange={(e) => setGenBudgetFriendlyOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              <span>Selecionar apenas cursos dentro do orçamento</span>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setGenerateModalOpen(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <ArrowUpRight className="h-4 w-4" />
              <span>{generating ? 'Gerando...' : 'Criar Rascunho e Abrir PDI'}</span>
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

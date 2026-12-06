import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Clock,
  MessageSquare,
  TrendingUp,
} from 'lucide-react';
import type { Cycle, DashboardData } from '../../shared/types.js';
import { ApiError, apiClient, formatDateBr } from '../api/client.js';
import {
  ActionStatusDonut,
  DepartmentProgressChart,
  Model702010Chart,
} from '../components/Charts.js';
import { Model702010Badge, PdiStatusBadge } from '../components/StatusBadge.js';
import { usePersona } from '../context/PersonaContext.js';

export function DashboardPage() {
  const { persona } = usePersona();
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState<number | undefined>(
    undefined,
  );
  const [selectedDepartment, setSelectedDepartment] = useState<string>('');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [cyclesResp, dashboardResp] = await Promise.all([
        apiClient.listCycles(),
        apiClient.getDashboard({
          cycleId: selectedCycleId,
          department: selectedDepartment || undefined,
          employeeId: persona.role === 'employee' ? persona.employeeId : undefined,
          managerName: persona.role === 'manager' ? persona.managerName : undefined,
        }),
      ]);
      setCycles(cyclesResp);
      setData(dashboardResp);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Não foi possível carregar os indicadores do dashboard.',
      );
    } finally {
      setLoading(false);
    }
  }, [selectedCycleId, selectedDepartment, persona.role, persona.employeeId, persona.managerName]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Dashboard de Desenvolvimento
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Visão executiva dos PDIs, equilíbrio 70-20-10 e ações que precisam de atenção.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedCycleId ?? ''}
            onChange={(e) =>
              setSelectedCycleId(e.target.value ? Number(e.target.value) : undefined)
            }
            aria-label="Filtrar por ciclo"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">Todos os ciclos</option>
            {cycles.map((cycle) => (
              <option key={cycle.id} value={cycle.id}>
                {cycle.name}
              </option>
            ))}
          </select>

          <select
            value={selectedDepartment}
            onChange={(e) => setSelectedDepartment(e.target.value)}
            aria-label="Filtrar por departamento"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">Todos os departamentos</option>
            {(data?.availableDepartments ?? []).map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <Link
            to="/pdis"
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
          >
            <span>Gerenciar PDIs</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {loading && !data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : data ? (
        <>
          {/* KPIs */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">PDIs na Carteira</p>
                <span className="rounded-xl bg-indigo-50 p-2 text-indigo-600">
                  <ClipboardList className="h-5 w-5" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {data.kpis.totalPdis}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {data.kpis.activePdis} em andamento · {data.kpis.activeEmployees}{' '}
                colaboradores ativos
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">Progresso Médio</p>
                <span className="rounded-xl bg-emerald-50 p-2 text-emerald-600">
                  <TrendingUp className="h-5 w-5" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {data.kpis.averageProgress}%
              </p>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all"
                  style={{ width: `${data.kpis.averageProgress}%` }}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">Ações Concluídas</p>
                <span className="rounded-xl bg-teal-50 p-2 text-teal-600">
                  <CheckCircle2 className="h-5 w-5" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {data.kpis.completedActions}{' '}
                <span className="text-base font-normal text-slate-400">
                  / {data.kpis.totalActions}
                </span>
              </p>
              <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                <MessageSquare className="h-3.5 w-3.5" />
                {data.kpis.checkinsLast30Days} check-in(s) nos últimos 30 dias
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">Alertas de Atenção</p>
                <span
                  className={`rounded-xl p-2 ${
                    data.kpis.overdueActions + data.kpis.blockedActions > 0
                      ? 'bg-rose-50 text-rose-600'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  <AlertTriangle className="h-5 w-5" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-bold text-slate-900">
                {data.kpis.overdueActions + data.kpis.blockedActions}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {data.kpis.overdueActions} atrasada(s) · {data.kpis.blockedActions}{' '}
                bloqueada(s) · {data.kpis.dueSoonActions} vencendo em 14d
              </p>
            </div>
          </div>

          {/* Gráficos */}
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900">
                Equilíbrio Modelo 70-20-10
              </h2>
              <p className="mb-4 mt-0.5 text-xs text-slate-500">
                Comparativo entre a distribuição real das ações e a referência 70/20/10.
              </p>
              <Model702010Chart breakdown={data.model702010} />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900">
                Status das Ações
              </h2>
              <p className="mb-4 mt-0.5 text-xs text-slate-500">
                Distribuição das ações cadastradas nos PDIs filtrados.
              </p>
              <ActionStatusDonut distribution={data.actionStatusDistribution} />
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-base font-semibold text-slate-900">
                Progresso por Departamento
              </h2>
              <p className="mb-4 mt-0.5 text-xs text-slate-500">
                Evolução média dos PDIs agrupados por área.
              </p>
              <DepartmentProgressChart departments={data.departmentProgress} />
            </div>
          </div>

          {/* Alertas e Tabela de Evolução */}
          <div className="grid gap-6 xl:grid-cols-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs xl:col-span-2">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Alertas de Prazo e Bloqueios
                  </h2>
                  <p className="text-xs text-slate-500">
                    Ações atrasadas, bloqueadas ou com vencimento nos próximos 14 dias.
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                  {data.alerts.length}
                </span>
              </div>

              {data.alerts.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center text-sm text-emerald-800">
                  Nenhuma ação atrasada, bloqueada ou vencendo em breve.
                </div>
              ) : (
                <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
                  {data.alerts.map((alert) => {
                    const badgeConfig =
                      alert.alertType === 'overdue'
                        ? {
                            label: `Atrasada há ${Math.abs(alert.daysOffset)}d`,
                            cls: 'bg-rose-100 text-rose-800 border-rose-200',
                          }
                        : alert.alertType === 'blocked'
                          ? {
                              label: 'Bloqueada',
                              cls: 'bg-rose-100 text-rose-800 border-rose-200',
                            }
                          : {
                              label:
                                alert.daysOffset === 0
                                  ? 'Vence hoje'
                                  : `Vence em ${alert.daysOffset}d`,
                              cls: 'bg-amber-100 text-amber-800 border-amber-200',
                            };

                    return (
                      <Link
                        key={alert.actionId}
                        to={`/pdis/${alert.pdiId}`}
                        className="block rounded-xl border border-slate-200 p-3.5 transition hover:border-indigo-300 hover:bg-indigo-50/30"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold text-slate-900">
                            {alert.actionTitle}
                          </p>
                          <span
                            className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeConfig.cls}`}
                          >
                            {badgeConfig.label}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          {alert.employeeName} · {alert.department}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <Model702010Badge model={alert.model702010} />
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            Prazo: {formatDateBr(alert.dueDate)} ({alert.progress}%)
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs xl:col-span-3">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Evolução por Colaborador
                  </h2>
                  <p className="text-xs text-slate-500">
                    Clique em um colaborador para abrir o PDI completo e registrar check-ins.
                  </p>
                </div>
              </div>

              {data.employeeProgress.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  Nenhum PDI encontrado para os filtros selecionados.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <th className="pb-3 pr-4">Colaborador / PDI</th>
                        <th className="pb-3 pr-4">Status</th>
                        <th className="pb-3 pr-4">Ações</th>
                        <th className="pb-3 pr-4">Progresso</th>
                        <th className="pb-3">Último Check-in</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.employeeProgress.map((item) => (
                        <tr key={item.pdiId} className="hover:bg-slate-50/80">
                          <td className="py-3 pr-4">
                            <Link
                              to={`/pdis/${item.pdiId}`}
                              className="font-semibold text-slate-900 hover:text-indigo-600"
                            >
                              {item.employeeName}
                            </Link>
                            <p className="text-xs text-slate-500">
                              {item.pdiTitle} · {item.department}
                            </p>
                          </td>
                          <td className="py-3 pr-4">
                            <PdiStatusBadge status={item.status} />
                          </td>
                          <td className="py-3 pr-4 text-xs text-slate-600">
                            <span>
                              {item.completedActions}/{item.totalActions}
                            </span>
                            {item.overdueActions > 0 ? (
                              <span className="ml-2 rounded bg-rose-50 px-1.5 py-0.5 font-medium text-rose-700">
                                {item.overdueActions} atraso(s)
                              </span>
                            ) : null}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-2">
                              <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                                <div
                                  className="h-full rounded-full bg-indigo-600"
                                  style={{ width: `${item.progress}%` }}
                                />
                              </div>
                              <span className="text-xs font-semibold text-slate-700">
                                {item.progress}%
                              </span>
                            </div>
                          </td>
                          <td className="py-3 text-xs text-slate-500">
                            {formatDateBr(item.lastCheckinDate)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

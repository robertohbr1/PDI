import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Download,
  ExternalLink,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  PDI_PLAN_TYPE_LABELS,
  PDI_STATUS_LABELS,
  type Cycle,
  type Employee,
  type PdiPlanType,
  type PdiStatus,
  type PdiSummary,
} from '../../shared/types.js';
import { ApiError, apiClient, formatDateBr } from '../api/client.js';
import { PdiFormModal } from '../components/PdiFormModal.js';
import { PdiStatusBadge } from '../components/StatusBadge.js';
import { usePersona } from '../context/PersonaContext.js';

export function PdisPage() {
  const navigate = useNavigate();
  const { persona } = usePersona();
  const [pdis, setPdis] = useState<PdiSummary[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [cycles, setCycles] = useState<Cycle[]>([]);

  const [search, setSearch] = useState('');
  const [cycleId, setCycleId] = useState<number | undefined>(undefined);
  const [department, setDepartment] = useState('');
  const [status, setStatus] = useState<PdiStatus | ''>('');
  const [planType, setPlanType] = useState<PdiPlanType | ''>('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const loadMeta = useCallback(async () => {
    const [empList, cycleList] = await Promise.all([
      apiClient.listEmployees(),
      apiClient.listCycles(),
    ]);
    setEmployees(empList);
    setCycles(cycleList);
  }, []);

  const loadPdis = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await apiClient.listPdis({
        search: search || undefined,
        cycleId,
        department: department || undefined,
        status: status || undefined,
        planType: planType || undefined,
        excludePip: persona.role === 'employee',
        overdueOnly,
        employeeId: persona.role === 'employee' ? persona.employeeId : undefined,
        managerName: persona.role === 'manager' ? persona.managerName : undefined,
      });
      setPdis(list);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar a lista de PDIs.',
      );
    } finally {
      setLoading(false);
    }
  }, [search, cycleId, department, status, planType, overdueOnly, persona.role, persona.employeeId, persona.managerName]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    void loadPdis();
  }, [loadPdis]);

  const departments = useMemo(() => {
    return Array.from(new Set(employees.map((e) => e.department))).sort();
  }, [employees]);

  const csvUrl = apiClient.getPortfolioCsvUrl({
    search: search || undefined,
    cycleId,
    department: department || undefined,
    status: status || undefined,
    overdueOnly,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Planos de Desenvolvimento Individual
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Cadastre, filtre e acompanhe os objetivos, ações 70-20-10 e check-ins de cada colaborador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <a
            href={csvUrl}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            <span>Exportar CSV</span>
          </a>

          <Link
            to="/pdis/novo-wizard"
            className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            <Sparkles className="h-4 w-4" />
            <span>Wizard: Criar meu PDI</span>
          </Link>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            <span>Novo PDI</span>
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por colaborador, cargo ou título do PDI..."
              className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <select
            value={cycleId ?? ''}
            onChange={(e) =>
              setCycleId(e.target.value ? Number(e.target.value) : undefined)
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">Todos os ciclos</option>
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">Todos os departamentos</option>
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as PdiStatus | '')}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">Todos os status</option>
            {(Object.keys(PDI_STATUS_LABELS) as PdiStatus[]).map((key) => (
              <option key={key} value={key}>
                {PDI_STATUS_LABELS[key]}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={planType}
              onChange={(e) => setPlanType(e.target.value as PdiPlanType | '')}
              aria-label="Filtrar por modalidade do plano"
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Todas as modalidades</option>
              {(Object.keys(PDI_PLAN_TYPE_LABELS) as PdiPlanType[])
                .filter((pt) => pt !== 'pip' || persona.role !== 'employee')
                .map((pt) => (
                  <option key={pt} value={pt}>
                    {PDI_PLAN_TYPE_LABELS[pt]}
                  </option>
                ))}
            </select>

            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={overdueOnly}
                onChange={(e) => setOverdueOnly(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>Somente PDIs com ações atrasadas ou bloqueadas</span>
            </label>
          </div>

          <span className="text-xs font-medium text-slate-500">
            {pdis.length} {pdis.length === 1 ? 'PDI encontrado' : 'PDIs encontrados'}
          </span>
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white"
            />
          ))}
        </div>
      ) : pdis.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-base font-semibold text-slate-800">
            Nenhum PDI encontrado com os filtros atuais.
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Ajuste os filtros acima ou cadastre um novo plano de desenvolvimento.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {pdis.map((pdi) => (
            <div
              key={pdi.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-xs font-medium text-indigo-600">
                        {pdi.cycleName}
                      </p>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          pdi.planType === 'pip'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {PDI_PLAN_TYPE_LABELS[pdi.planType]}
                      </span>
                    </div>
                    <Link
                      to={`/pdis/${pdi.id}`}
                      className="mt-0.5 block text-lg font-bold text-slate-900 hover:text-indigo-600"
                    >
                      {pdi.title}
                    </Link>
                  </div>
                  <PdiStatusBadge status={pdi.status} />
                </div>

                <p className="mt-1 text-sm font-medium text-slate-700">
                  {pdi.employeeName}{' '}
                  <span className="font-normal text-slate-500">
                    · {pdi.employeeRole} ({pdi.department})
                  </span>
                </p>

                <p className="mt-2 line-clamp-2 text-xs text-slate-600">
                  {pdi.careerGoal}
                </p>

                <div className="mt-4">
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600">
                      Progresso ({pdi.completedActions}/{pdi.totalActions} ações)
                    </span>
                    <span className="font-bold text-slate-900">{pdi.progress}%</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-600 transition-all"
                      style={{ width: `${pdi.progress}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700">
                    70%: {pdi.model702010.experience70.percent}%
                  </span>
                  <span className="rounded-md bg-teal-50 px-2 py-0.5 font-medium text-teal-700">
                    20%: {pdi.model702010.social20.percent}%
                  </span>
                  <span className="rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
                    10%: {pdi.model702010.formal10.percent}%
                  </span>
                  {pdi.overdueActions > 0 || pdi.blockedActions > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 font-semibold text-rose-700">
                      <AlertCircle className="h-3.5 w-3.5" />
                      {pdi.overdueActions} atraso(s)
                      {pdi.blockedActions > 0
                        ? ` · ${pdi.blockedActions} bloq.`
                        : ''}
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-slate-400">
                    Check-in: {formatDateBr(pdi.lastCheckinDate)}
                  </span>
                  <Link
                    to={`/pdis/${pdi.id}`}
                    className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:text-indigo-800"
                  >
                    <span>Abrir</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen ? (
        <PdiFormModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          onSaved={(created) => {
            navigate(`/pdis/${created.id}`);
          }}
          employees={employees}
          cycles={cycles}
        />
      ) : null}
    </div>
  );
}

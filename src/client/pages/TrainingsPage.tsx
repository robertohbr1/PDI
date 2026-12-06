import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { BookOpen, DollarSign, Edit3, ExternalLink, Plus, Trash2 } from 'lucide-react';
import type { Competency } from '../../shared/catalogTypes.js';
import {
  TRAINING_MODALITY_LABELS,
  TRAINING_ORIGIN_LABELS,
  type DepartmentBudgetSummary,
  type Training,
  type TrainingModality,
  type TrainingOrigin,
} from '../../shared/learningTypes.js';
import type { Cycle } from '../../shared/types.js';
import { ApiError, apiClient } from '../api/client.js';
import { formatCurrencyBr, v2Client } from '../api/v2Client.js';
import { Modal } from '../components/Modal.js';
import { TrainingGovernanceSection } from '../components/TrainingGovernanceSection.js';
import { usePersona } from '../context/PersonaContext.js';

type Tab = 'catalog' | 'budgets' | 'requests' | 'kirkpatrick';

export function TrainingsPage() {
  const { persona } = usePersona();
  const [tab, setTab] = useState<Tab>('catalog');
  const [trainings, setTrainings] = useState<Training[]>([]);
  const [competencies, setCompetencies] = useState<Competency[]>([]);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState<number | undefined>(
    undefined,
  );
  const [budgets, setBudgets] = useState<DepartmentBudgetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Modal treinamento (criação e edição)
  const [trainingModal, setTrainingModal] = useState(false);
  const [editingTraining, setEditingTraining] = useState<Training | null>(null);
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [modality, setModality] = useState<TrainingModality>('online');
  const [origin, setOrigin] = useState<TrainingOrigin>('internal');
  const [workloadHours, setWorkloadHours] = useState(8);
  const [cost, setCost] = useState(0);
  const [url, setUrl] = useState('');
  const [competencyId, setCompetencyId] = useState<number | null>(null);
  const [description, setDescription] = useState('');
  const [active, setActive] = useState(true);

  // Modal orçamento (criação e edição)
  const [budgetModal, setBudgetModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    department: string;
    cycleId: number;
    amount: number;
  }>({ open: false, mode: 'create', department: '', cycleId: 0, amount: 0 });

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [trList, compList, cycleList, budgetList] = await Promise.all([
        v2Client.listTrainings(false),
        v2Client.listCompetencies(),
        apiClient.listCycles(),
        v2Client.listBudgets(selectedCycleId),
      ]);
      setTrainings(trList);
      setCompetencies(compList);
      setCycles(cycleList);
      setBudgets(budgetList);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar treinamentos e orçamento.',
      );
    } finally {
      setLoading(false);
    }
  }, [selectedCycleId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  function openCreateTraining() {
    setEditingTraining(null);
    setTitle('');
    setProvider('');
    setModality('online');
    setOrigin('internal');
    setWorkloadHours(8);
    setCost(0);
    setUrl('');
    setCompetencyId(null);
    setDescription('');
    setActive(true);
    setTrainingModal(true);
  }

  function openEditTraining(training: Training) {
    setEditingTraining(training);
    setTitle(training.title);
    setProvider(training.provider);
    setModality(training.modality);
    setOrigin(training.origin);
    setWorkloadHours(training.workloadHours);
    setCost(training.cost);
    setUrl(training.url);
    setCompetencyId(training.competencyId);
    setDescription(training.description);
    setActive(training.active);
    setTrainingModal(true);
  }

  async function handleSaveTraining(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const payload = {
        title,
        provider,
        modality,
        origin,
        workloadHours,
        cost,
        url,
        competencyId,
        description,
        active,
      };
      if (editingTraining) {
        await v2Client.updateTraining(editingTraining.id, payload);
      } else {
        await v2Client.createTraining(payload);
      }
      setTrainingModal(false);
      setEditingTraining(null);
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao salvar treinamento.',
      );
    }
  }

  async function handleDeleteTraining(training: Training) {
    if (!window.confirm(`Excluir treinamento "${training.title}"?`)) return;
    setErrorMsg(null);
    try {
      await v2Client.deleteTraining(training.id);
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao excluir treinamento.',
      );
    }
  }

  function openCreateBudget() {
    const defaultCycle =
      selectedCycleId ??
      cycles.find((c) => c.status === 'active')?.id ??
      cycles[0]?.id ??
      0;
    setBudgetModal({
      open: true,
      mode: 'create',
      department: '',
      cycleId: defaultCycle,
      amount: 0,
    });
  }

  async function handleSaveBudget(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await v2Client.upsertBudget({
        department: budgetModal.department,
        cycleId: budgetModal.cycleId,
        amount: budgetModal.amount,
      });
      setBudgetModal({ open: false, mode: 'create', department: '', cycleId: 0, amount: 0 });
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao atualizar orçamento.',
      );
    }
  }

  async function handleDeleteBudget(b: DepartmentBudgetSummary) {
    if (
      !window.confirm(
        `Remover orçamento cadastrado de "${b.department}" para o ciclo "${b.cycleName}"?`,
      )
    ) {
      return;
    }
    setErrorMsg(null);
    try {
      await v2Client.deleteBudget(b.cycleId, b.department);
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao remover orçamento.',
      );
    }
  }

  const canManage = persona.role === 'hr' || persona.role === 'manager';
  const knownDepartments = Array.from(new Set(budgets.map((b) => b.department))).sort();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Treinamentos (10%) & Orçamento por Área
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Catálogo de cursos internos e externos vinculados às ações dos PDIs e acompanhamento de verba por centro de custo.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canManage && tab === 'catalog' ? (
            <button
              type="button"
              onClick={openCreateTraining}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              <span>Novo Treinamento</span>
            </button>
          ) : null}

          {persona.role === 'hr' && tab === 'budgets' ? (
            <button
              type="button"
              onClick={openCreateBudget}
              disabled={cycles.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              <span>Novo Orçamento</span>
            </button>
          ) : null}
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('catalog')}
            className={`border-b-2 px-4 py-2.5 text-sm font-semibold ${
              tab === 'catalog'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Catálogo de Treinamentos ({trainings.length})
          </button>
          {canManage ? (
            <button
              type="button"
              onClick={() => setTab('budgets')}
              className={`border-b-2 px-4 py-2.5 text-sm font-semibold ${
                tab === 'budgets'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Orçamento por Departamento
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setTab('requests')}
            className={`border-b-2 px-4 py-2.5 text-sm font-semibold ${
              tab === 'requests'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Solicitações & Alçadas
          </button>
          <button
            type="button"
            onClick={() => setTab('kirkpatrick')}
            className={`border-b-2 px-4 py-2.5 text-sm font-semibold ${
              tab === 'kirkpatrick'
                ? 'border-indigo-600 text-indigo-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            Eficácia (Kirkpatrick)
          </button>
        </div>

        {tab === 'budgets' ? (
          <select
            value={selectedCycleId ?? ''}
            onChange={(e) =>
              setSelectedCycleId(e.target.value ? Number(e.target.value) : undefined)
            }
            className="mb-2 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="">Ciclo ativo padrão</option>
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : tab === 'requests' ? (
        <TrainingGovernanceSection
          mode="requests"
          trainings={trainings}
          cycles={cycles}
        />
      ) : tab === 'kirkpatrick' ? (
        <TrainingGovernanceSection
          mode="kirkpatrick"
          trainings={trainings}
          cycles={cycles}
        />
      ) : tab === 'catalog' ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {trainings.map((t) => (
            <div
              key={t.id}
              className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs ${
                t.active ? 'border-slate-200' : 'border-slate-200 opacity-75'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        t.origin === 'internal'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {TRAINING_ORIGIN_LABELS[t.origin]}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                      {TRAINING_MODALITY_LABELS[t.modality]}
                    </span>
                    {!t.active ? (
                      <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        Inativo
                      </span>
                    ) : null}
                  </div>
                  {canManage ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title="Editar treinamento"
                        onClick={() => openEditTraining(t)}
                        className="rounded-lg p-1 text-slate-600 hover:bg-slate-100"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="Excluir treinamento"
                        onClick={() => void handleDeleteTraining(t)}
                        className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ) : null}
                </div>

                <h3 className="mt-2.5 flex items-start gap-2 text-base font-bold text-slate-900">
                  <BookOpen className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                  <span>{t.title}</span>
                </h3>
                <p className="mt-1 text-xs font-medium text-slate-500">
                  {t.provider} · {t.workloadHours}h
                  {t.competencyName ? ` · ${t.competencyName}` : ''}
                </p>
                {t.description ? (
                  <p className="mt-2 text-xs text-slate-600">{t.description}</p>
                ) : null}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                <span className="font-bold text-slate-900">
                  {t.cost === 0 ? 'Gratuito / Interno' : formatCurrencyBr(t.cost)}
                </span>
                <div className="flex items-center gap-3">
                  <span className="text-slate-500">{t.usageCount} ação(ões)</span>
                  {t.url ? (
                    <a
                      href={t.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-indigo-600 hover:underline"
                    >
                      <span>Link</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {budgets.map((b) => (
            <div
              key={`${b.department}-${b.cycleId}`}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-indigo-600">{b.cycleName}</p>
                  <h3 className="text-lg font-bold text-slate-900">{b.department}</h3>
                </div>
                {persona.role === 'hr' ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setBudgetModal({
                          open: true,
                          mode: 'edit',
                          department: b.department,
                          cycleId: b.cycleId,
                          amount: b.allocatedAmount,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <DollarSign className="h-3.5 w-3.5" />
                      <span>Ajustar Verba</span>
                    </button>
                    {b.hasBudgetRecord ? (
                      <button
                        type="button"
                        title="Remover orçamento do departamento"
                        onClick={() => void handleDeleteBudget(b)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-slate-500">Orçado</p>
                  <p className="mt-1 font-bold text-slate-900">
                    {formatCurrencyBr(b.allocatedAmount)}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 p-3">
                  <p className="text-amber-800">Comprometido + Realizado</p>
                  <p className="mt-1 font-bold text-amber-900">
                    {formatCurrencyBr(b.committedAmount + b.spentAmount)}
                  </p>
                </div>
                <div
                  className={`rounded-xl p-3 ${
                    b.remainingAmount < 0 ? 'bg-rose-50' : 'bg-emerald-50'
                  }`}
                >
                  <p className={b.remainingAmount < 0 ? 'text-rose-800' : 'text-emerald-800'}>
                    Saldo
                  </p>
                  <p
                    className={`mt-1 font-bold ${
                      b.remainingAmount < 0 ? 'text-rose-900' : 'text-emerald-900'
                    }`}
                  >
                    {formatCurrencyBr(b.remainingAmount)}
                  </p>
                </div>
              </div>

              <div className="mt-3">
                <div className="mb-1 flex justify-between text-xs text-slate-500">
                  <span>Utilização ({b.utilizationPercent}%)</span>
                  <span>Realizado: {formatCurrencyBr(b.spentAmount)}</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${
                      b.utilizationPercent > 100 ? 'bg-rose-500' : 'bg-indigo-600'
                    }`}
                    style={{ width: `${Math.min(100, b.utilizationPercent)}%` }}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Cadastro / Edição de Treinamento */}
      <Modal
        open={trainingModal}
        onClose={() => {
          setTrainingModal(false);
          setEditingTraining(null);
        }}
        title={editingTraining ? 'Editar Treinamento' : 'Cadastrar Treinamento'}
      >
        <form onSubmit={handleSaveTraining} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Título *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Provedor / Instituição *
              </label>
              <input
                type="text"
                required
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Origem
              </label>
              <select
                value={origin}
                onChange={(e) => setOrigin(e.target.value as TrainingOrigin)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="internal">Interno</option>
                <option value="external">Externo</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Modalidade
              </label>
              <select
                value={modality}
                onChange={(e) => setModality(e.target.value as TrainingModality)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="online">Online</option>
                <option value="in_person">Presencial</option>
                <option value="hybrid">Híbrido</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Carga (h)
              </label>
              <input
                type="number"
                min={0}
                value={workloadHours}
                onChange={(e) => setWorkloadHours(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Custo (R$)
              </label>
              <input
                type="number"
                min={0}
                step="50"
                value={cost}
                onChange={(e) => setCost(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Competência Relacionada
              </label>
              <select
                value={competencyId ?? ''}
                onChange={(e) =>
                  setCompetencyId(e.target.value ? Number(e.target.value) : null)
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Geral / Sem vínculo</option>
                {competencies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                URL do Curso (opcional)
              </label>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Ementa / Descrição
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
            />
            <span>Treinamento ativo no catálogo</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setTrainingModal(false);
                setEditingTraining(null);
              }}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              {editingTraining ? 'Salvar Alterações' : 'Cadastrar'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Incluir / Ajustar Orçamento */}
      <Modal
        open={budgetModal.open}
        onClose={() =>
          setBudgetModal({
            open: false,
            mode: 'create',
            department: '',
            cycleId: 0,
            amount: 0,
          })
        }
        title={
          budgetModal.mode === 'edit'
            ? `Orçamento — ${budgetModal.department}`
            : 'Novo Orçamento por Departamento'
        }
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveBudget} className="space-y-4">
          {budgetModal.mode === 'create' ? (
            <>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Departamento *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  list="budget-departments-list"
                  value={budgetModal.department}
                  onChange={(e) =>
                    setBudgetModal((prev) => ({
                      ...prev,
                      department: e.target.value,
                    }))
                  }
                  placeholder="Ex.: Engenharia, Produto..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <datalist id="budget-departments-list">
                  {knownDepartments.map((dept) => (
                    <option key={dept} value={dept} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Ciclo *
                </label>
                <select
                  value={budgetModal.cycleId}
                  onChange={(e) =>
                    setBudgetModal((prev) => ({
                      ...prev,
                      cycleId: Number(e.target.value),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {cycles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </>
          ) : null}

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Valor Orçado para o Ciclo (R$) *
            </label>
            <input
              type="number"
              min={0}
              step="100"
              required
              value={budgetModal.amount}
              onChange={(e) =>
                setBudgetModal((prev) => ({
                  ...prev,
                  amount: Number(e.target.value) || 0,
                }))
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() =>
                setBudgetModal({
                  open: false,
                  mode: 'create',
                  department: '',
                  cycleId: 0,
                  amount: 0,
                })
              }
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Salvar Verba
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  BarChart3,
  ClipboardList,
  Compass,
  MessageSquareHeart,
  Plus,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  PROFICIENCY_LEVEL_LABELS,
  type Competency,
  type EmployeeGapProfile,
  type PerformanceReview,
} from '../../shared/catalogTypes.js';
import {
  FEEDBACK_KIND_LABELS,
  type ContinuousFeedback,
} from '../../shared/feedbackTypes.js';
import type {
  EmployeeCompetencyEvolution,
  StrategicOkr,
} from '../../shared/growthTypes.js';
import type { Cycle, Employee, PdiSummary } from '../../shared/types.js';
import { ApiError, apiClient, formatDateBr } from '../api/client.js';
import { feedbackClient } from '../api/feedbackClient.js';
import { v2Client } from '../api/v2Client.js';
import { v4Client } from '../api/v4Client.js';
import { CompetencyHistorySection } from '../components/CompetencyHistorySection.js';
import { FeedbackFormModal } from '../components/FeedbackFormModal.js';
import { GeneratePdiFromFeedbackModal } from '../components/GeneratePdiFromFeedbackModal.js';
import { Modal } from '../components/Modal.js';
import { CategoryBadge, PdiStatusBadge } from '../components/StatusBadge.js';
import { usePersona } from '../context/PersonaContext.js';

export function EmployeeProfilePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { persona } = usePersona();
  const employeeId = Number(id);

  const [employee, setEmployee] = useState<Employee | null>(null);
  const [allEmployees, setAllEmployees] = useState<Employee[]>([]);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [okrs, setOkrs] = useState<StrategicOkr[]>([]);
  const [gapProfile, setGapProfile] = useState<EmployeeGapProfile | null>(null);
  const [allCompetencies, setAllCompetencies] = useState<Competency[]>([]);
  const [pdis, setPdis] = useState<PdiSummary[]>([]);
  const [reviews, setReviews] = useState<PerformanceReview[]>([]);
  const [feedbacks, setFeedbacks] = useState<ContinuousFeedback[]>([]);
  const [evolution, setEvolution] = useState<EmployeeCompetencyEvolution | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [fbModalOpen, setFbModalOpen] = useState(false);
  const [generatePdiOpen, setGeneratePdiOpen] = useState(false);

  const [addCompModal, setAddCompModal] = useState(false);
  const [selectedCompId, setSelectedCompId] = useState(0);
  const [selectedLevel, setSelectedLevel] = useState(3);
  const [assessMode, setAssessMode] = useState<'self' | 'manager'>('self');

  const loadData = useCallback(async () => {
    if (!Number.isInteger(employeeId) || employeeId <= 0) {
      setErrorMsg('Colaborador inválido.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const [
        allEmps,
        gaps,
        compList,
        empPdis,
        empReviews,
        empEvolution,
        empFeedbacks,
        cycleList,
        okrList,
      ] = await Promise.all([
        apiClient.listEmployees(),
        v2Client.getEmployeeGaps(employeeId),
        v2Client.listCompetencies(),
        apiClient.listPdis({
          employeeId,
          excludePip: persona.role === 'employee',
        }),
        v2Client.listPerformanceReviews({
          employeeId,
          releasedOnly: persona.role === 'employee',
        }),
        v4Client.getEmployeeCompetencyEvolution(employeeId),
        feedbackClient.listFeedbacks({
          employeeId,
          viewerRole: persona.role,
        }),
        apiClient.listCycles(),
        v4Client.listOkrs(),
      ]);
      setEmployee(allEmps.find((e) => e.id === employeeId) ?? null);
      setAllEmployees(allEmps);
      setCycles(cycleList);
      setOkrs(okrList);
      setGapProfile(gaps);
      setAllCompetencies(compList);
      setPdis(empPdis);
      setReviews(empReviews);
      setFeedbacks(empFeedbacks);
      setEvolution(empEvolution);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar perfil de desenvolvimento.',
      );
    } finally {
      setLoading(false);
    }
  }, [employeeId, persona.role]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleLevelChange(
    mode: 'self' | 'manager',
    competencyId: number,
    rawValue: string,
  ) {
    setErrorMsg(null);
    try {
      if (!rawValue) {
        const updated = await v2Client.clearAssessment(employeeId, competencyId, mode);
        setGapProfile(updated);
        return;
      }
      const level = Number(rawValue);
      const updated =
        mode === 'self'
          ? await v2Client.saveSelfAssessment(employeeId, { competencyId, level })
          : await v2Client.saveManagerAssessment(employeeId, { competencyId, level });
      setGapProfile(updated);
      void v4Client
        .getEmployeeCompetencyEvolution(employeeId)
        .then(setEvolution)
        .catch(() => {});
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao salvar nível de competência.',
      );
    }
  }

  async function handleClearRow(competencyId: number, competencyName: string) {
    if (!window.confirm(`Limpar avaliação da competência "${competencyName}"?`)) {
      return;
    }
    setErrorMsg(null);
    try {
      const scope =
        persona.role === 'employee'
          ? 'self'
          : persona.role === 'manager'
            ? 'manager'
            : 'all';
      const updated = await v2Client.clearAssessment(employeeId, competencyId, scope);
      setGapProfile(updated);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao limpar avaliação.',
      );
    }
  }

  if (loading && !gapProfile) {
    return <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />;
  }

  if (!employee || !gapProfile) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
        <p className="font-semibold">{errorMsg ?? 'Colaborador não encontrado.'}</p>
        <Link to="/colaboradores" className="mt-2 inline-block text-sm underline">
          Voltar para colaboradores
        </Link>
      </div>
    );
  }

  const canEditSelf = persona.role === 'employee' || persona.role === 'hr';
  const canEditManager = persona.role === 'manager' || persona.role === 'hr';

  const existingCompIds = new Set(gapProfile.items.map((item) => item.competencyId));
  const availableExtraCompetencies = allCompetencies.filter(
    (c) => !existingCompIds.has(c.id),
  );

  function openAddExtraModal() {
    setSelectedCompId(availableExtraCompetencies[0]?.id ?? 0);
    setSelectedLevel(3);
    setAssessMode(persona.role === 'manager' ? 'manager' : 'self');
    setAddCompModal(true);
  }

  async function handleAddExtraAssessment(e: FormEvent) {
    e.preventDefault();
    if (!selectedCompId) return;
    setErrorMsg(null);
    try {
      const updated =
        assessMode === 'self'
          ? await v2Client.saveSelfAssessment(employeeId, {
              competencyId: selectedCompId,
              level: selectedLevel,
            })
          : await v2Client.saveManagerAssessment(employeeId, {
              competencyId: selectedCompId,
              level: selectedLevel,
            });
      setGapProfile(updated);
      setAddCompModal(false);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao incluir avaliação.',
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={persona.role === 'employee' ? '/pdis' : '/colaboradores'}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar</span>
        </Link>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{employee.name}</h1>
            <p className="mt-1 text-sm text-slate-600">
              {employee.role} · {employee.department} · Gestor(a):{' '}
              {employee.managerName}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Matriz de cargo vinculada:{' '}
              <strong>{gapProfile.positionName ?? 'Não vinculada'}</strong> · Gap
              médio atual: <strong>{gapProfile.averageGap}</strong>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {employee.isMentor ? (
              <span className="rounded-xl border border-teal-200 bg-teal-50 px-3.5 py-2 text-xs font-semibold text-teal-800">
                Mentor(a) ativo(a): {employee.mentorExpertise || 'Geral'}
              </span>
            ) : null}
            <Link
              to={`/carreira?employeeId=${employee.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Compass className="h-4 w-4" />
              <span>Simular Próximo Passo</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Matriz de Competências */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Award className="h-5 w-5 text-indigo-600" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Matriz de Competências & Autoavaliação
              </h2>
              <p className="text-xs text-slate-500">
                Nível esperado pelo cargo × autoavaliação do colaborador × calibração do gestor (escala 1 a 5).
              </p>
            </div>
          </div>

          {(canEditSelf || canEditManager) && availableExtraCompetencies.length > 0 ? (
            <button
              type="button"
              onClick={openAddExtraModal}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Avaliar Competência</span>
            </button>
          ) : null}
        </div>

        {gapProfile.items.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            Vincule um cargo da matriz ao colaborador ou clique em "Avaliar Competência" para registrar avaliações.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="pb-3 pr-4">Competência</th>
                  <th className="pb-3 pr-4">Esperado</th>
                  <th className="pb-3 pr-4">Autoavaliação</th>
                  <th className="pb-3 pr-4">Calibração Gestor</th>
                  <th className="pb-3 pr-4">Lacuna (Gap)</th>
                  <th className="pb-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {gapProfile.items.map((item) => {
                  const hasAnyAssessment =
                    item.selfLevel !== null || item.managerLevel !== null;
                  const canClear =
                    hasAnyAssessment &&
                    (persona.role === 'hr' ||
                      (persona.role === 'manager' && item.managerLevel !== null) ||
                      (persona.role === 'employee' && item.selfLevel !== null));

                  return (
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
                        {item.expectedLevel
                          ? PROFICIENCY_LEVEL_LABELS[item.expectedLevel]
                          : 'Extra / Sem meta'}
                      </td>
                      <td className="py-3 pr-4">
                        <select
                          disabled={!canEditSelf}
                          value={item.selfLevel ?? ''}
                          onChange={(e) =>
                            void handleLevelChange('self', item.competencyId, e.target.value)
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                        >
                          <option value="">Não avaliado</option>
                          {[1, 2, 3, 4, 5].map((lvl) => (
                            <option key={lvl} value={lvl}>
                              {PROFICIENCY_LEVEL_LABELS[lvl]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 pr-4">
                        <select
                          disabled={!canEditManager}
                          value={item.managerLevel ?? ''}
                          onChange={(e) =>
                            void handleLevelChange(
                              'manager',
                              item.competencyId,
                              e.target.value,
                            )
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                        >
                          <option value="">Pendente gestor</option>
                          {[1, 2, 3, 4, 5].map((lvl) => (
                            <option key={lvl} value={lvl}>
                              {PROFICIENCY_LEVEL_LABELS[lvl]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 pr-4">
                        {item.gap === null ? (
                          <span className="text-xs text-slate-400">—</span>
                        ) : item.gap === 0 ? (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                            Atende (0)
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
                      <td className="py-3 text-right">
                        {canClear ? (
                          <button
                            type="button"
                            title="Limpar avaliação"
                            onClick={() =>
                              void handleClearRow(item.competencyId, item.competencyName)
                            }
                            className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CompetencyHistorySection evolution={evolution} />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* PDIs */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">
              PDIs do Colaborador ({pdis.length})
            </h2>
          </div>
          {pdis.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum PDI cadastrado.</p>
          ) : (
            <div className="space-y-3">
              {pdis.map((pdi) => (
                <Link
                  key={pdi.id}
                  to={`/pdis/${pdi.id}`}
                  className="block rounded-xl border border-slate-200 p-3.5 hover:border-indigo-300"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{pdi.title}</span>
                    <PdiStatusBadge status={pdi.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {pdi.cycleName} · Progresso: {pdi.progress}%
                  </p>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Histórico 9-Box */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-4 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Avaliações 9-Box ({reviews.length})
            </h2>
          </div>
          {reviews.length === 0 ? (
            <p className="text-sm text-slate-500">
              {persona.role === 'employee'
                ? 'Nenhuma avaliação 9-Box liberada pelo comitê para devolutiva neste momento.'
                : 'Nenhuma avaliação de desempenho registrada.'}
            </p>
          ) : (
            <div className="space-y-3">
              {reviews.map((rev) => (
                <div key={rev.id} className="rounded-xl border border-slate-200 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {rev.cycleName}
                    </span>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                      {rev.quadrant.label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    Desempenho: {rev.performance}/3 · Potencial: {rev.potential}/3 · Avaliador: {rev.reviewerName} ({formatDateBr(rev.updatedAt)})
                  </p>
                  {rev.notes ? (
                    <p className="mt-1.5 text-xs text-slate-700">{rev.notes}</p>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Feedbacks 180° & Origem de PDI */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquareHeart className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Feedbacks 180° & Origem de PDI ({feedbacks.length})
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setGeneratePdiOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>Gerar PDI dos Feedbacks</span>
            </button>
            <button
              type="button"
              onClick={() => setFbModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Registrar Feedback</span>
            </button>
          </div>
        </div>

        {feedbacks.length === 0 ? (
          <p className="text-sm text-slate-500">
            Nenhum feedback 180° registrado para este colaborador ainda.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {feedbacks.slice(0, 6).map((fb) => (
              <div
                key={fb.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-indigo-700">
                    {FEEDBACK_KIND_LABELS[fb.kind]}
                    {fb.competencyName ? ` · ${fb.competencyName}` : ''}
                  </span>
                  <span className="text-slate-400">
                    {formatDateBr(fb.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-slate-700">{fb.behavior}</p>
                {fb.feedforward ? (
                  <p className="mt-1 font-medium text-indigo-800">
                    Feedforward: {fb.feedforward}
                  </p>
                ) : null}
                {fb.linkedPdiIds.length > 0 ? (
                  <Link
                    to={`/pdis/${fb.linkedPdiIds[0]}`}
                    className="mt-1.5 inline-block font-semibold text-emerald-700 hover:underline"
                  >
                    Originou PDI #{fb.linkedPdiIds[0]}
                  </Link>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>

      <FeedbackFormModal
        open={fbModalOpen}
        onClose={() => setFbModalOpen(false)}
        employees={allEmployees}
        competencies={allCompetencies}
        cycles={cycles}
        defaultEmployeeId={employeeId}
        onSaved={loadData}
        onSavedAndGeneratePdi={async () => {
          await loadData();
          setGeneratePdiOpen(true);
        }}
      />

      <GeneratePdiFromFeedbackModal
        open={generatePdiOpen}
        onClose={() => setGeneratePdiOpen(false)}
        employees={allEmployees}
        cycles={cycles}
        okrs={okrs}
        feedbacks={feedbacks}
        initialEmployeeId={employeeId}
        onGenerated={(pdi) => navigate(`/pdis/${pdi.id}`)}
      />

      {/* Modal Avaliar Competência Extra */}
      <Modal
        open={addCompModal}
        onClose={() => setAddCompModal(false)}
        title="Avaliar Competência do Catálogo"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAddExtraAssessment} className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Competência *
            </label>
            <select
              value={selectedCompId}
              onChange={(e) => setSelectedCompId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {availableExtraCompetencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {persona.role === 'hr' ? (
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Tipo de Avaliação *
              </label>
              <select
                value={assessMode}
                onChange={(e) => setAssessMode(e.target.value as 'self' | 'manager')}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="self">Autoavaliação</option>
                <option value="manager">Calibração do Gestor</option>
              </select>
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Nível de Proficiência (1 a 5) *
            </label>
            <select
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {[1, 2, 3, 4, 5].map((lvl) => (
                <option key={lvl} value={lvl}>
                  {PROFICIENCY_LEVEL_LABELS[lvl]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddCompModal(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Salvar Avaliação
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

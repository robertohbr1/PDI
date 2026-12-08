import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CopyPlus,
  Download,
  Edit3,
  Handshake,
  History,
  MessageSquarePlus,
  Plus,
  Printer,
  Target,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { getTodayIsoDate, isActionDueSoon, isActionOverdue } from '../../shared/pdiMetrics.js';
import {
  ACTION_STATUS_LABELS,
  CHECKIN_AUTHOR_ROLE_LABELS,
  PDI_STATUS_LABELS,
  PERSONA_ROLE_LABELS,
  WORKFLOW_ACTION_LABELS,
  type ActionStatus,
  type Cycle,
  type Employee,
  type PdiAction,
  type PdiDetail,
  type PdiObjectiveWithActions,
  type PdiStatus,
} from '../../shared/types.js';
import { isPdiLockedForEditing } from '../../shared/workflow.js';
import { ApiError, apiClient, formatDateBr } from '../api/client.js';
import { feedbackClient } from '../api/feedbackClient.js';
import { formatCurrencyBr, v2Client } from '../api/v2Client.js';
import type { FeedbackPdiOriginItem } from '../../shared/feedbackTypes.js';
import { ActionEvidencesSection } from '../components/ActionEvidencesSection.js';
import { ActionFormModal } from '../components/ActionFormModal.js';
import { Model702010Chart } from '../components/Charts.js';
import { CheckinFormModal } from '../components/CheckinFormModal.js';
import { Modal } from '../components/Modal.js';
import { ObjectiveFormModal } from '../components/ObjectiveFormModal.js';
import { PdiCoCreationSection } from '../components/PdiCoCreationSection.js';
import { PdiFormModal } from '../components/PdiFormModal.js';
import { PdiGovernanceBar } from '../components/PdiGovernanceBar.js';
import { PdiOriginFeedbacksSection } from '../components/PdiOriginFeedbacksSection.js';
import { PdiPrintView } from '../components/PdiPrintView.js';
import { PdiRecommendationsPanel } from '../components/PdiRecommendationsPanel.js';
import { PdiWorkflowBar } from '../components/PdiWorkflowBar.js';
import {
  ActionStatusBadge,
  CategoryBadge,
  Model702010Badge,
  PdiStatusBadge,
  PriorityBadge,
  SentimentBadge,
} from '../components/StatusBadge.js';
import { usePersona } from '../context/PersonaContext.js';

type ActiveTab = 'objectives' | 'checkins' | 'workflow';

export function PdiDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { persona } = usePersona();
  const pdiId = Number(id);

  const [pdi, setPdi] = useState<PdiDetail | null>(null);
  const [originFeedbacks, setOriginFeedbacks] = useState<FeedbackPdiOriginItem[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [activeTab, setActiveTab] = useState<ActiveTab>('objectives');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [editPdiOpen, setEditPdiOpen] = useState(false);
  const [objectiveModal, setObjectiveModal] = useState<{
    open: boolean;
    editing: PdiObjectiveWithActions | null;
  }>({ open: false, editing: null });
  const [actionModal, setActionModal] = useState<{
    open: boolean;
    objectiveId: number;
    editing: PdiAction | null;
  }>({ open: false, objectiveId: 0, editing: null });
  const [checkinModalOpen, setCheckinModalOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateDesc, setTemplateDesc] = useState('');
  const [templateSaving, setTemplateSaving] = useState(false);
  const [templateFeedback, setTemplateFeedback] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!Number.isInteger(pdiId) || pdiId <= 0) {
      setErrorMsg('Identificador de PDI inválido.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const [detail, empList, cycleList, fbOrigins] = await Promise.all([
        apiClient.getPdiDetail(pdiId),
        apiClient.listEmployees(),
        apiClient.listCycles(),
        feedbackClient.listOriginFeedbacksForPdi(pdiId).catch(() => []),
      ]);
      setPdi(detail);
      setEmployees(empList);
      setCycles(cycleList);
      setOriginFeedbacks(fbOrigins);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Não foi possível carregar o PDI.',
      );
    } finally {
      setLoading(false);
    }
  }, [pdiId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  async function handleQuickPdiStatus(nextStatus: PdiStatus) {
    if (!pdi) return;
    try {
      const updated = await apiClient.updatePdi(pdi.id, { status: nextStatus });
      setPdi(updated);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao atualizar status do PDI.',
      );
    }
  }

  async function handleQuickActionUpdate(
    actionId: number,
    patch: { status?: ActionStatus; progress?: number },
  ) {
    try {
      await apiClient.updateAction(actionId, patch);
      await loadDetail();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao atualizar ação.',
      );
    }
  }

  async function handleDeletePdi() {
    if (!pdi) return;
    if (
      !window.confirm(
        `Deseja excluir permanentemente o PDI "${pdi.title}" e todos os seus objetivos e check-ins?`,
      )
    ) {
      return;
    }
    try {
      await apiClient.deletePdi(pdi.id);
      navigate('/pdis');
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'Erro ao excluir PDI.');
    }
  }

  async function handleDeleteObjective(objective: PdiObjectiveWithActions) {
    if (
      !window.confirm(
        `Excluir o objetivo "${objective.title}" e todas as suas ações?`,
      )
    ) {
      return;
    }
    try {
      await apiClient.deleteObjective(objective.id);
      await loadDetail();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao excluir objetivo.',
      );
    }
  }

  async function handleDeleteAction(action: PdiAction) {
    if (!window.confirm(`Excluir a ação "${action.title}"?`)) {
      return;
    }
    try {
      await apiClient.deleteAction(action.id);
      await loadDetail();
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'Erro ao excluir ação.');
    }
  }

  async function handleDeleteCheckin(checkinId: number) {
    if (!window.confirm('Remover este registro de check-in?')) {
      return;
    }
    try {
      await apiClient.deleteCheckin(checkinId);
      await loadDetail();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao excluir check-in.',
      );
    }
  }

  if (loading && !pdi) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (!pdi) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-800">
        <p className="font-semibold">{errorMsg ?? 'PDI não encontrado.'}</p>
        <Link
          to="/pdis"
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-700 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para a lista de PDIs
        </Link>
      </div>
    );
  }

  const today = getTodayIsoDate();
  const lockedForReview = isPdiLockedForEditing(pdi.status);

  async function handleSaveAsTemplate() {
    if (!pdi || templateName.trim().length < 3) return;
    setTemplateSaving(true);
    try {
      await v2Client.createTemplateFromPdi(pdi.id, {
        name: templateName.trim(),
        description: templateDesc.trim(),
        positionId: pdi.employee.positionId,
      });
      setTemplateModalOpen(false);
      setTemplateName('');
      setTemplateDesc('');
      setTemplateFeedback('Template salvo com sucesso na biblioteca de Templates!');
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Erro ao salvar template.',
      );
    } finally {
      setTemplateSaving(false);
    }
  }

  return (
    <>
      {/* Visão interativa na tela */}
      <div className="no-print space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/pdis"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Voltar para PDIs</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={pdi.status}
              onChange={(e) => void handleQuickPdiStatus(e.target.value as PdiStatus)}
              aria-label="Status do PDI"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              {(Object.keys(PDI_STATUS_LABELS) as PdiStatus[]).map((key) => (
                <option key={key} value={key}>
                  Status: {PDI_STATUS_LABELS[key]}
                </option>
              ))}
            </select>

            {persona.role !== 'employee' && pdi.objectives.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setTemplateName(`Template — ${pdi.title}`);
                  setTemplateDesc('');
                  setTemplateModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <CopyPlus className="h-4 w-4" />
                <span>Salvar como Template</span>
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => setEditPdiOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Edit3 className="h-4 w-4" />
              <span>Editar</span>
            </button>

            <a
              href={apiClient.getPdiCsvUrl(pdi.id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-4 w-4" />
              <span>CSV</span>
            </a>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-800"
            >
              <Printer className="h-4 w-4" />
              <span>Imprimir / PDF</span>
            </button>

            <button
              type="button"
              onClick={() => void handleDeletePdi()}
              title="Excluir PDI"
              className="rounded-xl border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {errorMsg ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
            {errorMsg}
          </div>
        ) : null}

        {templateFeedback ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3 text-sm text-emerald-800">
            {templateFeedback}
          </div>
        ) : null}

        <PdiWorkflowBar pdi={pdi} onUpdated={setPdi} />

        <PdiGovernanceBar pdi={pdi} cycles={cycles} onUpdated={setPdi} />

        {/* Cabeçalho do PDI */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <PdiStatusBadge status={pdi.status} />
                {pdi.createdByRole === 'employee' ? (
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                    Criado pelo Avaliado
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  <Calendar className="h-3.5 w-3.5" />
                  {pdi.cycle.name} ({formatDateBr(pdi.cycle.startDate)} –{' '}
                  {formatDateBr(pdi.cycle.endDate)})
                </span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {pdi.title}
              </h1>
              <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                  <UserCheck className="h-4 w-4 text-indigo-600" />
                  {pdi.employee.name}
                </span>
                <span>·</span>
                <span>{pdi.employee.role}</span>
                <span>·</span>
                <span>{pdi.employee.department}</span>
                <span>·</span>
                <span>Gestor(a): {pdi.employee.managerName}</span>
              </p>
            </div>

            <div className="min-w-52 rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Progresso Geral</span>
                <span className="text-lg font-bold text-indigo-700">
                  {pdi.progress}%
                </span>
              </div>
              <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all"
                  style={{ width: `${pdi.progress}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {pdi.overdueActions} atrasada(s) · {pdi.blockedActions} bloqueada(s) ·{' '}
                {pdi.dueSoonActions} vencendo em breve
              </p>
            </div>
          </div>

          <div className="mt-6 grid gap-4 border-t border-slate-100 pt-5 lg:grid-cols-3">
            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Objetivo de Carreira
              </p>
              <p className="mt-1.5 text-sm text-slate-800">{pdi.careerGoal}</p>
            </div>
            <div className="rounded-xl bg-emerald-50/60 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">
                Pontos Fortes
              </p>
              <p className="mt-1.5 text-sm text-slate-800">
                {pdi.strengths || 'Não informado.'}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50/60 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
                Pontos a Desenvolver
              </p>
              <p className="mt-1.5 text-sm text-slate-800">
                {pdi.improvementAreas || 'Não informado.'}
              </p>
            </div>
          </div>

          {pdi.careerAspirations || pdi.motivators || pdi.energyDrainers ? (
            <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3 text-xs">
              {pdi.careerAspirations ? (
                <div className="rounded-xl bg-indigo-50/50 p-3">
                  <p className="font-semibold uppercase text-indigo-700">Aspirações</p>
                  <p className="mt-1 text-slate-700">{pdi.careerAspirations}</p>
                </div>
              ) : null}
              {pdi.motivators ? (
                <div className="rounded-xl bg-emerald-50/50 p-3">
                  <p className="font-semibold uppercase text-emerald-700">Motivadores</p>
                  <p className="mt-1 text-slate-700">{pdi.motivators}</p>
                </div>
              ) : null}
              {pdi.energyDrainers ? (
                <div className="rounded-xl bg-rose-50/50 p-3">
                  <p className="font-semibold uppercase text-rose-700">Drenadores de Energia</p>
                  <p className="mt-1 text-slate-700">{pdi.energyDrainers}</p>
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="mt-5 border-t border-slate-100 pt-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-800">
              Equilíbrio 70-20-10 deste PDI
            </h2>
            <Model702010Chart breakdown={pdi.model702010} />
          </div>
        </div>

        {/* Abas */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('objectives')}
              className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
                activeTab === 'objectives'
                  ? 'border-indigo-600 text-indigo-700'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              Objetivos e Ações ({pdi.objectives.length})
            </button>
              <button
                type="button"
                onClick={() => setActiveTab('checkins')}
                className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
                  activeTab === 'checkins'
                    ? 'border-indigo-600 text-indigo-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Check-ins & 1:1 ({pdi.checkins.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('workflow')}
                className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
                  activeTab === 'workflow'
                    ? 'border-indigo-600 text-indigo-700'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Histórico de Validação ({pdi.workflowEvents.length})
              </button>
            </div>

          {activeTab === 'objectives' && !lockedForReview ? (
            <button
              type="button"
              onClick={() => setObjectiveModal({ open: true, editing: null })}
              className="mb-2 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              <span>Adicionar Objetivo</span>
            </button>
          ) : activeTab === 'checkins' ? (
            <button
              type="button"
              onClick={() => setCheckinModalOpen(true)}
              className="mb-2 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <MessageSquarePlus className="h-4 w-4" />
              <span>Registrar Check-in</span>
            </button>
          ) : null}
        </div>

        {activeTab === 'objectives' ? (
          <div className="space-y-5">
            <PdiOriginFeedbacksSection items={originFeedbacks} />
            <PdiRecommendationsPanel
              pdi={pdi}
              lockedForReview={lockedForReview}
              onChanged={loadDetail}
            />
            {pdi.objectives.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <Target className="mx-auto h-8 w-8 text-slate-400" />
                <p className="mt-2 text-base font-semibold text-slate-800">
                  Nenhum objetivo cadastrado neste PDI.
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Adicione o primeiro objetivo de competência e crie ações no modelo 70-20-10.
                </p>
              </div>
            ) : (
              pdi.objectives.map((objective) => (
                <div
                  key={objective.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <CategoryBadge category={objective.category} />
                        <PriorityBadge priority={objective.priority} />
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {objective.competency}
                        </span>
                        {objective.okrTitle ? (
                          <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                            OKR: {objective.okrTitle}
                          </span>
                        ) : null}
                      </div>
                      <h3 className="text-lg font-bold text-slate-900">
                        {objective.title}
                      </h3>
                      <p className="text-sm text-slate-600">
                        <strong>Indicador de sucesso:</strong>{' '}
                        {objective.successIndicator}
                      </p>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <span className="rounded-xl bg-indigo-50 px-3 py-1 text-sm font-bold text-indigo-700">
                        {objective.progress}%
                      </span>
                      {!lockedForReview ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setActionModal({
                                open: true,
                                objectiveId: objective.id,
                                editing: null,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            <span>Nova Ação</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setObjectiveModal({ open: true, editing: objective })
                            }
                            title="Editar objetivo"
                            className="rounded-xl border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteObjective(objective)}
                            title="Excluir objetivo"
                            className="rounded-xl border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>

                  {objective.actions.length === 0 ? (
                    <p className="pt-4 text-sm italic text-slate-500">
                      Nenhuma ação vinculada a este objetivo ainda.
                    </p>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {objective.actions.map((action) => {
                        const overdue = isActionOverdue(action, today);
                        const dueSoon = !overdue && isActionDueSoon(action, today);

                        return (
                          <div
                            key={action.id}
                            className={`rounded-xl border p-4 ${
                              overdue
                                ? 'border-rose-200 bg-rose-50/30'
                                : 'border-slate-200 bg-slate-50/50'
                            }`}
                          >
                            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                              <div className="space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Model702010Badge model={action.model702010} />
                                  <ActionStatusBadge
                                    status={action.status}
                                    isOverdue={overdue}
                                    isDueSoon={dueSoon}
                                  />
                                  <span className="text-xs font-medium text-slate-500">
                                    Prazo: {formatDateBr(action.dueDate)}
                                  </span>
                                </div>
                                <p className="font-semibold text-slate-900">
                                  {action.title}
                                </p>
                                {action.description ? (
                                  <p className="text-xs text-slate-600">
                                    {action.description}
                                  </p>
                                ) : null}
                                {action.trainingTitle || action.mentorEmployeeName || action.estimatedCost > 0 ? (
                                  <div className="flex flex-wrap items-center gap-2 text-xs">
                                    {action.trainingTitle ? (
                                      <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 font-medium text-amber-800">
                                        <BookOpen className="h-3 w-3" />
                                        {action.trainingTitle}
                                      </span>
                                    ) : null}
                                    {action.mentorEmployeeName ? (
                                      <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-2 py-0.5 font-medium text-teal-800">
                                        <Handshake className="h-3 w-3" />
                                        Mentor(a): {action.mentorEmployeeName}
                                      </span>
                                    ) : null}
                                    {action.estimatedCost > 0 ? (
                                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                                        Investimento: {formatCurrencyBr(action.estimatedCost)}
                                      </span>
                                    ) : null}
                                  </div>
                                ) : null}
                                {action.evidenceNotes ? (
                                  <p className="rounded-lg bg-white px-3 py-1.5 text-xs text-slate-700 ring-1 ring-slate-200">
                                    <strong>Evidências / Notas:</strong>{' '}
                                    {action.evidenceNotes}
                                  </p>
                                ) : null}
                              </div>

                              {/* Controles rápidos de atualização */}
                              <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center">
                                <select
                                  value={action.status}
                                  disabled={lockedForReview}
                                  onChange={(e) =>
                                    void handleQuickActionUpdate(action.id, {
                                      status: e.target.value as ActionStatus,
                                    })
                                  }
                                  aria-label={`Status de ${action.title}`}
                                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
                                >
                                  {(Object.keys(ACTION_STATUS_LABELS) as ActionStatus[]).map(
                                    (key) => (
                                      <option key={key} value={key}>
                                        {ACTION_STATUS_LABELS[key]}
                                      </option>
                                    ),
                                  )}
                                </select>

                                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1">
                                  <input
                                    type="range"
                                    min={0}
                                    max={100}
                                    step={10}
                                    disabled={lockedForReview}
                                    value={action.progress}
                                    onChange={(e) =>
                                      void handleQuickActionUpdate(action.id, {
                                        progress: Number(e.target.value),
                                      })
                                    }
                                    aria-label={`Progresso de ${action.title}`}
                                    className="w-20 accent-indigo-600"
                                  />
                                  <span className="w-9 text-right text-xs font-bold text-slate-800">
                                    {action.progress}%
                                  </span>
                                </div>

                                {!lockedForReview ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setActionModal({
                                          open: true,
                                          objectiveId: objective.id,
                                          editing: action,
                                        })
                                      }
                                      title="Editar ação"
                                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleDeleteAction(action)}
                                      title="Excluir ação"
                                      className="rounded-lg border border-rose-200 bg-white p-1.5 text-rose-600 hover:bg-rose-50"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                ) : null}
                              </div>
                            </div>

                            <ActionEvidencesSection
                              actionId={action.id}
                              evidences={action.evidences}
                              locked={lockedForReview}
                              onChanged={() => void loadDetail()}
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        ) : activeTab === 'checkins' ? (
          <div className="space-y-4">
            {pdi.checkins.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <p className="text-base font-semibold text-slate-800">
                  Nenhum check-in registrado neste PDI.
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Registre conversas de 1:1 e feedbacks periódicos para manter o histórico de evolução.
                </p>
              </div>
            ) : (
              pdi.checkins.map((checkin) => (
                <div
                  key={checkin.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {formatDateBr(checkin.checkinDate)}
                        </span>
                        <span className="text-sm text-slate-600">
                          · {checkin.authorName} (
                          {CHECKIN_AUTHOR_ROLE_LABELS[checkin.authorRole]})
                        </span>
                        <SentimentBadge sentiment={checkin.sentiment} />
                      </div>
                      <p className="mt-2 text-sm text-slate-800">{checkin.summary}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleDeleteCheckin(checkin.id)}
                      title="Remover check-in"
                      className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl bg-emerald-50/60 p-3 text-xs">
                      <p className="font-semibold text-emerald-800">Conquistas</p>
                      <p className="mt-1 text-slate-700">
                        {checkin.achievements || '—'}
                      </p>
                    </div>
                    <div className="rounded-xl bg-rose-50/60 p-3 text-xs">
                      <p className="font-semibold text-rose-800">Impedimentos</p>
                      <p className="mt-1 text-slate-700">{checkin.blockers || '—'}</p>
                    </div>
                    <div className="rounded-xl bg-indigo-50/60 p-3 text-xs">
                      <p className="font-semibold text-indigo-800">Próximos Passos</p>
                      <p className="mt-1 text-slate-700">{checkin.nextSteps || '—'}</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {pdi.workflowEvents.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
                <History className="mx-auto h-8 w-8 text-slate-400" />
                <p className="mt-2 text-sm text-slate-500">
                  Nenhum evento de validação registrado ainda.
                </p>
              </div>
            ) : (
              pdi.workflowEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-bold text-slate-900">
                        {WORKFLOW_ACTION_LABELS[ev.action]}
                      </span>
                      <span className="text-slate-500">
                        por {ev.actorName} ({PERSONA_ROLE_LABELS[ev.actorRole]})
                      </span>
                    </div>
                    <span className="text-xs text-slate-400">
                      {formatDateBr(ev.createdAt)}
                    </span>
                  </div>
                  {ev.comment ? (
                    <p className="mt-1.5 text-sm text-slate-700">{ev.comment}</p>
                  ) : null}
                </div>
              ))
            )}
          </div>
        )}

        <PdiCoCreationSection pdi={pdi} onPdiReloaded={loadDetail} />
      </div>

      {/* Modal Salvar como Template */}
      <Modal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        title="Salvar PDI como Template Reutilizável"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Nome do Template *
            </label>
            <input
              type="text"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              required
              minLength={3}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Descrição
            </label>
            <textarea
              rows={2}
              value={templateDesc}
              onChange={(e) => setTemplateDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setTemplateModalOpen(false)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={templateSaving || templateName.trim().length < 3}
              onClick={() => void handleSaveAsTemplate()}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {templateSaving ? 'Salvando...' : 'Salvar Template'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Visão otimizada para impressão / PDF */}
      <PdiPrintView pdi={pdi} originFeedbacks={originFeedbacks} />

      {/* Modais */}
      {editPdiOpen ? (
        <PdiFormModal
          open={editPdiOpen}
          onClose={() => setEditPdiOpen(false)}
          onSaved={(updated) => setPdi(updated)}
          employees={employees}
          cycles={cycles}
          editingPdi={pdi}
        />
      ) : null}

      {objectiveModal.open ? (
        <ObjectiveFormModal
          open={objectiveModal.open}
          pdiId={pdi.id}
          cycleId={pdi.cycle.id}
          editingObjective={objectiveModal.editing}
          onClose={() => setObjectiveModal({ open: false, editing: null })}
          onSaved={() => void loadDetail()}
        />
      ) : null}

      {actionModal.open ? (
        <ActionFormModal
          open={actionModal.open}
          objectiveId={actionModal.objectiveId}
          editingAction={actionModal.editing}
          onClose={() =>
            setActionModal({ open: false, objectiveId: 0, editing: null })
          }
          onSaved={() => void loadDetail()}
        />
      ) : null}

      {checkinModalOpen ? (
        <CheckinFormModal
          open={checkinModalOpen}
          pdiId={pdi.id}
          defaultAuthorName={pdi.employee.managerName}
          onClose={() => setCheckinModalOpen(false)}
          onSaved={() => void loadDetail()}
        />
      ) : null}
    </>
  );
}

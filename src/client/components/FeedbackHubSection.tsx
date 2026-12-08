import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Eye,
  Lock,
  MessageSquareHeart,
  Send,
  Sparkles,
  Star,
  Wand2,
} from 'lucide-react';
import type { AiFeedbackSummaryResult } from '../../shared/ecosystemTypes.js';
import { computeRecognitionRatio } from '../../shared/feedbackCoach.js';
import {
  FEEDBACK_DIRECTION_LABELS,
  FEEDBACK_FRAMEWORK_FIELD_LABELS,
  FEEDBACK_FRAMEWORK_LABELS,
  FEEDBACK_KIND_LABELS,
  FEEDBACK_SEVERITY_LABELS,
  FEEDBACK_VISIBILITY_LABELS,
  type ContinuousFeedback,
  type FeedbackAnalytics,
  type FeedbackFramework,
  type FeedbackKind,
  type FeedbackVisibility,
} from '../../shared/feedbackTypes.js';
import type { Employee } from '../../shared/types.js';
import { ApiError, formatDateBr } from '../api/client.js';
import { ecosystemClient } from '../api/ecosystemClient.js';
import { feedbackClient } from '../api/feedbackClient.js';
import { journeyClient } from '../api/journeyClient.js';
import { usePersona } from '../context/PersonaContext.js';

interface FeedbackHubSectionProps {
  analytics: FeedbackAnalytics | null;
  feedbacks: ContinuousFeedback[];
  employees: Employee[];
  filterEmployeeId: number | undefined;
  filterKind: FeedbackKind | undefined;
  filterFramework: FeedbackFramework | undefined;
  filterVisibility: FeedbackVisibility | undefined;
  pendingPdiOnly: boolean;
  onFilterEmployeeChange: (id: number | undefined) => void;
  onFilterKindChange: (kind: FeedbackKind | undefined) => void;
  onFilterFrameworkChange: (fw: FeedbackFramework | undefined) => void;
  onFilterVisibilityChange: (vis: FeedbackVisibility | undefined) => void;
  onPendingPdiOnlyChange: (value: boolean) => void;
  onOpenConvertToObjective: (fb: ContinuousFeedback) => void;
  onOpenGeneratePdi: (employeeId: number, selectedIds: number[]) => void;
  onEditDraft: (fb: ContinuousFeedback) => void;
  onRefresh: () => void | Promise<void>;
}

const KIND_BADGE: Record<FeedbackKind, string> = {
  recognition: 'bg-emerald-100 text-emerald-800',
  constructive: 'bg-amber-100 text-amber-800',
  feedforward: 'bg-indigo-100 text-indigo-800',
  coaching: 'bg-sky-100 text-sky-800',
};

export function FeedbackHubSection({
  analytics,
  feedbacks,
  employees,
  filterEmployeeId,
  filterKind,
  filterFramework,
  filterVisibility,
  pendingPdiOnly,
  onFilterEmployeeChange,
  onFilterKindChange,
  onFilterFrameworkChange,
  onFilterVisibilityChange,
  onPendingPdiOnlyChange,
  onOpenConvertToObjective,
  onOpenGeneratePdi,
  onEditDraft,
  onRefresh,
}: FeedbackHubSectionProps) {
  const { persona } = usePersona();
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [respondingId, setRespondingId] = useState<number | null>(null);
  const [responseText, setResponseText] = useState('');
  const [rating, setRating] = useState<number>(5);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showAuthoredByMe, setShowAuthoredByMe] = useState(false);
  const [authoredList, setAuthoredList] = useState<ContinuousFeedback[]>([]);
  const [aiSummary, setAiSummary] = useState<AiFeedbackSummaryResult | null>(null);
  const [loadingAiSummary, setLoadingAiSummary] = useState(false);
  const [backlogSavedIds, setBacklogSavedIds] = useState<number[]>([]);
  const [backlogNotice, setBacklogNotice] = useState<string | null>(null);

  async function toggleAuthoredView() {
    if (showAuthoredByMe) {
      setShowAuthoredByMe(false);
      return;
    }
    const list = await feedbackClient.listFeedbacks({ authorName: persona.actorName });
    setAuthoredList(list);
    setShowAuthoredByMe(true);
  }

  async function handleAiSummarize() {
    const targetEmpId =
      (persona.role === 'employee' ? persona.employeeId : filterEmployeeId) ??
      feedbacks[0]?.employeeId ??
      employees[0]?.id;
    if (!targetEmpId) return;
    setLoadingAiSummary(true);
    setActionError(null);
    try {
      const res = await ecosystemClient.summarizeFeedbacks({
        actorName: persona.actorName,
        actorRole: persona.role,
        optIn: true,
        employeeId: targetEmpId,
      });
      setAiSummary(res);
    } catch (error) {
      setActionError(error instanceof ApiError ? error.message : 'Erro ao sumarizar feedbacks.');
    } finally {
      setLoadingAiSummary(false);
    }
  }

  async function handleSaveToBacklog(fb: ContinuousFeedback) {
    setActionError(null);
    try {
      await journeyClient.createBacklogItem({
        employeeId: fb.employeeId,
        sourceType: 'feedback_180',
        feedbackId: fb.id,
        competencyId: fb.competencyId,
        title: (fb.feedforward || fb.behavior).slice(0, 175),
        notes: `Feedback 180° de ${fb.authorName}: ${fb.impact}`,
        priority: fb.severity,
      });
      setBacklogSavedIds((prev) => [...prev, fb.id]);
      setBacklogNotice('Feedback salvo no Backlog de Desenvolvimento para o próximo PDI!');
    } catch (error) {
      setActionError(error instanceof ApiError ? error.message : 'Erro ao salvar no backlog.');
    }
  }

  const displayedFeedbacks = showAuthoredByMe ? authoredList : feedbacks;
  const authoredRecCount = authoredList.filter((f) => f.kind === 'recognition').length;
  const authoredConstCount = authoredList.filter((f) => f.kind !== 'recognition').length;
  const authoredRatio = computeRecognitionRatio(authoredRecCount, authoredConstCount);
  const authoredAvgQuality =
    authoredList.length === 0
      ? 0
      : Math.round(
          authoredList.reduce((acc, f) => acc + f.qualityScore, 0) / authoredList.length,
        );

  const selectedFeedbacks = feedbacks.filter((f) => selectedIds.includes(f.id));
  const selectedEmployeeId = selectedFeedbacks[0]?.employeeId ?? null;
  const mixedEmployees = new Set(selectedFeedbacks.map((f) => f.employeeId)).size > 1;

  function toggleSelection(fb: ContinuousFeedback) {
    setSelectedIds((prev) =>
      prev.includes(fb.id) ? prev.filter((id) => id !== fb.id) : [...prev, fb.id],
    );
  }

  async function handlePublish(fb: ContinuousFeedback) {
    setActionError(null);
    try {
      await feedbackClient.publishFeedback(fb.id, {
        actorName: persona.actorName,
        actorRole: persona.role,
      });
      await onRefresh();
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.message : 'Erro ao publicar feedback.',
      );
    }
  }

  async function handleQuickAck(fb: ContinuousFeedback) {
    setActionError(null);
    try {
      await feedbackClient.respondFeedback(fb.id, {
        actorName: persona.actorName,
        acknowledge: true,
        response: '',
      });
      await onRefresh();
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.message : 'Erro ao confirmar ciência.',
      );
    }
  }

  async function handleSubmitResponse(e: FormEvent, fb: ContinuousFeedback) {
    e.preventDefault();
    setActionError(null);
    try {
      await feedbackClient.respondFeedback(fb.id, {
        actorName: persona.actorName,
        acknowledge: true,
        response: responseText,
        helpfulRating: rating,
      });
      setRespondingId(null);
      setResponseText('');
      await onRefresh();
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.message : 'Erro ao enviar resposta.',
      );
    }
  }

  return (
    <div className="space-y-5">
      {/* KPIs de Cultura & Conversão Feedback -> PDI */}
      {analytics ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
            <p className="text-xs font-medium text-indigo-800">
              Aguardando virar PDI
            </p>
            <p className="mt-1 text-2xl font-bold text-indigo-950">
              {analytics.pendingPdiConversionCount}
            </p>
            <p className="mt-1 text-[11px] text-indigo-700">
              Taxa Feedback → PDI: <strong>{analytics.conversionRatePercent}%</strong>
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">
              Qualidade Média (Coach)
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {analytics.averageQualityScore}
              <span className="text-sm font-normal text-slate-500">/100</span>
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              Especificidade e anti-viés
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">
              Reconhecimento : Construtivo
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {analytics.recognitionRatio !== null
                ? `${analytics.recognitionRatio}:1`
                : `${analytics.recognitionCount}:0`}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {analytics.recognitionCount} elogio(s) · {analytics.constructiveCount} direcionamento(s)
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">
              Cobertura no Time
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {analytics.coveragePercent}%
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {analytics.employeesWithFeedbackCount} de {analytics.activeEmployeesCount} ativos
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">
              Solicitações Pendentes
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {analytics.pendingRequestsCount}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {analytics.draftFeedbacks} rascunho(s) salvo(s)
            </p>
          </div>
        </div>
      ) : null}

      {/* Tendências de Competências e Valores */}
      {analytics &&
      (analytics.topCompetencies.length > 0 || analytics.topValues.length > 0) ? (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs">
            <p className="font-semibold text-slate-800">
              Competências mais citadas para PDI
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {analytics.topCompetencies.map((item) => (
                <span
                  key={item.competencyId}
                  className="rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-800"
                >
                  {item.competencyName} ({item.count})
                </span>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs">
            <p className="font-semibold text-slate-800">
              Valores Culturais em destaque
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {analytics.topValues.map((item) => (
                <span
                  key={item.value}
                  className="rounded-full bg-indigo-50 px-2.5 py-1 font-medium text-indigo-800"
                >
                  {item.value} ({item.count})
                </span>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* Filtros + Barra de Seleção para Gerar PDI */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center gap-2">
          {persona.role !== 'employee' ? (
            <select
              value={filterEmployeeId ?? ''}
              onChange={(e) =>
                onFilterEmployeeChange(
                  e.target.value ? Number(e.target.value) : undefined,
                )
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              <option value="">Todos os colaboradores</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                </option>
              ))}
            </select>
          ) : null}

          <select
            value={filterKind ?? ''}
            onChange={(e) =>
              onFilterKindChange(
                (e.target.value as FeedbackKind) || undefined,
              )
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
          >
            <option value="">Todos os tipos</option>
            {(Object.keys(FEEDBACK_KIND_LABELS) as FeedbackKind[]).map((k) => (
              <option key={k} value={k}>
                {FEEDBACK_KIND_LABELS[k]}
              </option>
            ))}
          </select>

          <select
            value={filterFramework ?? ''}
            onChange={(e) =>
              onFilterFrameworkChange(
                (e.target.value as FeedbackFramework) || undefined,
              )
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
          >
            <option value="">Todos os frameworks</option>
            {(
              Object.keys(FEEDBACK_FRAMEWORK_LABELS) as FeedbackFramework[]
            ).map((fw) => (
              <option key={fw} value={fw}>
                {FEEDBACK_FRAMEWORK_LABELS[fw]}
              </option>
            ))}
          </select>

          {persona.role !== 'employee' ? (
            <select
              value={filterVisibility ?? ''}
              onChange={(e) =>
                onFilterVisibilityChange(
                  (e.target.value as FeedbackVisibility) || undefined,
                )
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
            >
              <option value="">Todas visibilidades</option>
              {(
                Object.keys(FEEDBACK_VISIBILITY_LABELS) as FeedbackVisibility[]
              ).map((vis) => (
                <option key={vis} value={vis}>
                  {FEEDBACK_VISIBILITY_LABELS[vis]}
                </option>
              ))}
            </select>
          ) : null}

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={pendingPdiOnly}
              onChange={(e) => onPendingPdiOnlyChange(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            <span>Pendentes de virar PDI</span>
          </label>

          <button
            type="button"
            onClick={() => void toggleAuthoredView()}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
              showAuthoredByMe
                ? 'border-indigo-600 bg-indigo-600 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            Feedbacks que eu dei
          </button>

          <button
            type="button"
            disabled={loadingAiSummary}
            onClick={() => void handleAiSummarize()}
            className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60"
          >
            <Wand2 className="h-3.5 w-3.5" />
            <span>{loadingAiSummary ? 'Resumindo...' : 'IA: Resumir 180°'}</span>
          </button>
        </div>

        {selectedIds.length > 0 ? (
          <div className="flex items-center gap-2">
            {mixedEmployees ? (
              <span className="text-xs font-medium text-rose-600">
                Selecione feedbacks de apenas 1 colaborador para gerar PDI.
              </span>
            ) : selectedEmployeeId ? (
              <button
                type="button"
                onClick={() => {
                  onOpenGeneratePdi(selectedEmployeeId, selectedIds);
                  setSelectedIds([]);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Wand2 className="h-3.5 w-3.5" />
                <span>
                  Gerar PDI com {selectedIds.length} selecionado(s)
                </span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              Limpar seleção
            </button>
          </div>
        ) : null}
      </div>

      {actionError ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
          {actionError}
        </div>
      ) : null}

      {backlogNotice ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {backlogNotice}
        </div>
      ) : null}

      {showAuthoredByMe ? (
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4 text-xs text-indigo-950">
          <strong>Feedbacks 180° que eu dei ({authoredList.length}):</strong> Qualidade média{' '}
          <strong>{authoredAvgQuality}/100</strong> · Reconhecimento vs. Construtivo:{' '}
          <strong>{authoredRatio !== null ? `${authoredRatio}:1` : `${authoredRecCount}:${authoredConstCount}`}</strong>
        </div>
      ) : null}

      {aiSummary ? (
        <div className="rounded-2xl border border-violet-200 bg-violet-50/70 p-4 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-violet-950">{aiSummary.summary}</span>
            <span className="text-[11px] text-violet-700">
              {aiSummary.provider} ({aiSummary.piiRedactionsCount} PII mascarado)
            </span>
          </div>
          {aiSummary.strengths.length > 0 ? (
            <p className="text-emerald-800">
              <strong>Pontos fortes:</strong> {aiSummary.strengths.join(' | ')}
            </p>
          ) : null}
          {aiSummary.developmentThemes.length > 0 ? (
            <p className="text-amber-900">
              <strong>Temas para o Backlog/PDI:</strong> {aiSummary.developmentThemes.join(' | ')}
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Lista de Cards */}
      {displayedFeedbacks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <MessageSquareHeart className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm text-slate-500">
            Nenhum feedback encontrado para os filtros atuais.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {displayedFeedbacks.map((fb) => {
            const labels = FEEDBACK_FRAMEWORK_FIELD_LABELS[fb.framework];
            const canSelectForPdi =
              fb.visibility !== 'draft' && fb.kind !== 'recognition';
            const checked = selectedIds.includes(fb.id);

            return (
              <div
                key={fb.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs ${
                  checked
                    ? 'border-indigo-400 ring-1 ring-indigo-300'
                    : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {canSelectForPdi ? (
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelection(fb)}
                          aria-label={`Selecionar feedback #${fb.id} para gerar PDI`}
                          className="rounded border-slate-300 text-indigo-600"
                        />
                      ) : null}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${KIND_BADGE[fb.kind]}`}
                      >
                        {FEEDBACK_KIND_LABELS[fb.kind]}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {fb.framework.toUpperCase()}
                      </span>
                      {fb.visibility !== 'shared' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          <Lock className="h-3 w-3" />
                          {fb.visibility === 'draft'
                            ? 'Rascunho'
                            : 'Privado Gestão/RH'}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        Coach {fb.qualityScore}/100
                      </span>
                      <span className="text-slate-400">
                        {formatDateBr(fb.createdAt)}
                      </span>
                    </div>
                  </div>

                  <p className="mt-2.5 text-sm font-bold text-slate-900">
                    Para {fb.employeeName}{' '}
                    <span className="font-normal text-slate-500">
                      ({fb.employeeDepartment}) · por {fb.authorName}
                    </span>
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span>{FEEDBACK_DIRECTION_LABELS[fb.direction]}</span>
                    <span>·</span>
                    <span>{FEEDBACK_SEVERITY_LABELS[fb.severity]}</span>
                    {fb.competencyName ? (
                      <>
                        <span>·</span>
                        <span className="font-semibold text-indigo-700">
                          {fb.competencyName}
                        </span>
                      </>
                    ) : null}
                  </div>

                  {fb.valuesTags.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {fb.valuesTags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
                    <p>
                      <strong>{labels.situationLabel}:</strong> {fb.situation}
                    </p>
                    <p>
                      <strong>{labels.behaviorLabel}:</strong> {fb.behavior}
                    </p>
                    <p>
                      <strong>{labels.impactLabel}:</strong> {fb.impact}
                    </p>
                    {fb.feedforward ? (
                      <p className="rounded-lg bg-indigo-50/80 px-2.5 py-1.5 font-medium text-indigo-950">
                        <strong>Feedforward (Próximo passo):</strong>{' '}
                        {fb.feedforward}
                      </p>
                    ) : null}
                  </div>

                  {/* Diálogo 180° e Avaliação de Utilidade */}
                  {fb.visibility === 'shared' ? (
                    <div className="mt-2.5 space-y-2 rounded-xl border border-slate-100 bg-white p-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        {fb.acknowledgedAt ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>
                              Ciência por {fb.acknowledgedBy} em{' '}
                              {formatDateBr(fb.acknowledgedAt)}
                            </span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleQuickAck(fb)}
                            className="inline-flex items-center gap-1 font-semibold text-slate-600 hover:text-indigo-700"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Confirmar ciência</span>
                          </button>
                        )}

                        <div className="flex items-center gap-2">
                          {fb.helpfulRating ? (
                            <span className="inline-flex items-center gap-0.5 font-semibold text-amber-600">
                              <Star className="h-3.5 w-3.5 fill-amber-400" />
                              <span>{fb.helpfulRating}/5</span>
                            </span>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => {
                              setRespondingId(
                                respondingId === fb.id ? null : fb.id,
                              );
                              setResponseText(fb.employeeResponse || '');
                              setRating(fb.helpfulRating ?? 5);
                            }}
                            className="text-indigo-700 hover:underline"
                          >
                            {fb.employeeResponse
                              ? 'Editar reflexão'
                              : 'Responder / Avaliar'}
                          </button>
                        </div>
                      </div>

                      {fb.employeeResponse ? (
                        <p className="rounded-lg bg-slate-50 p-2 text-slate-700">
                          <strong>Reflexão / Resposta:</strong>{' '}
                          {fb.employeeResponse}
                        </p>
                      ) : null}

                      {respondingId === fb.id ? (
                        <form
                          onSubmit={(e) => void handleSubmitResponse(e, fb)}
                          className="space-y-2 border-t border-slate-100 pt-2"
                        >
                          <textarea
                            rows={2}
                            placeholder="Registre sua reflexão, dúvidas ou próximos passos..."
                            value={responseText}
                            onChange={(e) => setResponseText(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                          />
                          <div className="flex items-center justify-between gap-2">
                            <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
                              <span>Utilidade:</span>
                              <select
                                value={rating}
                                onChange={(e) =>
                                  setRating(Number(e.target.value))
                                }
                                className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs"
                              >
                                {[5, 4, 3, 2, 1].map((n) => (
                                  <option key={n} value={n}>
                                    {n} estrela(s)
                                  </option>
                                ))}
                              </select>
                            </label>
                            <button
                              type="submit"
                              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white"
                            >
                              <Send className="h-3 w-3" />
                              <span>Enviar resposta</span>
                            </button>
                          </div>
                        </form>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {/* Rodapé: Publicação ou Origem de PDI */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                  {fb.visibility === 'draft' ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handlePublish(fb)}
                        className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Publicar agora</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditDraft(fb)}
                        className="rounded-xl border border-slate-300 px-3 py-1.5 text-slate-700 hover:bg-slate-50"
                      >
                        Editar rascunho
                      </button>
                    </div>
                  ) : fb.linkedPdiIds.length > 0 || fb.convertedPdiId ? (
                    <div className="flex flex-wrap items-center gap-2">
                      {(fb.linkedPdiIds.length > 0
                        ? fb.linkedPdiIds
                        : [fb.convertedPdiId!]
                      ).map((pdiId) => (
                        <Link
                          key={pdiId}
                          to={`/pdis/${pdiId}`}
                          className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" />
                          <span>Originou PDI #{pdiId}</span>
                        </Link>
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenGeneratePdi(fb.employeeId, [fb.id])
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700"
                      >
                        <Wand2 className="h-3.5 w-3.5" />
                        <span>Gerar Novo PDI</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenConvertToObjective(fb)}
                        className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-50"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Adicionar a PDI Existente</span>
                      </button>
                      {fb.visibility === 'shared' ? (
                        <button
                          type="button"
                          disabled={backlogSavedIds.includes(fb.id)}
                          onClick={() => void handleSaveToBacklog(fb)}
                          className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-60"
                        >
                          <BookmarkPlus className="h-3.5 w-3.5" />
                          <span>
                            {backlogSavedIds.includes(fb.id)
                              ? 'Salvo no Backlog'
                              : 'Salvar no Backlog'}
                          </span>
                        </button>
                      ) : null}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

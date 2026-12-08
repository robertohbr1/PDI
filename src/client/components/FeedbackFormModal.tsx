import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { Competency } from '../../shared/catalogTypes.js';
import { evaluateFeedbackQuality } from '../../shared/feedbackCoach.js';
import {
  CULTURAL_VALUE_OPTIONS,
  FEEDBACK_DIRECTION_LABELS,
  FEEDBACK_FRAMEWORK_FIELD_LABELS,
  FEEDBACK_FRAMEWORK_LABELS,
  FEEDBACK_KIND_LABELS,
  FEEDBACK_SEVERITY_LABELS,
  FEEDBACK_VISIBILITY_LABELS,
  type ContinuousFeedback,
  type FeedbackDirection,
  type FeedbackFramework,
  type FeedbackKind,
  type FeedbackRequest,
  type FeedbackSeverity,
  type FeedbackVisibility,
} from '../../shared/feedbackTypes.js';
import type { Cycle, Employee } from '../../shared/types.js';
import { ApiError } from '../api/client.js';
import { ecosystemClient } from '../api/ecosystemClient.js';
import { feedbackClient } from '../api/feedbackClient.js';
import { usePersona } from '../context/PersonaContext.js';
import { Modal } from './Modal.js';

interface FeedbackFormModalProps {
  open: boolean;
  onClose: () => void;
  employees: Employee[];
  competencies: Competency[];
  cycles: Cycle[];
  defaultEmployeeId?: number;
  editingFeedback?: ContinuousFeedback | null;
  fulfillingRequest?: FeedbackRequest | null;
  onSaved: (saved: ContinuousFeedback) => void | Promise<void>;
  onSavedAndGeneratePdi?: (saved: ContinuousFeedback) => void | Promise<void>;
}

function defaultDirectionForRole(
  role: 'employee' | 'manager' | 'hr',
): FeedbackDirection {
  if (role === 'manager') return 'manager_to_employee';
  if (role === 'hr') return 'hr_to_employee';
  return 'employee_to_manager';
}

export function FeedbackFormModal({
  open,
  onClose,
  employees,
  competencies,
  cycles,
  defaultEmployeeId,
  editingFeedback,
  fulfillingRequest,
  onSaved,
  onSavedAndGeneratePdi,
}: FeedbackFormModalProps) {
  const { persona } = usePersona();
  const [employeeId, setEmployeeId] = useState(0);
  const [kind, setKind] = useState<FeedbackKind>('constructive');
  const [framework, setFramework] = useState<FeedbackFramework>('feedforward');
  const [visibility, setVisibility] = useState<FeedbackVisibility>('shared');
  const [direction, setDirection] = useState<FeedbackDirection>(
    defaultDirectionForRole(persona.role),
  );
  const [severity, setSeverity] = useState<FeedbackSeverity>('medium');
  const [competencyId, setCompetencyId] = useState<number | null>(null);
  const [cycleId, setCycleId] = useState<number | null>(null);
  const [situation, setSituation] = useState('');
  const [behavior, setBehavior] = useState('');
  const [impact, setImpact] = useState('');
  const [feedforward, setFeedforward] = useState('');
  const [valuesTags, setValuesTags] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [rewritingAi, setRewritingAi] = useState(false);
  const [aiImprovements, setAiImprovements] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleAiRewrite() {
    if (situation.trim().length < 3 || behavior.trim().length < 3 || impact.trim().length < 3) {
      setErrorMsg('Preencha Situação, Comportamento e Impacto para usar o assistente de tom.');
      return;
    }
    setRewritingAi(true);
    setErrorMsg(null);
    try {
      const res = await ecosystemClient.rewriteFeedback({
        actorName: persona.actorName,
        actorRole: persona.role,
        optIn: true,
        situation,
        behavior,
        impact,
        feedforward,
      });
      setSituation(res.rewrittenSituation);
      setBehavior(res.rewrittenBehavior);
      setImpact(res.rewrittenImpact);
      setFeedforward(res.rewrittenFeedforward);
      setAiImprovements(res.improvementsApplied);
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'Erro ao reescrever feedback.');
    } finally {
      setRewritingAi(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    const activeCycle = cycles.find((c) => c.status === 'active') ?? cycles[0];

    if (editingFeedback) {
      setEmployeeId(editingFeedback.employeeId);
      setKind(editingFeedback.kind);
      setFramework(editingFeedback.framework);
      setVisibility(editingFeedback.visibility);
      setDirection(editingFeedback.direction);
      setSeverity(editingFeedback.severity);
      setCompetencyId(editingFeedback.competencyId);
      setCycleId(editingFeedback.cycleId);
      setSituation(editingFeedback.situation);
      setBehavior(editingFeedback.behavior);
      setImpact(editingFeedback.impact);
      setFeedforward(editingFeedback.feedforward);
      setValuesTags(editingFeedback.valuesTags);
      return;
    }

    if (fulfillingRequest) {
      setEmployeeId(fulfillingRequest.requesterEmployeeId);
      setKind('feedforward');
      setFramework('feedforward');
      setVisibility('shared');
      setDirection(defaultDirectionForRole(persona.role));
      setSeverity('medium');
      setCompetencyId(fulfillingRequest.competencyId);
      setCycleId(fulfillingRequest.cycleId ?? activeCycle?.id ?? null);
      setSituation(`Em resposta à solicitação: ${fulfillingRequest.context}`);
      setBehavior('');
      setImpact('');
      setFeedforward('');
      setValuesTags([]);
      return;
    }

    setEmployeeId(
      defaultEmployeeId ||
        (persona.role === 'employee'
          ? (persona.employeeId ?? employees[0]?.id ?? 0)
          : (employees[0]?.id ?? 0)),
    );
    setKind('constructive');
    setFramework('feedforward');
    setVisibility('shared');
    setDirection(defaultDirectionForRole(persona.role));
    setSeverity('medium');
    setCompetencyId(competencies[0]?.id ?? null);
    setCycleId(activeCycle?.id ?? null);
    setSituation('');
    setBehavior('');
    setImpact('');
    setFeedforward('');
    setValuesTags([]);
  }, [
    open,
    editingFeedback,
    fulfillingRequest,
    defaultEmployeeId,
    employees,
    competencies,
    cycles,
    persona.role,
    persona.employeeId,
  ]);

  const labels = FEEDBACK_FRAMEWORK_FIELD_LABELS[framework];

  const qualityReport = useMemo(
    () =>
      evaluateFeedbackQuality({
        kind,
        framework,
        situation,
        behavior,
        impact,
        feedforward,
        competencyId,
        valuesTags,
      }),
    [
      kind,
      framework,
      situation,
      behavior,
      impact,
      feedforward,
      competencyId,
      valuesTags,
    ],
  );

  function toggleValueTag(tag: string) {
    setValuesTags((prev) => {
      if (prev.includes(tag)) {
        return prev.filter((item) => item !== tag);
      }
      if (prev.length >= 6) return prev;
      return [...prev, tag];
    });
  }

  async function submitFeedback(triggerPdiAfter: boolean) {
    setSaving(true);
    setErrorMsg(null);
    try {
      let saved: ContinuousFeedback;
      if (editingFeedback) {
        saved = await feedbackClient.updateFeedback(editingFeedback.id, {
          kind,
          framework,
          visibility,
          direction,
          severity,
          competencyId,
          cycleId,
          situation,
          behavior,
          impact,
          feedforward,
          valuesTags,
        });
      } else {
        saved = await feedbackClient.createFeedback({
          employeeId,
          authorName: persona.actorName,
          authorRole: persona.role,
          kind,
          framework,
          visibility,
          direction,
          severity,
          competencyId,
          cycleId,
          requestId: fulfillingRequest?.id ?? null,
          situation,
          behavior,
          impact,
          feedforward,
          valuesTags,
        });
      }
      onClose();
      if (triggerPdiAfter && onSavedAndGeneratePdi && saved.visibility === 'shared') {
        await onSavedAndGeneratePdi(saved);
      } else {
        await onSaved(saved);
      }
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao salvar feedback estruturado.',
      );
    } finally {
      setSaving(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitFeedback(false);
  }

  const allowedVisibilities: FeedbackVisibility[] =
    persona.role === 'employee'
      ? ['shared', 'draft']
      : ['shared', 'draft', 'private_manager_hr'];

  const canOfferDirectPdi =
    !editingFeedback &&
    visibility === 'shared' &&
    kind !== 'recognition' &&
    Boolean(onSavedAndGeneratePdi);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        editingFeedback
          ? 'Editar Feedback Estruturado'
          : fulfillingRequest
            ? `Responder Solicitação de ${fulfillingRequest.requesterEmployeeName}`
            : 'Registrar Feedback Moderno (180°)'
      }
      subtitle="Escolha o framework ideal, receba dicas do Coach anti-viés ao vivo e gere um PDI em seguida."
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleFormSubmit} className="space-y-4">
        {errorMsg ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
            {errorMsg}
          </div>
        ) : null}

        {fulfillingRequest ? (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs text-indigo-900">
            <p className="font-semibold">
              Perguntas de {fulfillingRequest.requesterEmployeeName}:
            </p>
            <p className="mt-0.5">
              {fulfillingRequest.questions || fulfillingRequest.context}
            </p>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Colaborador(a) *
            </label>
            <select
              value={employeeId}
              disabled={Boolean(editingFeedback || fulfillingRequest)}
              onChange={(e) => setEmployeeId(Number(e.target.value))}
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
              Tipo de Feedback *
            </label>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as FeedbackKind)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {(Object.keys(FEEDBACK_KIND_LABELS) as FeedbackKind[]).map((k) => (
                <option key={k} value={k}>
                  {FEEDBACK_KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Framework Estruturado *
            </label>
            <select
              value={framework}
              onChange={(e) =>
                setFramework(e.target.value as FeedbackFramework)
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {(Object.keys(FEEDBACK_FRAMEWORK_LABELS) as FeedbackFramework[]).map(
                (fw) => (
                  <option key={fw} value={fw}>
                    {FEEDBACK_FRAMEWORK_LABELS[fw]}
                  </option>
                ),
              )}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Direção 180°
            </label>
            <select
              value={direction}
              onChange={(e) => setDirection(e.target.value as FeedbackDirection)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              {(
                Object.keys(FEEDBACK_DIRECTION_LABELS) as FeedbackDirection[]
              ).map((dir) => (
                <option key={dir} value={dir}>
                  {FEEDBACK_DIRECTION_LABELS[dir]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Visibilidade
            </label>
            <select
              value={visibility}
              onChange={(e) =>
                setVisibility(e.target.value as FeedbackVisibility)
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              {allowedVisibilities.map((vis) => (
                <option key={vis} value={vis}>
                  {FEEDBACK_VISIBILITY_LABELS[vis]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Prioridade para PDI
            </label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as FeedbackSeverity)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              {(Object.keys(FEEDBACK_SEVERITY_LABELS) as FeedbackSeverity[]).map(
                (sev) => (
                  <option key={sev} value={sev}>
                    {FEEDBACK_SEVERITY_LABELS[sev]}
                  </option>
                ),
              )}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Ciclo
            </label>
            <select
              value={cycleId ?? ''}
              onChange={(e) =>
                setCycleId(e.target.value ? Number(e.target.value) : null)
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              <option value="">Sem ciclo específico</option>
              {cycles.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Competência Relacionada
            </label>
            <select
              value={competencyId ?? ''}
              onChange={(e) =>
                setCompetencyId(e.target.value ? Number(e.target.value) : null)
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Desenvolvimento Geral</option>
              {competencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Valores Culturais (até 6)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {CULTURAL_VALUE_OPTIONS.map((tag) => {
                const selected = valuesTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleValueTag(tag)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                      selected
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            {labels.situationLabel} *
          </label>
          <input
            type="text"
            required
            minLength={5}
            placeholder={labels.situationPlaceholder}
            value={situation}
            onChange={(e) => setSituation(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {labels.behaviorLabel} *
            </label>
            <textarea
              rows={3}
              required
              minLength={5}
              placeholder={labels.behaviorPlaceholder}
              value={behavior}
              onChange={(e) => setBehavior(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {labels.impactLabel} *
            </label>
            <textarea
              rows={3}
              required
              minLength={5}
              placeholder={labels.impactPlaceholder}
              value={impact}
              onChange={(e) => setImpact(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            {labels.feedforwardLabel}
          </label>
          <textarea
            rows={2}
            placeholder={labels.feedforwardPlaceholder}
            value={feedforward}
            onChange={(e) => setFeedforward(e.target.value)}
            className="w-full rounded-xl border border-indigo-200 bg-indigo-50/30 px-3 py-2 text-sm"
          />
        </div>

        {/* Painel Coach de Qualidade ao Vivo */}
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
              <Sparkles className="h-4 w-4 text-indigo-600" />
              <span>Coach de Qualidade & Anti-Viés</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={rewritingAi}
                onClick={() => void handleAiRewrite()}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-60"
              >
                <Wand2 className="h-3 w-3" />
                <span>{rewritingAi ? 'Ajustando...' : 'IA: Melhorar tom / anti-viés'}</span>
              </button>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  qualityReport.level === 'excellent'
                    ? 'bg-emerald-100 text-emerald-800'
                    : qualityReport.level === 'good'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-rose-100 text-rose-800'
                }`}
              >
                Score {qualityReport.score}/100
              </span>
              {qualityReport.readyForPdi ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-800">
                  <CheckCircle2 className="h-3 w-3" />
                  Pronto para originar PDI
                </span>
              ) : null}
            </div>
          </div>

          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
            <div
              className={`h-full rounded-full transition-all ${
                qualityReport.score >= 80
                  ? 'bg-emerald-500'
                  : qualityReport.score >= 60
                    ? 'bg-amber-500'
                    : 'bg-rose-500'
              }`}
              style={{ width: `${qualityReport.score}%` }}
            />
          </div>

          <ul className="mt-2 space-y-1 text-[11px]">
            {qualityReport.tips.slice(0, 3).map((tip, idx) => (
              <li
                key={`${tip.field}-${idx}`}
                className={`flex items-start gap-1.5 ${
                  tip.severity === 'warning'
                    ? 'font-medium text-amber-800'
                    : tip.severity === 'success'
                      ? 'font-medium text-emerald-700'
                      : 'text-slate-600'
                }`}
              >
                {tip.severity === 'warning' ? (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                ) : null}
                <span>{tip.message}</span>
              </li>
            ))}
          </ul>
          {aiImprovements.length > 0 ? (
            <p className="mt-2 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[11px] text-indigo-900">
              <strong>IA aplicada:</strong> {aiImprovements.join(' · ')}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl border border-indigo-600 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-60"
          >
            {saving ? 'Salvando...' : editingFeedback ? 'Salvar Alterações' : 'Salvar Feedback'}
          </button>
          {canOfferDirectPdi ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void submitFeedback(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <Wand2 className="h-4 w-4" />
              <span>Salvar e Gerar PDI</span>
            </button>
          ) : null}
        </div>
      </form>
    </Modal>
  );
}

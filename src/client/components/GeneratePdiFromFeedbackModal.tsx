import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Sparkles, Wand2 } from 'lucide-react';
import { groupFeedbacksForPdi } from '../../shared/feedbackCoach.js';
import {
  FEEDBACK_SEVERITY_LABELS,
  type ContinuousFeedback,
} from '../../shared/feedbackTypes.js';
import type { StrategicOkr } from '../../shared/growthTypes.js';
import {
  PDI_PLAN_TYPE_LABELS,
  type Cycle,
  type Employee,
  type PdiDetail,
  type PdiPlanType,
} from '../../shared/types.js';
import { ApiError } from '../api/client.js';
import { feedbackClient } from '../api/feedbackClient.js';
import { usePersona } from '../context/PersonaContext.js';
import { Modal } from './Modal.js';

interface GeneratePdiFromFeedbackModalProps {
  open: boolean;
  onClose: () => void;
  employees: Employee[];
  cycles: Cycle[];
  okrs: StrategicOkr[];
  feedbacks: ContinuousFeedback[];
  initialEmployeeId?: number;
  initialSelectedFeedbackIds?: number[];
  onGenerated: (pdi: PdiDetail) => void | Promise<void>;
}

export function GeneratePdiFromFeedbackModal({
  open,
  onClose,
  employees,
  cycles,
  okrs,
  feedbacks,
  initialEmployeeId,
  initialSelectedFeedbackIds,
  onGenerated,
}: GeneratePdiFromFeedbackModalProps) {
  const { persona } = usePersona();
  const [employeeId, setEmployeeId] = useState(0);
  const [cycleId, setCycleId] = useState(0);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [planType, setPlanType] = useState<PdiPlanType>('career_pdi');
  const [okrId, setOkrId] = useState<number | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [customGoal, setCustomGoal] = useState('');
  const [autoGenerate702010, setAutoGenerate702010] = useState(true);
  const [includeBudgetFriendlyOnly, setIncludeBudgetFriendlyOnly] =
    useState(true);
  const [includeRecognitionsAsStrengths, setIncludeRecognitionsAsStrengths] =
    useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    const activeCycle = cycles.find((c) => c.status === 'active') ?? cycles[0];
    setCycleId(activeCycle?.id ?? 0);

    const firstId = initialSelectedFeedbackIds?.[0];
    const firstFb = firstId
      ? feedbacks.find((f) => f.id === firstId)
      : undefined;
    const resolvedEmpId =
      firstFb?.employeeId ?? initialEmployeeId ?? employees[0]?.id ?? 0;

    setEmployeeId(resolvedEmpId);
    if (initialSelectedFeedbackIds && initialSelectedFeedbackIds.length > 0) {
      setSelectedIds(initialSelectedFeedbackIds);
    } else {
      const autoIds = feedbacks
        .filter(
          (f) =>
            f.employeeId === resolvedEmpId &&
            f.visibility === 'shared' &&
            f.kind !== 'recognition' &&
            f.linkedPdiIds.length === 0,
        )
        .map((f) => f.id);
      setSelectedIds(autoIds);
    }

    setPlanType('career_pdi');
    setOkrId(null);
    setCustomTitle('');
    setCustomGoal('');
    setAutoGenerate702010(true);
    setIncludeBudgetFriendlyOnly(true);
    setIncludeRecognitionsAsStrengths(true);
  }, [
    open,
    cycles,
    employees,
    feedbacks,
    initialEmployeeId,
    initialSelectedFeedbackIds,
  ]);

  const employeeActionableFeedbacks = useMemo(
    () =>
      feedbacks.filter(
        (f) =>
          f.employeeId === employeeId &&
          f.visibility !== 'draft' &&
          f.kind !== 'recognition',
      ),
    [feedbacks, employeeId],
  );

  const employeeRecognitions = useMemo(
    () =>
      feedbacks.filter(
        (f) =>
          f.employeeId === employeeId &&
          f.visibility === 'shared' &&
          f.kind === 'recognition',
      ),
    [feedbacks, employeeId],
  );

  const selectedFeedbackObjects = useMemo(
    () => employeeActionableFeedbacks.filter((f) => selectedIds.includes(f.id)),
    [employeeActionableFeedbacks, selectedIds],
  );

  const objectivePreviewGroups = useMemo(
    () => groupFeedbacksForPdi(selectedFeedbackObjects),
    [selectedFeedbackObjects],
  );

  function handleEmployeeChange(nextId: number) {
    setEmployeeId(nextId);
    const nextIds = feedbacks
      .filter(
        (f) =>
          f.employeeId === nextId &&
          f.visibility === 'shared' &&
          f.kind !== 'recognition' &&
          f.linkedPdiIds.length === 0,
      )
      .map((f) => f.id);
    setSelectedIds(nextIds);
  }

  function toggleFeedbackId(id: number) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!employeeId || !cycleId || selectedIds.length === 0) return;

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const pdi = await feedbackClient.generatePdiFromFeedbacks({
        employeeId,
        cycleId,
        feedbackIds: selectedIds,
        title: customTitle.trim() || undefined,
        careerGoal: customGoal.trim() || undefined,
        planType,
        okrId,
        autoGenerate702010,
        includeBudgetFriendlyOnly,
        includeRecognitionsAsStrengths,
        actorName: persona.actorName,
        actorRole: persona.role,
      });
      onClose();
      await onGenerated(pdi);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao gerar PDI a partir dos feedbacks.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Motor Feedback → PDI (Geração Completa)"
      subtitle="Agrupe feedbacks construtivos e feedforwards para originar um PDI estruturado em 70-20-10."
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-800">
            {errorMsg}
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Colaborador(a) *
            </label>
            <select
              value={employeeId}
              onChange={(e) => handleEmployeeChange(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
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
              Ciclo do PDI *
            </label>
            <select
              value={cycleId}
              onChange={(e) => setCycleId(Number(e.target.value))}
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
              Modalidade do Plano
            </label>
            <select
              value={planType}
              onChange={(e) => setPlanType(e.target.value as PdiPlanType)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {(Object.keys(PDI_PLAN_TYPE_LABELS) as PdiPlanType[]).map(
                (pt) => (
                  <option key={pt} value={pt}>
                    {PDI_PLAN_TYPE_LABELS[pt]}
                  </option>
                ),
              )}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-800">
            Selecione os Feedbacks que darão origem ao PDI ({selectedIds.length} selecionado(s))
          </label>
          {employeeActionableFeedbacks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-500">
              Este colaborador ainda não possui feedbacks construtivos, de feedforward ou coaching publicados.
            </p>
          ) : (
            <div className="max-h-52 space-y-2 overflow-y-auto rounded-xl border border-slate-200 p-2.5">
              {employeeActionableFeedbacks.map((fb) => {
                const checked = selectedIds.includes(fb.id);
                return (
                  <label
                    key={fb.id}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-xs transition ${
                      checked
                        ? 'border-indigo-400 bg-indigo-50/50'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleFeedbackId(fb.id)}
                      className="mt-0.5 rounded border-slate-300 text-indigo-600"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900">
                          {fb.competencyName ?? 'Desenvolvimento Geral'}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                          {FEEDBACK_SEVERITY_LABELS[fb.severity]}
                        </span>
                        {fb.linkedPdiIds.length > 0 ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                            Já vinculado ao PDI #{fb.linkedPdiIds[0]}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 text-slate-700">{fb.behavior}</p>
                      {fb.feedforward ? (
                        <p className="mt-0.5 font-medium text-indigo-700">
                          Feedforward: {fb.feedforward}
                        </p>
                      ) : null}
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Preview dos Objetivos agrupados + Pontos fortes */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 text-xs">
            <p className="flex items-center gap-1.5 font-semibold text-indigo-900">
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                Prévia de Objetivos Agrupados ({objectivePreviewGroups.length})
              </span>
            </p>
            {objectivePreviewGroups.length === 0 ? (
              <p className="mt-1 text-slate-500">
                Selecione ao menos 1 feedback acima.
              </p>
            ) : (
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-indigo-950">
                {objectivePreviewGroups.map((g) => (
                  <li key={g.key}>
                    <strong>{g.competencyName}</strong> ({g.feedbacks.length}{' '}
                    feedback(s))
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-xs">
            <p className="font-semibold text-emerald-900">
              Reconhecimentos ({employeeRecognitions.length}) para Pontos Fortes
            </p>
            {employeeRecognitions.length === 0 ? (
              <p className="mt-1 text-slate-500">
                Nenhum feedback de reconhecimento encontrado para síntese automática.
              </p>
            ) : (
              <p className="mt-1 text-emerald-900">
                {employeeRecognitions[0]?.behavior}
              </p>
            )}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Título Personalizado do PDI (opcional)
            </label>
            <input
              type="text"
              placeholder="Gerado automaticamente se vazio"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Vincular a OKR Estratégico (opcional)
            </label>
            <select
              value={okrId ?? ''}
              onChange={(e) =>
                setOkrId(e.target.value ? Number(e.target.value) : null)
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Sem vínculo direto a OKR</option>
              {okrs.map((o) => (
                <option key={o.id} value={o.id}>
                  [{o.department}] {o.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Objetivo de Carreira (opcional)
          </label>
          <input
            type="text"
            placeholder="Sintetizado automaticamente a partir dos feedbacks selecionados"
            value={customGoal}
            onChange={(e) => setCustomGoal(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
          <label className="flex items-center gap-2 font-medium">
            <input
              type="checkbox"
              checked={autoGenerate702010}
              onChange={(e) => setAutoGenerate702010(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            <span>
              Gerar automaticamente ações 70-20-10 (Feedforward como prática 70% + Mentor com vaga 20% + Treinamento 10%)
            </span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={includeBudgetFriendlyOnly}
              onChange={(e) => setIncludeBudgetFriendlyOnly(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            <span>
              Priorizar cursos compatíveis com o saldo orçamentário do departamento
            </span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={includeRecognitionsAsStrengths}
              onChange={(e) =>
                setIncludeRecognitionsAsStrengths(e.target.checked)
              }
              className="rounded border-slate-300 text-indigo-600"
            />
            <span>
              Importar reconhecimentos (Kudos) para o campo Pontos Fortes do PDI
            </span>
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting || !employeeId || !cycleId || selectedIds.length === 0}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            <Wand2 className="h-4 w-4" />
            <span>{submitting ? 'Gerando PDI...' : 'Gerar PDI Completo'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}

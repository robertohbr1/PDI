import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Sparkles } from 'lucide-react';
import type { Competency, EmployeeGapProfile, PerformanceReview } from '../../shared/catalogTypes.js';
import type { ContinuousFeedback } from '../../shared/feedbackTypes.js';
import type { StrategicOkr } from '../../shared/growthTypes.js';
import type { DevelopmentBacklogItem } from '../../shared/journeyTypes.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import type { EmployeeRecommendationBundle } from '../../shared/recommendationTypes.js';
import { addDaysIsoDate } from '../../shared/templateInstantiation.js';
import type { Cycle, Employee } from '../../shared/types.js';
import { ApiError, apiClient } from '../api/client.js';
import { feedbackClient } from '../api/feedbackClient.js';
import { journeyClient } from '../api/journeyClient.js';
import { v2Client } from '../api/v2Client.js';
import { v3Client } from '../api/v3Client.js';
import { v4Client } from '../api/v4Client.js';
import { WizardActionsSupportStep } from '../components/wizard/WizardActionsSupportStep.js';
import { WizardDiagnosticStep } from '../components/wizard/WizardDiagnosticStep.js';
import { WizardFocusSmartStep } from '../components/wizard/WizardFocusSmartStep.js';
import { WizardReflectionStep } from '../components/wizard/WizardReflectionStep.js';
import { WizardReviewStep } from '../components/wizard/WizardReviewStep.js';
import type { WizardFormState } from '../components/wizard/WizardTypes.js';
import { usePersona } from '../context/PersonaContext.js';

const STEPS = [
  { id: 1, label: 'Reflexão' },
  { id: 2, label: 'Autodiagnóstico' },
  { id: 3, label: 'Foco & SMART' },
  { id: 4, label: '70-20-10 & Apoio' },
  { id: 5, label: 'Revisão & Envio' },
];

export function PdiWizardPage() {
  const navigate = useNavigate();
  const { persona } = usePersona();
  const defaultDueDate = addDaysIsoDate(getTodayIsoDate(), 60);

  const [step, setStep] = useState(1);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [competencies, setCompetencies] = useState<Competency[]>([]);
  const [okrs, setOkrs] = useState<StrategicOkr[]>([]);

  const [diagLoading, setDiagLoading] = useState(false);
  const [gapProfile, setGapProfile] = useState<EmployeeGapProfile | null>(null);
  const [feedbacks, setFeedbacks] = useState<ContinuousFeedback[]>([]);
  const [releasedReview, setReleasedReview] = useState<PerformanceReview | null>(null);
  const [backlogItems, setBacklogItems] = useState<DevelopmentBacklogItem[]>([]);
  const [recommendations, setRecommendations] = useState<EmployeeRecommendationBundle | null>(
    null,
  );

  const [submitAfterCreate, setSubmitAfterCreate] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [formState, setFormState] = useState<WizardFormState>({
    employeeId: persona.employeeId ?? 0,
    cycleId: 0,
    planType: 'career_pdi',
    title: '',
    careerGoal: '',
    careerAspirations: '',
    motivators: '',
    energyDrainers: '',
    strengths: '',
    improvementAreas: '',
    selectedBacklogIds: [],
    objectives: [
      {
        id: 'obj-initial',
        title: '',
        competency: 'Arquitetura & Liderança',
        competencyId: null,
        okrId: null,
        category: 'technical',
        successIndicator: '',
        priority: 'high',
        actions: [
          {
            id: 'act-initial',
            title: 'Aplicar aprendizado em projeto real do squad (70%)',
            description: '',
            model702010: '70_experience',
            dueDate: defaultDueDate,
            estimatedCost: 0,
            trainingId: null,
            mentorEmployeeId: null,
          },
        ],
      },
    ],
    supportCommitments: [],
  });

  useEffect(() => {
    async function loadMeta() {
      const [empList, cycleList, compList, okrList] = await Promise.all([
        apiClient.listEmployees({ activeOnly: true }),
        apiClient.listCycles(),
        v2Client.listCompetencies(),
        v4Client.listOkrs(),
      ]);
      setEmployees(empList);
      setCycles(cycleList);
      setCompetencies(compList);
      setOkrs(okrList);

      const defaultEmpId =
        persona.role === 'employee' && persona.employeeId
          ? persona.employeeId
          : (empList[0]?.id ?? 0);
      const activeCycle = cycleList.find((c) => c.status === 'active') ?? cycleList[0];

      setFormState((prev) => ({
        ...prev,
        employeeId: prev.employeeId || defaultEmpId,
        cycleId: prev.cycleId || (activeCycle?.id ?? 0),
        objectives: prev.objectives.map((obj, idx) =>
          idx === 0 && compList[0] && obj.competencyId === null
            ? {
                ...obj,
                competency: compList[0].name,
                competencyId: compList[0].id,
                category: compList[0].category,
              }
            : obj,
        ),
      }));
    }
    void loadMeta();
  }, [persona.role, persona.employeeId]);

  useEffect(() => {
    if (!formState.employeeId) return;
    let active = true;
    async function loadEmployeeContext() {
      setDiagLoading(true);
      try {
        const [gap, fbs, reviews, backlog, recs] = await Promise.all([
          v2Client.getEmployeeGaps(formState.employeeId).catch(() => null),
          feedbackClient.listFeedbacks({
            employeeId: formState.employeeId,
            viewerRole: 'employee',
          }),
          v2Client.listPerformanceReviews({
            employeeId: formState.employeeId,
            releasedOnly: true,
          }),
          journeyClient.listBacklog({ employeeId: formState.employeeId, status: 'open' }),
          v3Client.getEmployeeRecommendations(formState.employeeId).catch(() => null),
        ]);
        if (!active) return;
        setGapProfile(gap);
        setFeedbacks(fbs);
        setReleasedReview(reviews[0] ?? null);
        setBacklogItems(backlog);
        setRecommendations(recs);
      } finally {
        if (active) setDiagLoading(false);
      }
    }
    void loadEmployeeContext();
    return () => {
      active = false;
    };
  }, [formState.employeeId]);

  function patchState(patch: Partial<WizardFormState>) {
    setFormState((prev) => ({ ...prev, ...patch }));
  }

  function validateStep(currentStep: number): string | null {
    if (currentStep === 1) {
      if (!formState.employeeId || !formState.cycleId) {
        return 'Selecione o colaborador e o ciclo.';
      }
      if (formState.title.trim().length < 3) {
        return 'Informe um título para o seu PDI (mínimo 3 caracteres).';
      }
      if (formState.careerGoal.trim().length < 5) {
        return 'Descreva seu objetivo de carreira para os próximos 12 meses.';
      }
    }
    if (currentStep === 3) {
      for (const obj of formState.objectives) {
        if (obj.title.trim().length < 3 || obj.successIndicator.trim().length < 5) {
          return 'Preencha título (mín. 3) e indicador mensurável (mín. 5) para todos os objetivos.';
        }
      }
    }
    if (currentStep === 4) {
      for (const obj of formState.objectives) {
        for (const act of obj.actions) {
          if (act.title.trim().length < 3 || !act.dueDate) {
            return 'Todas as ações precisam de título e data-alvo válidos.';
          }
        }
      }
    }
    return null;
  }

  function handleNext() {
    const err = validateStep(step);
    if (err) {
      setErrorMsg(err);
      return;
    }
    setErrorMsg(null);
    setStep((s) => Math.min(5, s + 1));
  }

  async function handleFinish() {
    const err = validateStep(3) ?? validateStep(4);
    if (err) {
      setErrorMsg(err);
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const result = await journeyClient.createPdiFromWizard({
        employeeId: formState.employeeId,
        cycleId: formState.cycleId,
        title: formState.title,
        careerGoal: formState.careerGoal,
        careerAspirations: formState.careerAspirations,
        motivators: formState.motivators,
        energyDrainers: formState.energyDrainers,
        strengths: formState.strengths,
        improvementAreas: formState.improvementAreas,
        planType: formState.planType,
        actorName: persona.actorName,
        actorRole: persona.role,
        objectives: formState.objectives.map((o) => ({
          title: o.title,
          competency: o.competency,
          competencyId: o.competencyId,
          okrId: o.okrId,
          category: o.category,
          successIndicator: o.successIndicator,
          priority: o.priority,
          actions: o.actions.map((a) => ({
            title: a.title,
            description: a.description,
            model702010: a.model702010,
            dueDate: a.dueDate,
            estimatedCost: a.estimatedCost,
            trainingId: a.trainingId,
            mentorEmployeeId: a.mentorEmployeeId,
          })),
        })),
        supportCommitments: formState.supportCommitments
          .filter((s) => s.description.trim().length >= 3)
          .map((s) => ({
            category: s.category,
            description: s.description,
            dueDate: s.dueDate || null,
          })),
        backlogItemIds: formState.selectedBacklogIds,
        submitAfterCreate,
      });
      navigate(`/pdis/${result.pdi.id}`);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao finalizar criação do PDI pelo Wizard.',
      );
    } finally {
      setSaving(false);
    }
  }

  const selectedEmployee = employees.find((e) => e.id === formState.employeeId);
  const selectedCycle = cycles.find((c) => c.id === formState.cycleId);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <Sparkles className="h-6 w-6 text-indigo-600" />
            <span>Wizard — Criar meu PDI Autoral</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Construa seu plano do diagnóstico à pactuação com objetivos SMART, 70-20-10 e acordo de
            apoio.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Voltar
        </button>
      </div>

      {/* Stepper */}
      <div className="grid gap-2 sm:grid-cols-5">
        {STEPS.map((item) => {
          const isCurrent = step === item.id;
          const isDone = step > item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id < step) setStep(item.id);
              }}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                isCurrent
                  ? 'border-indigo-600 bg-indigo-600 text-white'
                  : isDone
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/20 text-[11px]">
                {isDone ? <Check className="h-3 w-3" /> : item.id}
              </span>
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        {step === 1 ? (
          <WizardReflectionStep
            state={formState}
            employees={employees}
            cycles={cycles}
            lockEmployee={persona.role === 'employee'}
            onChange={patchState}
          />
        ) : null}
        {step === 2 ? (
          <WizardDiagnosticStep
            gapProfile={gapProfile}
            feedbacks={feedbacks}
            releasedReview={releasedReview}
            loading={diagLoading}
          />
        ) : null}
        {step === 3 ? (
          <WizardFocusSmartStep
            state={formState}
            backlogItems={backlogItems}
            competencies={competencies}
            okrs={okrs}
            defaultDueDate={defaultDueDate}
            onChange={patchState}
          />
        ) : null}
        {step === 4 ? (
          <WizardActionsSupportStep
            state={formState}
            recommendations={recommendations}
            defaultDueDate={defaultDueDate}
            onChange={patchState}
          />
        ) : null}
        {step === 5 ? (
          <WizardReviewStep
            state={formState}
            employeeName={selectedEmployee?.name ?? 'Colaborador'}
            cycleName={selectedCycle?.name ?? 'Ciclo'}
            submitAfterCreate={submitAfterCreate}
            onToggleSubmit={setSubmitAfterCreate}
          />
        ) : null}

        <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => {
              setErrorMsg(null);
              setStep((s) => Math.max(1, s - 1));
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Anterior</span>
          </button>

          {step < 5 ? (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <span>Próximo passo</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleFinish()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <Check className="h-4 w-4" />
              <span>
                {saving
                  ? 'Salvando PDI...'
                  : submitAfterCreate
                    ? 'Criar e Enviar para Validação'
                    : 'Salvar PDI como Rascunho'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

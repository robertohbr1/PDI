import { useEffect, useState, type FormEvent } from 'react';
import { Sparkles } from 'lucide-react';
import type { EmployeeGapProfile } from '../../shared/catalogTypes.js';
import type { PdiTemplate } from '../../shared/engagementTypes.js';
import {
  PDI_PLAN_TYPE_LABELS,
  PDI_STATUS_LABELS,
  type Cycle,
  type Employee,
  type PdiDetail,
  type PdiPlanType,
  type PdiStatus,
} from '../../shared/types.js';
import { ApiError, apiClient } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';
import { usePersona } from '../context/PersonaContext.js';
import { Modal } from './Modal.js';

interface PdiFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (pdi: PdiDetail) => void;
  employees: Employee[];
  cycles: Cycle[];
  editingPdi?: PdiDetail | null;
}

export function PdiFormModal({
  open,
  onClose,
  onSaved,
  employees,
  cycles,
  editingPdi,
}: PdiFormModalProps) {
  const { persona } = usePersona();
  const activeCycles = cycles.filter((c) => c.status !== 'closed');
  const defaultCycleId =
    editingPdi?.cycle.id ??
    activeCycles.find((c) => c.status === 'active')?.id ??
    cycles[0]?.id ??
    0;

  const activeEmployees = employees.filter((e) => e.active);
  const defaultEmployeeId =
    editingPdi?.employee.id ??
    (persona.role === 'employee' && persona.employeeId
      ? persona.employeeId
      : activeEmployees[0]?.id ?? employees[0]?.id ?? 0);

  const [employeeId, setEmployeeId] = useState<number>(defaultEmployeeId);
  const [cycleId, setCycleId] = useState<number>(defaultCycleId);
  const [templateId, setTemplateId] = useState<number>(0);
  const [title, setTitle] = useState<string>(editingPdi?.title ?? '');
  const [careerGoal, setCareerGoal] = useState<string>(editingPdi?.careerGoal ?? '');
  const [strengths, setStrengths] = useState<string>(editingPdi?.strengths ?? '');
  const [improvementAreas, setImprovementAreas] = useState<string>(
    editingPdi?.improvementAreas ?? '',
  );
  const [status, setStatus] = useState<PdiStatus>(editingPdi?.status ?? 'draft');
  const [planType, setPlanType] = useState<PdiPlanType>(
    editingPdi?.planType ?? 'career_pdi',
  );
  const [templates, setTemplates] = useState<PdiTemplate[]>([]);
  const [gapProfile, setGapProfile] = useState<EmployeeGapProfile | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || editingPdi) return;
    void v2Client.listTemplates().then(setTemplates).catch(() => {});
  }, [open, editingPdi]);

  useEffect(() => {
    if (!open || !employeeId) return;
    void v2Client
      .getEmployeeGaps(employeeId)
      .then(setGapProfile)
      .catch(() => setGapProfile(null));
  }, [open, employeeId]);

  function handleSelectTemplate(nextTemplateId: number) {
    setTemplateId(nextTemplateId);
    const tpl = templates.find((t) => t.id === nextTemplateId);
    if (tpl) {
      if (!title.trim()) setTitle(tpl.name);
      if (!careerGoal.trim() && tpl.careerGoalSuggestion) {
        setCareerGoal(tpl.careerGoalSuggestion);
      }
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      let saved: PdiDetail;
      if (editingPdi) {
        saved = await apiClient.updatePdi(editingPdi.id, {
          cycleId,
          title,
          careerGoal,
          strengths,
          improvementAreas,
          planType,
          status,
        });
      } else if (templateId > 0) {
        saved = await v2Client.instantiateTemplate(templateId, {
          employeeId,
          cycleId,
          title: title.trim() || undefined,
          careerGoal: careerGoal.trim() || undefined,
          actorName: persona.actorName,
          actorRole: persona.role,
        });
      } else {
        saved = await apiClient.createPdi({
          employeeId,
          cycleId,
          title,
          careerGoal,
          strengths,
          improvementAreas,
          planType,
          status,
          actorName: persona.actorName,
          actorRole: persona.role,
        });
      }
      onSaved(saved);
      onClose();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError ? error.message : 'Não foi possível salvar o PDI.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const employeeLocked = Boolean(editingPdi) || persona.role === 'employee';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingPdi ? 'Editar PDI' : 'Cadastrar Novo PDI'}
      subtitle="O colaborador constrói o plano (em branco ou via template) e envia ao gestor para pactuação."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {errorMsg}
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Colaborador(a) *
            </label>
            <select
              value={employeeId}
              disabled={employeeLocked}
              onChange={(e) => setEmployeeId(Number(e.target.value))}
              required
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} — {emp.department}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Ciclo *
            </label>
            <select
              value={cycleId}
              onChange={(e) => setCycleId(Number(e.target.value))}
              required
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              {cycles.map((cycle) => (
                <option key={cycle.id} value={cycle.id}>
                  {cycle.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!editingPdi && templates.length > 0 ? (
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Começar a partir de um Template (opcional)
            </label>
            <select
              value={templateId}
              onChange={(e) => handleSelectTemplate(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            >
              <option value={0}>Em branco (criar objetivos manualmente)</option>
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name} ({tpl.objectiveCount} obj. · {tpl.actionCount} ações)
                </option>
              ))}
            </select>
          </div>
        ) : null}

        {gapProfile && gapProfile.topGaps.length > 0 ? (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs">
            <p className="flex items-center gap-1.5 font-semibold text-indigo-900">
              <Sparkles className="h-3.5 w-3.5" />
              Maiores lacunas de competência mapeadas ({gapProfile.positionName ?? gapProfile.department}):
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {gapProfile.topGaps.map((g) => (
                <button
                  key={g.competencyId}
                  type="button"
                  onClick={() =>
                    setImprovementAreas((prev) =>
                      prev.includes(g.competencyName)
                        ? prev
                        : prev
                          ? `${prev}; ${g.competencyName}`
                          : g.competencyName,
                    )
                  }
                  className="rounded-lg bg-white px-2.5 py-1 font-medium text-indigo-800 ring-1 ring-indigo-200 hover:bg-indigo-100"
                >
                  + {g.competencyName} (gap -{g.gap})
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Modalidade do Plano *
            </label>
            <select
              value={planType}
              disabled={!editingPdi && templateId > 0}
              onChange={(e) => setPlanType(e.target.value as PdiPlanType)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
            >
              {(Object.keys(PDI_PLAN_TYPE_LABELS) as PdiPlanType[])
                .filter((pt) => pt !== 'pip' || persona.role !== 'employee')
                .map((pt) => (
                  <option key={pt} value={pt}>
                    {PDI_PLAN_TYPE_LABELS[pt]}
                  </option>
                ))}
            </select>
          </div>
          <div className="pt-6 text-xs text-slate-500">
            Suporta PDI tradicional, Onboarding 30-60-90, Sucessão e PIP (restrito a gestor/RH).
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Título do PDI *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              minLength={3}
              placeholder="Ex.: Trilha de Liderança Técnica 2026"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Status inicial *
            </label>
            <select
              value={status}
              disabled={!editingPdi && templateId > 0}
              onChange={(e) => setStatus(e.target.value as PdiStatus)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none disabled:bg-slate-100"
            >
              {(Object.keys(PDI_STATUS_LABELS) as PdiStatus[]).map((key) => (
                <option key={key} value={key}>
                  {PDI_STATUS_LABELS[key]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-slate-700">
            Objetivo de Carreira *
          </label>
          <textarea
            rows={2}
            value={careerGoal}
            onChange={(e) => setCareerGoal(e.target.value)}
            required
            minLength={3}
            placeholder="Onde o(a) colaborador(a) deseja chegar ao final do ciclo?"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Pontos Fortes
            </label>
            <textarea
              rows={3}
              value={strengths}
              onChange={(e) => setStrengths(e.target.value)}
              placeholder="Competências já consolidadas..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Pontos a Desenvolver
            </label>
            <textarea
              rows={3}
              value={improvementAreas}
              onChange={(e) => setImprovementAreas(e.target.value)}
              placeholder="Lacunas mapeadas na avaliação..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting || employees.length === 0 || cycles.length === 0}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60"
          >
            {submitting ? 'Salvando...' : editingPdi ? 'Salvar alterações' : 'Criar PDI'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

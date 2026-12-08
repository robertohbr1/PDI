import { Sparkles } from 'lucide-react';
import { PDI_PLAN_TYPE_LABELS, type Cycle, type Employee, type PdiPlanType } from '../../../shared/types.js';
import type { WizardFormState } from './WizardTypes.js';

interface Props {
  state: WizardFormState;
  employees: Employee[];
  cycles: Cycle[];
  lockEmployee: boolean;
  onChange: (patch: Partial<WizardFormState>) => void;
}

export function WizardReflectionStep({
  state,
  employees,
  cycles,
  lockEmployee,
  onChange,
}: Props) {
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4 text-sm text-indigo-900">
        <div className="flex items-center gap-2 font-semibold">
          <Sparkles className="h-4 w-4 text-indigo-600" />
          <span>Passo 1 — Reflexão Autoral do Avaliado</span>
        </div>
        <p className="mt-1 text-xs text-indigo-800">
          Antes de escolher cursos ou metas, registre onde você quer chegar, o que te dá energia e o
          que hoje trava seu crescimento.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Colaborador(a)</label>
          <select
            value={state.employeeId}
            disabled={lockEmployee}
            onChange={(e) => onChange({ employeeId: Number(e.target.value) })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
          >
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} ({emp.department})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Ciclo</label>
          <select
            value={state.cycleId}
            onChange={(e) => onChange({ cycleId: Number(e.target.value) })}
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
          <label className="mb-1 block text-xs font-semibold text-slate-700">Modalidade</label>
          <select
            value={state.planType}
            onChange={(e) => onChange({ planType: e.target.value as PdiPlanType })}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {(Object.keys(PDI_PLAN_TYPE_LABELS) as PdiPlanType[])
              .filter((pt) => pt !== 'pip' || !lockEmployee)
              .map((pt) => (
                <option key={pt} value={pt}>
                  {PDI_PLAN_TYPE_LABELS[pt]}
                </option>
              ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Título do meu PDI *</label>
          <input
            type="text"
            value={state.title}
            onChange={(e) => onChange({ title: e.target.value })}
            placeholder="Ex.: Evolução para Engenharia Sênior & Liderança Técnica"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Objetivo de carreira no horizonte de 12 meses *
          </label>
          <input
            type="text"
            value={state.careerGoal}
            onChange={(e) => onChange({ careerGoal: e.target.value })}
            placeholder="Ex.: Liderar decisões de arquitetura e mentorar pares no squad"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold text-slate-700">
          Aspirações de carreira e próximos movimentos
        </label>
        <textarea
          rows={2}
          value={state.careerAspirations}
          onChange={(e) => onChange({ careerAspirations: e.target.value })}
          placeholder="Onde quero estar nos próximos 1–2 anos? Quais papéis ou desafios me atraem?"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            O que me dá energia e motivação
          </label>
          <textarea
            rows={2}
            value={state.motivators}
            onChange={(e) => onChange({ motivators: e.target.value })}
            placeholder="Ex.: Resolver problemas complexos de escala, autonomia, trocas técnicas..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            O que drena minha energia / obstáculos atuais
          </label>
          <textarea
            rows={2}
            value={state.energyDrainers}
            onChange={(e) => onChange({ energyDrainers: e.target.value })}
            placeholder="Ex.: Reuniões sem pauta, falta de clareza de prioridade..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Pontos fortes que quero potencializar
          </label>
          <textarea
            rows={2}
            value={state.strengths}
            onChange={(e) => onChange({ strengths: e.target.value })}
            placeholder="Ex.: Capacidade analítica, colaboração entre times..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Frentes prioritárias de melhoria
          </label>
          <textarea
            rows={2}
            value={state.improvementAreas}
            onChange={(e) => onChange({ improvementAreas: e.target.value })}
            placeholder="Ex.: Comunicação executiva e delegação..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
      </div>
    </div>
  );
}

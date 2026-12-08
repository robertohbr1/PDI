import { CheckCircle2 } from 'lucide-react';
import { SUPPORT_CATEGORY_LABELS } from '../../../shared/journeyTypes.js';
import { DEVELOPMENT_MODEL_SHORT_LABELS, PRIORITY_LABELS } from '../../../shared/types.js';
import type { WizardFormState } from './WizardTypes.js';

interface Props {
  state: WizardFormState;
  employeeName: string;
  cycleName: string;
  submitAfterCreate: boolean;
  onToggleSubmit: (next: boolean) => void;
}

export function WizardReviewStep({
  state,
  employeeName,
  cycleName,
  submitAfterCreate,
  onToggleSubmit,
}: Props) {
  const totalActions = state.objectives.reduce((acc, o) => acc + o.actions.length, 0);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
        <div className="flex items-center gap-2 font-semibold">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <span>Passo 7 — Revisão Final & Pactuação</span>
        </div>
        <p className="mt-1 text-xs text-emerald-800">
          Confira seu plano autoral antes de salvar. Você pode deixá-lo em rascunho ou já enviar
          para co-criação com seu avaliador.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="grid gap-3 sm:grid-cols-3 text-xs">
          <div>
            <p className="text-slate-400">Avaliado</p>
            <p className="font-semibold text-slate-900">{employeeName}</p>
          </div>
          <div>
            <p className="text-slate-400">Ciclo</p>
            <p className="font-semibold text-slate-900">{cycleName}</p>
          </div>
          <div>
            <p className="text-slate-400">Escopo</p>
            <p className="font-semibold text-slate-900">
              {state.objectives.length} objetivo(s) · {totalActions} ação(ões)
            </p>
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-slate-400">Título & Objetivo de Carreira</p>
          <p className="text-base font-bold text-slate-900">{state.title}</p>
          <p className="mt-1 text-sm text-slate-600">{state.careerGoal}</p>
        </div>

        <div className="space-y-3">
          {state.objectives.map((obj, idx) => (
            <div key={obj.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-900">
                  {idx + 1}. {obj.title}
                </span>
                <span className="rounded-full bg-white px-2 py-0.5 text-slate-600">
                  {obj.competency} · {PRIORITY_LABELS[obj.priority]}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-600">Indicador: {obj.successIndicator}</p>
              <ul className="mt-2 space-y-1 text-xs text-slate-700">
                {obj.actions.map((act) => (
                  <li key={act.id}>
                    • [{DEVELOPMENT_MODEL_SHORT_LABELS[act.model702010]}] {act.title} (até{' '}
                    {act.dueDate})
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {state.supportCommitments.length > 0 ? (
          <div>
            <p className="text-xs font-semibold text-slate-500">
              Apoio solicitado ao avaliador ({state.supportCommitments.length})
            </p>
            <ul className="mt-1.5 space-y-1 text-xs text-slate-700">
              {state.supportCommitments.map((sup) => (
                <li key={sup.id}>
                  • <strong>{SUPPORT_CATEGORY_LABELS[sup.category]}:</strong> {sup.description}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <label className="flex items-center gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-sm font-medium text-indigo-950 cursor-pointer">
          <input
            type="checkbox"
            checked={submitAfterCreate}
            onChange={(e) => onToggleSubmit(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-indigo-600"
          />
          <span>Já enviar para validação / co-criação com o avaliador ao concluir</span>
        </label>
      </div>
    </div>
  );
}

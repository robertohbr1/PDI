import { TrendingUp } from 'lucide-react';
import type { EmployeeCompetencyEvolution } from '../../shared/growthTypes.js';
import { CategoryBadge } from './StatusBadge.js';

interface CompetencyHistorySectionProps {
  evolution: EmployeeCompetencyEvolution | null;
}

export function CompetencyHistorySection({
  evolution,
}: CompetencyHistorySectionProps) {
  if (!evolution || evolution.items.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-2 flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-indigo-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Evolução Longitudinal 180° por Ciclo
          </h2>
        </div>
        <p className="text-sm text-slate-500">
          Nenhum histórico por ciclo registrado ainda. Ao salvar avaliações 180°, os marcos passam a compor esta linha do tempo.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="mb-4 flex items-center gap-2">
        <TrendingUp className="h-5 w-5 text-indigo-600" />
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Evolução Longitudinal 180° por Ciclo
          </h2>
          <p className="text-xs text-slate-500">
            Comparativo ciclo a ciclo do nível efetivo (calibração do gestor sobre autoavaliação).
          </p>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {evolution.items.map((item) => {
          const delta = item.deltaFromFirst ?? 0;
          const deltaBadge =
            delta > 0
              ? 'bg-emerald-100 text-emerald-800'
              : delta < 0
                ? 'bg-rose-100 text-rose-800'
                : 'bg-slate-100 text-slate-700';

          return (
            <div
              key={item.competencyId}
              className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {item.competencyName}
                  </p>
                  <div className="mt-1">
                    <CategoryBadge category={item.category} />
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${deltaBadge}`}
                >
                  {delta > 0 ? `+${delta}` : delta === 0 ? 'Estável (0)' : delta}
                </span>
              </div>

              <div className="mt-3 space-y-2">
                {item.snapshots.map((snap) => {
                  const pct =
                    snap.effectiveLevel !== null
                      ? Math.round((snap.effectiveLevel / 5) * 100)
                      : 0;
                  return (
                    <div key={snap.cycleId} className="text-xs">
                      <div className="flex items-center justify-between text-slate-600">
                        <span className="truncate pr-2 font-medium">
                          {snap.cycleName}
                        </span>
                        <span className="shrink-0 font-semibold text-slate-900">
                          {snap.effectiveLevel !== null
                            ? `${snap.effectiveLevel}/5`
                            : '—'}
                          {item.expectedLevel ? ` (meta ${item.expectedLevel})` : ''}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                        <div
                          className="h-full rounded-full bg-indigo-600"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

import type {
  ActionStatusDistribution,
  DepartmentProgress,
  Model702010Breakdown,
} from '../../shared/types.js';

export function Model702010Chart({ breakdown }: { breakdown: Model702010Breakdown }) {
  const rows = [
    {
      label: '70% Prática / Experiência',
      bucket: breakdown.experience70,
      barClass: 'bg-indigo-600',
      badgeClass: 'text-indigo-700 bg-indigo-50',
    },
    {
      label: '20% Mentoria / Trocas',
      bucket: breakdown.social20,
      barClass: 'bg-teal-600',
      badgeClass: 'text-teal-700 bg-teal-50',
    },
    {
      label: '10% Cursos / Formal',
      bucket: breakdown.formal10,
      barClass: 'bg-amber-500',
      badgeClass: 'text-amber-800 bg-amber-50',
    },
  ];

  return (
    <div className="space-y-4">
      {rows.map((row) => (
        <div key={row.label} className="space-y-1.5">
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span className="font-medium text-slate-700">{row.label}</span>
            <div className="flex items-center gap-2">
              <span className="text-slate-500">
                {row.bucket.count} {row.bucket.count === 1 ? 'ação' : 'ações'}
              </span>
              <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${row.badgeClass}`}>
                {row.bucket.percent}% (meta {row.bucket.targetPercent}%)
              </span>
            </div>
          </div>
          <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-300 ${row.barClass}`}
              style={{ width: `${row.bucket.percent}%` }}
            />
            <div
              title={`Referência: ${row.bucket.targetPercent}%`}
              className="absolute inset-y-0 w-0.5 bg-slate-800/50"
              style={{ left: `${row.bucket.targetPercent}%` }}
            />
          </div>
        </div>
      ))}

      <p
        className={`rounded-xl border px-3 py-2 text-xs ${
          breakdown.isBalanced
            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
            : 'border-amber-200 bg-amber-50 text-amber-800'
        }`}
      >
        {breakdown.balanceNote}
      </p>
    </div>
  );
}

export function ActionStatusDonut({
  distribution,
}: {
  distribution: ActionStatusDistribution;
}) {
  const segments = [
    {
      label: 'Concluídas',
      count: distribution.completed,
      color: '#10b981',
      dotClass: 'bg-emerald-500',
    },
    {
      label: 'Em andamento',
      count: distribution.inProgress,
      color: '#3b82f6',
      dotClass: 'bg-blue-500',
    },
    {
      label: 'Não iniciadas',
      count: distribution.notStarted,
      color: '#94a3b8',
      dotClass: 'bg-slate-400',
    },
    {
      label: 'Bloqueadas',
      count: distribution.blocked,
      color: '#f43f5e',
      dotClass: 'bg-rose-500',
    },
  ];

  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offsetAccumulator = 0;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row">
      <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="#f1f5f9"
            strokeWidth="18"
          />
          {distribution.total > 0
            ? segments.map((seg) => {
                if (seg.count === 0) {
                  return null;
                }
                const length = (seg.count / distribution.total) * circumference;
                const dashArray = `${length} ${circumference - length}`;
                const dashOffset = -offsetAccumulator;
                offsetAccumulator += length;
                return (
                  <circle
                    key={seg.label}
                    cx="70"
                    cy="70"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="18"
                    strokeDasharray={dashArray}
                    strokeDashoffset={dashOffset}
                  />
                );
              })
            : null}
        </svg>
        <div className="absolute text-center">
          <p className="text-2xl font-bold text-slate-900">{distribution.total}</p>
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
            Ações
          </p>
        </div>
      </div>

      <div className="w-full space-y-2.5">
        {segments.map((seg) => {
          const pct =
            distribution.total === 0
              ? 0
              : Math.round((seg.count / distribution.total) * 100);
          return (
            <div
              key={seg.label}
              className="flex items-center justify-between text-sm text-slate-700"
            >
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${seg.dotClass}`} />
                <span>{seg.label}</span>
              </div>
              <span className="font-semibold text-slate-900">
                {seg.count} <span className="text-xs font-normal text-slate-500">({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DepartmentProgressChart({
  departments,
}: {
  departments: DepartmentProgress[];
}) {
  if (departments.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-slate-500">
        Nenhum departamento com PDIs nos filtros atuais.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {departments.map((dept) => (
        <div key={dept.department} className="space-y-1.5">
          <div className="flex items-center justify-between text-sm">
            <div>
              <span className="font-medium text-slate-800">{dept.department}</span>
              <span className="ml-2 text-xs text-slate-500">
                ({dept.pdiCount} {dept.pdiCount === 1 ? 'PDI' : 'PDIs'})
              </span>
            </div>
            <div className="flex items-center gap-2">
              {dept.overdueActions > 0 ? (
                <span className="rounded-md bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">
                  {dept.overdueActions} em atraso
                </span>
              ) : null}
              <span className="font-semibold text-slate-900">{dept.averageProgress}%</span>
            </div>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-indigo-600 transition-all duration-300"
              style={{ width: `${dept.averageProgress}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

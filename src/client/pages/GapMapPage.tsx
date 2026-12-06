import { useCallback, useEffect, useState } from 'react';
import { Grid3X3 } from 'lucide-react';
import type { DepartmentGapSummary } from '../../shared/catalogTypes.js';
import { ApiError } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';
import { CategoryBadge } from '../components/StatusBadge.js';

function gapToneClass(gap: number): string {
  if (gap >= 1.5) return 'bg-rose-100 text-rose-900 border-rose-200';
  if (gap >= 0.7) return 'bg-amber-100 text-amber-900 border-amber-200';
  return 'bg-emerald-100 text-emerald-900 border-emerald-200';
}

export function GapMapPage() {
  const [departments, setDepartments] = useState<DepartmentGapSummary[]>([]);
  const [selectedDept, setSelectedDept] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadGaps = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await v2Client.getDepartmentGapMap(selectedDept || undefined);
      setDepartments(list);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar mapa de lacunas.',
      );
    } finally {
      setLoading(false);
    }
  }, [selectedDept]);

  useEffect(() => {
    void loadGaps();
  }, [loadGaps]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Mapa de Lacunas de Competências
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Consolidado por área comparando o nível esperado pelos cargos com as avaliações dos colaboradores.
          </p>
        </div>

        <select
          value={selectedDept}
          onChange={(e) => setSelectedDept(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
        >
          <option value="">Todas as áreas</option>
          {departments.map((d) => (
            <option key={d.department} value={d.department}>
              {d.department}
            </option>
          ))}
        </select>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : departments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Grid3X3 className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm text-slate-500">
            Nenhum dado de lacuna encontrado. Vincule cargos e avaliações aos colaboradores.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {departments.map((dept) => (
            <div
              key={dept.department}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {dept.department}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {dept.employeeCount} colaborador(es) avaliado(s)
                  </p>
                </div>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-bold ${gapToneClass(dept.averageGap)}`}
                >
                  Gap médio: {dept.averageGap}
                </span>
              </div>

              <div className="space-y-2.5">
                {dept.competencies.map((cell) => (
                  <div
                    key={cell.competencyId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {cell.competencyName}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-slate-500">
                        <CategoryBadge category={cell.category} />
                        <span>
                          Esperado {cell.averageExpected} · Atual {cell.averageEffective}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`rounded-lg border px-2.5 py-1 font-bold ${gapToneClass(cell.averageGap)}`}
                    >
                      Gap {cell.averageGap}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

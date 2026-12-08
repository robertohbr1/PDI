import { Award, BarChart3, MessageSquareHeart, Target } from 'lucide-react';
import type { EmployeeGapProfile, PerformanceReview } from '../../../shared/catalogTypes.js';
import type { ContinuousFeedback } from '../../../shared/feedbackTypes.js';

interface Props {
  gapProfile: EmployeeGapProfile | null;
  feedbacks: ContinuousFeedback[];
  releasedReview: PerformanceReview | null;
  loading: boolean;
}

export function WizardDiagnosticStep({
  gapProfile,
  feedbacks,
  releasedReview,
  loading,
}: Props) {
  if (loading) {
    return <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-slate-50" />;
  }

  const topGaps = (gapProfile?.items ?? [])
    .filter((i) => (i.gap ?? 0) > 0)
    .sort((a, b) => (b.gap ?? 0) - (a.gap ?? 0))
    .slice(0, 6);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
        <p className="font-semibold text-slate-900">
          Passo 2 — Autodiagnóstico Consolidado (180°)
        </p>
        <p className="mt-1 text-xs text-slate-600">
          Revise suas lacunas de competência do cargo, feedbacks 180° recebidos e resultado de
          desempenho liberado para escolher onde focar neste ciclo.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Competências com Gap */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Target className="h-4 w-4 text-indigo-600" />
            <span>Lacunas 180° ({gapProfile?.positionName ?? 'Cargo atual'})</span>
          </div>
          {topGaps.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              Nenhuma lacuna aberta na matriz atual ou cargo ainda não vinculado.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {topGaps.map((item) => (
                <li
                  key={item.competencyId}
                  className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-800">{item.competencyName}</p>
                    <p className="text-[11px] text-slate-500">
                      Auto: {item.selfLevel ?? '—'} · Gestor: {item.managerLevel ?? '—'} ·
                      Esperado: {item.expectedLevel ?? '—'}
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                    Gap {item.gap}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Feedbacks 180 recentes */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <MessageSquareHeart className="h-4 w-4 text-rose-600" />
            <span>Feedbacks 180° ({feedbacks.length})</span>
          </div>
          {feedbacks.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              Nenhum feedback 180° compartilhado encontrado para este colaborador.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {feedbacks.slice(0, 4).map((fb) => (
                <li key={fb.id} className="rounded-xl bg-slate-50 p-2.5 text-xs">
                  <div className="flex items-center justify-between font-semibold text-slate-800">
                    <span>{fb.competencyName ?? 'Desenvolvimento Geral'}</span>
                    <span className="text-[11px] text-slate-500">{fb.authorName}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-slate-600">
                    {fb.feedforward || fb.impact || fb.behavior}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* 9-Box Liberado */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <BarChart3 className="h-4 w-4 text-emerald-600" />
            <span>Desempenho & 9-Box Liberado</span>
          </div>
          {releasedReview ? (
            <div className="mt-3 space-y-2 text-xs">
              <div className="rounded-xl bg-emerald-50 p-3 text-emerald-900">
                <p className="font-semibold flex items-center gap-1.5">
                  <Award className="h-4 w-4" />
                  {releasedReview.quadrant.label}
                </p>
                <p className="mt-1 text-emerald-800">
                  Desempenho: {releasedReview.performance}/3 · Potencial: {releasedReview.potential}/3
                </p>
              </div>
              {releasedReview.notes ? (
                <p className="rounded-xl bg-slate-50 p-2.5 text-slate-600">{releasedReview.notes}</p>
              ) : null}
            </div>
          ) : (
            <p className="mt-3 text-xs text-slate-500">
              Nenhuma avaliação 9-Box liberada ao colaborador ainda.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

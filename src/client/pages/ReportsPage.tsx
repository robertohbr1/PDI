import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import type { ExecutiveReportData } from '../../shared/engagementTypes.js';
import type { EmployeeDrivenAnalytics } from '../../shared/journeyTypes.js';
import type { Cycle } from '../../shared/types.js';
import { ApiError, apiClient } from '../api/client.js';
import { journeyClient } from '../api/journeyClient.js';
import { formatCurrencyBr, v2Client } from '../api/v2Client.js';

export function ReportsPage() {
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState<number | undefined>(
    undefined,
  );
  const [report, setReport] = useState<ExecutiveReportData | null>(null);
  const [autoralAnalytics, setAutoralAnalytics] = useState<EmployeeDrivenAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [cycleList, rep, autoral] = await Promise.all([
        apiClient.listCycles(),
        v2Client.getExecutiveReport(selectedCycleId),
        journeyClient.getEmployeeDrivenAnalytics(selectedCycleId),
      ]);
      setCycles(cycleList);
      setReport(rep);
      setAutoralAnalytics(autoral);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao gerar relatório executivo.',
      );
    } finally {
      setLoading(false);
    }
  }, [selectedCycleId]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Relatórios Executivos de RH & Diretoria
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Adesão aos PDIs, pactuação, evolução entre ciclos, lacunas prioritárias e orçamento.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedCycleId ?? ''}
            onChange={(e) =>
              setSelectedCycleId(e.target.value ? Number(e.target.value) : undefined)
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Ciclo ativo padrão</option>
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <a
            href={v2Client.getExecutiveReportCsvUrl(selectedCycleId)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            <span>Exportar CSV</span>
          </a>
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {loading && !report ? (
        <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : report ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-medium text-slate-500">Adesão ao Ciclo</p>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {report.adherencePercent}%
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {report.employeesWithPdi} de {report.totalActiveEmployees} colaboradores com PDI
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-medium text-slate-500">PDIs Pactuados</p>
              <p className="mt-2 text-3xl font-bold text-indigo-700">
                {report.agreedPercent}%
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {report.agreedPdis} de {report.totalPdis} aprovados pelo gestor
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-medium text-slate-500">
                Tempo Médio até Aprovação
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-900">
                {report.averageApprovalDays !== null
                  ? `${report.averageApprovalDays}d`
                  : '—'}
              </p>
              <p className="mt-1 text-xs text-slate-500">{report.cycleName}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <p className="text-xs font-medium text-slate-500">
                Principais Lacunas Mapeadas
              </p>
              <p className="mt-2 text-3xl font-bold text-amber-700">
                {report.topSkillGaps.filter((g) => g.averageGap > 0).length}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Competências com gap médio &gt; 0
              </p>
            </div>
          </div>

          {/* Adesão por departamento */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="mb-4 text-base font-semibold text-slate-900">
              Adesão, Pactuação e 70-20-10 por Departamento ({report.cycleName})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <th className="pb-3 pr-4">Departamento</th>
                    <th className="pb-3 pr-4">Adesão</th>
                    <th className="pb-3 pr-4">% Pactuados</th>
                    <th className="pb-3 pr-4">Progresso Médio</th>
                    <th className="pb-3">Distribuição 70 / 20 / 10</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.departmentAdherence.map((row) => (
                    <tr key={row.department}>
                      <td className="py-3 pr-4 font-semibold text-slate-900">
                        {row.department}
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-700">
                        {row.adherencePercent}% ({row.employeesWithPdi}/{row.activeEmployees})
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-700">
                        {row.agreedPercent}% ({row.agreedPdis})
                      </td>
                      <td className="py-3 pr-4 font-semibold text-indigo-700">
                        {row.averageProgress}%
                      </td>
                      <td className="py-3 text-xs text-slate-600">
                        {row.model702010.experience70.percent}% /{' '}
                        {row.model702010.social20.percent}% /{' '}
                        {row.model702010.formal10.percent}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Evolução entre ciclos */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="mb-4 text-base font-semibold text-slate-900">
                Evolução Histórica entre Ciclos
              </h2>
              <div className="space-y-3">
                {report.cycleEvolution.map((c) => (
                  <div
                    key={c.cycleId}
                    className="rounded-xl border border-slate-200 p-3.5 text-xs"
                  >
                    <div className="flex justify-between font-semibold text-slate-900">
                      <span>{c.cycleName}</span>
                      <span>{c.averageProgress}% médio</span>
                    </div>
                    <p className="mt-1 text-slate-500">
                      {c.pdiCount} PDI(s) · {c.agreedCount} pactuado(s) ·{' '}
                      {c.completedCount} concluído(s)
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Orçamento & Top Gaps */}
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h2 className="mb-4 text-base font-semibold text-slate-900">
                  Top Lacunas de Competência da Empresa
                </h2>
                <div className="space-y-2.5">
                  {report.topSkillGaps.map((g) => (
                    <div
                      key={g.competencyId}
                      className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-semibold text-slate-900">
                        {g.competencyName}
                      </span>
                      <span className="rounded-md bg-amber-50 px-2 py-0.5 font-bold text-amber-800">
                        Gap médio: {g.averageGap}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <h2 className="mb-4 text-base font-semibold text-slate-900">
                  Resumo Orçamentário ({report.cycleName})
                </h2>
                <div className="space-y-2">
                  {report.budgetSummary.map((b) => (
                    <div
                      key={b.department}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-semibold text-slate-900">
                        {b.department}
                      </span>
                      <span className="text-slate-600">
                        Orçado: {formatCurrencyBr(b.allocatedAmount)} · Saldo:{' '}
                        <strong>{formatCurrencyBr(b.remainingAmount)}</strong>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {autoralAnalytics ? (
            <div className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-xs space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  People Analytics — Protagonismo & PDI Autoral ({autoralAnalytics.cycleName})
                </h2>
                <p className="text-xs text-slate-500">
                  Acompanhamento de planos iniciados pelo avaliado, adoção de pulso/1:1/diário e
                  correlação com retenção e desempenho.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs">
                <div className="rounded-xl bg-indigo-50 p-3">
                  <p className="text-indigo-700">Criados pelo Avaliado</p>
                  <p className="mt-1 text-xl font-bold text-indigo-950">
                    {autoralAnalytics.employeeCreatedPercent}%
                  </p>
                  <p className="text-[11px] text-indigo-700">
                    {autoralAnalytics.employeeCreatedPdis}/{autoralAnalytics.totalPdis} PDIs
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-slate-500">Conclusão de Ações</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    {autoralAnalytics.actionCompletionRatePercent}%
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-slate-500">Adoção Pulso Semanal</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    {autoralAnalytics.pulseAdoptionPercent}%
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-slate-500">Adoção 1:1 Colaborativo</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    {autoralAnalytics.oneOnOneAdoptionPercent}%
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-slate-500">Backlog Convertido</p>
                  <p className="mt-1 text-xl font-bold text-slate-900">
                    {autoralAnalytics.backlogConvertedPercent}%
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {autoralAnalytics.reflectionCount} reflexão(ões) no diário
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3">Departamento</th>
                      <th className="py-2 pr-3">PDIs</th>
                      <th className="py-2 pr-3">% Autoral</th>
                      <th className="py-2 pr-3">Progresso Médio</th>
                      <th className="py-2 pr-3">Risco Retenção Alto</th>
                      <th className="py-2">Alta Perf./Potencial (9-Box)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {autoralAnalytics.departmentCorrelation.map((row) => (
                      <tr key={row.department}>
                        <td className="py-2 pr-3 font-semibold text-slate-900">{row.department}</td>
                        <td className="py-2 pr-3">{row.totalPdis}</td>
                        <td className="py-2 pr-3 font-semibold text-indigo-700">
                          {row.employeeCreatedPercent}%
                        </td>
                        <td className="py-2 pr-3">{row.averageProgress}%</td>
                        <td className="py-2 pr-3 text-rose-700">{row.highRetentionRiskCount}</td>
                        <td className="py-2 text-emerald-700">{row.releasedHighPerformersCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

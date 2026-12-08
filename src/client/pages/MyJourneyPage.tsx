import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BookOpenCheck,
  Calendar,
  Compass,
  Handshake,
  ListChecks,
  MessageSquareHeart,
  Sparkles,
} from 'lucide-react';
import {
  SUPPORT_STATUS_LABELS,
  type EmployeeJourneyOverview,
} from '../../shared/journeyTypes.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import { ApiError, formatDateBr } from '../api/client.js';
import { journeyClient } from '../api/journeyClient.js';
import { PdiStatusBadge } from '../components/StatusBadge.js';
import { usePersona } from '../context/PersonaContext.js';

export function MyJourneyPage() {
  const { persona, employees } = usePersona();
  const employeeId = persona.employeeId ?? employees[0]?.id;

  const [overview, setOverview] = useState<EmployeeJourneyOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Pulso rápido de 1 minuto
  const [moodScore, setMoodScore] = useState(4);
  const [confidenceScore, setConfidenceScore] = useState(4);
  const [progressNote, setProgressNote] = useState('');
  const [blockers, setBlockers] = useState('');
  const [pulseFeedback, setPulseFeedback] = useState<string | null>(null);
  const [savingPulse, setSavingPulse] = useState(false);

  const loadJourney = useCallback(async () => {
    if (!employeeId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await journeyClient.getEmployeeJourney(employeeId);
      setOverview(data);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Não foi possível carregar sua jornada de desenvolvimento.',
      );
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => {
    void loadJourney();
  }, [loadJourney]);

  async function handleQuickPulse(e: FormEvent) {
    e.preventDefault();
    if (!employeeId || progressNote.trim().length < 3) return;
    setSavingPulse(true);
    setPulseFeedback(null);
    try {
      const res = await journeyClient.createPulse({
        employeeId,
        pdiId: overview?.primaryPdi?.id ?? null,
        weekStart: getTodayIsoDate(),
        moodScore,
        confidenceScore,
        progressNote,
        blockers,
        helpNeeded: '',
      });
      setProgressNote('');
      setBlockers('');
      setPulseFeedback(
        res.alertTriggered
          ? 'Pulso registrado! Um alerta de apoio foi enviado ao seu avaliador.'
          : 'Pulso semanal registrado com sucesso.',
      );
      await loadJourney();
    } catch (error) {
      setPulseFeedback(
        error instanceof ApiError ? error.message : 'Erro ao registrar pulso semanal.',
      );
    } finally {
      setSavingPulse(false);
    }
  }

  if (loading && !overview) {
    return <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl bg-gradient-to-r from-indigo-600 to-violet-600 p-6 text-white shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-100">
            Protagonismo do Avaliado · {overview?.activeCycleName ?? 'Ciclo Vigente'}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">
            Olá, {overview?.employeeName ?? persona.actorName}
          </h1>
          <p className="mt-1 text-sm text-indigo-100">
            Seu espaço para planejar seu PDI, transformar feedbacks 180° em metas e conduzir seus
            1:1s.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link
            to="/pdis/novo-wizard"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 shadow-xs hover:bg-indigo-50"
          >
            <Sparkles className="h-4 w-4" />
            <span>Criar meu PDI (Wizard)</span>
          </Link>
          <Link
            to="/oportunidades"
            className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
          >
            <Compass className="h-4 w-4" />
            <span>Explorar 70%</span>
          </Link>
        </div>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {overview ? (
        <>
          {/* Nudges Acionáveis */}
          {overview.nudges.length > 0 ? (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {overview.nudges.slice(0, 6).map((nudge) => (
                <Link
                  key={nudge.id}
                  to={nudge.ctaPath}
                  className={`group flex flex-col justify-between rounded-2xl border p-4 transition hover:shadow-sm ${
                    nudge.severity === 'high'
                      ? 'border-amber-200 bg-amber-50/70'
                      : nudge.severity === 'medium'
                        ? 'border-indigo-100 bg-white'
                        : 'border-slate-200 bg-white'
                  }`}
                >
                  <div>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        nudge.severity === 'high'
                          ? 'bg-amber-200/80 text-amber-900'
                          : nudge.severity === 'medium'
                            ? 'bg-indigo-100 text-indigo-800'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {nudge.severity === 'high'
                        ? 'Prioritário'
                        : nudge.severity === 'medium'
                          ? 'Próximo passo'
                          : 'Sugestão'}
                    </span>
                    <h3 className="mt-2 text-sm font-bold text-slate-900">{nudge.title}</h3>
                    <p className="mt-1 text-xs text-slate-600">{nudge.description}</p>
                  </div>
                  <div className="mt-3 flex items-center gap-1 text-xs font-semibold text-indigo-600 group-hover:gap-2">
                    <span>{nudge.ctaLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </div>
                </Link>
              ))}
            </div>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-3">
            {/* PDI Principal + Acordo de Apoio */}
            <div className="space-y-4 lg:col-span-2">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900">Meu PDI Atual</h2>
                  {overview.primaryPdi ? <PdiStatusBadge status={overview.primaryPdi.status} /> : null}
                </div>

                {overview.primaryPdi ? (
                  <div className="mt-3 space-y-3">
                    <div>
                      <Link
                        to={`/pdis/${overview.primaryPdi.id}`}
                        className="text-lg font-bold text-indigo-700 hover:underline"
                      >
                        {overview.primaryPdi.title}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {overview.primaryPdi.careerGoal}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-indigo-600"
                          style={{ width: `${overview.primaryPdi.progress}%` }}
                        />
                      </div>
                      <span className="text-xs font-bold text-slate-700">
                        {overview.primaryPdi.progress}%
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center text-xs">
                      <div className="rounded-xl bg-slate-50 p-2">
                        <p className="text-slate-500">Concluídas</p>
                        <p className="text-sm font-bold text-slate-900">
                          {overview.primaryPdi.completedActions}/{overview.primaryPdi.totalActions}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2">
                        <p className="text-slate-500">Atrasadas</p>
                        <p className="text-sm font-bold text-rose-600">
                          {overview.primaryPdi.overdueActions}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2">
                        <p className="text-slate-500">70-20-10</p>
                        <p className="text-sm font-bold text-slate-900">
                          {overview.primaryPdi.model702010.experience70.percent}/
                          {overview.primaryPdi.model702010.social20.percent}/
                          {overview.primaryPdi.model702010.formal10.percent}
                        </p>
                      </div>
                    </div>

                    {overview.openSupportCommitments.length > 0 ? (
                      <div className="border-t border-slate-100 pt-3">
                        <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                          <Handshake className="h-3.5 w-3.5 text-indigo-600" />
                          <span>Acordos de Apoio do Avaliador ({overview.managerName})</span>
                        </p>
                        <ul className="mt-2 space-y-1.5 text-xs">
                          {overview.openSupportCommitments.slice(0, 3).map((sup) => (
                            <li
                              key={sup.id}
                              className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5"
                            >
                              <span className="text-slate-700">{sup.description}</span>
                              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                                {SUPPORT_STATUS_LABELS[sup.status]}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="mt-3 rounded-xl border border-dashed border-slate-300 p-5 text-center text-sm text-slate-500">
                    Você ainda não possui PDI no ciclo vigente.
                    <div className="mt-3">
                      <Link
                        to="/pdis/novo-wizard"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Iniciar Wizard do meu PDI</span>
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {/* Backlog + Feedbacks Pendentes + Próximos 1:1 */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <ListChecks className="h-4 w-4 text-indigo-600" />
                      <span>Backlog ({overview.openBacklogItems.length})</span>
                    </h3>
                    <Link to="/estrategia-feedback" className="text-xs font-medium text-indigo-600">
                      + Feedbacks
                    </Link>
                  </div>
                  {overview.openBacklogItems.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500">
                      Salve feedbacks 180° ou reflexões para montar seu próximo PDI.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2 text-xs">
                      {overview.openBacklogItems.slice(0, 4).map((item) => (
                        <li key={item.id} className="rounded-xl bg-slate-50 p-2.5">
                          <p className="font-semibold text-slate-800">{item.title}</p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {item.competencyName ?? 'Tema Geral'}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <Calendar className="h-4 w-4 text-emerald-600" />
                      <span>Próximos 1:1 ({overview.upcomingOneOnOnes.length})</span>
                    </h3>
                    <Link to="/1-on-1" className="text-xs font-medium text-indigo-600">
                      Abrir 1:1
                    </Link>
                  </div>
                  {overview.upcomingOneOnOnes.length === 0 ? (
                    <p className="mt-3 text-xs text-slate-500">
                      Nenhum 1:1 agendado. Proponha sua pauta na página de 1:1.
                    </p>
                  ) : (
                    <ul className="mt-3 space-y-2 text-xs">
                      {overview.upcomingOneOnOnes.slice(0, 3).map((m) => (
                        <li key={m.id} className="rounded-xl bg-slate-50 p-2.5">
                          <p className="font-semibold text-slate-800">
                            Com {m.managerName} · {m.scheduledAt.replace('T', ' ')}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            {m.agendaItems.length} tópico(s) na pauta
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>

            {/* Coluna Direita: Pulso Semanal Rápido + Feedbacks Pendentes + Reflexões */}
            <div className="space-y-4">
              <form
                onSubmit={(e) => void handleQuickPulse(e)}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <Activity className="h-4 w-4 text-indigo-600" />
                    <span>Pulso Semanal (1 min)</span>
                  </h3>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      overview.pulseTrend.status === 'healthy'
                        ? 'bg-emerald-100 text-emerald-800'
                        : overview.pulseTrend.status === 'attention'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {overview.pulseTrend.status === 'healthy'
                      ? 'Ritmo saudável'
                      : overview.pulseTrend.status === 'attention'
                        ? 'Atenção'
                        : 'Alerta'}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="mb-1 block font-medium text-slate-600">Energia (1-5)</label>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={moodScore}
                      onChange={(e) => setMoodScore(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-600">Confiança (1-5)</label>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={confidenceScore}
                      onChange={(e) => setConfidenceScore(Number(e.target.value))}
                      className="w-full rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <textarea
                  rows={2}
                  required
                  value={progressNote}
                  onChange={(e) => setProgressNote(e.target.value)}
                  placeholder="O que avançou nesta semana no seu PDI?"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={blockers}
                  onChange={(e) => setBlockers(e.target.value)}
                  placeholder="Algum bloqueio ou ajuda necessária? (opcional)"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />

                {pulseFeedback ? (
                  <p className="text-xs font-medium text-indigo-700">{pulseFeedback}</p>
                ) : null}

                <button
                  type="submit"
                  disabled={savingPulse}
                  className="w-full rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {savingPulse ? 'Registrando...' : 'Registrar Pulso da Semana'}
                </button>
              </form>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <MessageSquareHeart className="h-4 w-4 text-rose-600" />
                    <span>Feedbacks 180° Pendentes ({overview.pendingFeedbacks.length})</span>
                  </h3>
                  <Link to="/estrategia-feedback" className="text-xs font-medium text-indigo-600">
                    Responder
                  </Link>
                </div>
                {overview.pendingFeedbacks.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">Todos os feedbacks recebidos foram lidos.</p>
                ) : (
                  <ul className="mt-2 space-y-2 text-xs">
                    {overview.pendingFeedbacks.slice(0, 3).map((fb) => (
                      <li key={fb.id} className="rounded-xl bg-slate-50 p-2.5">
                        <p className="font-semibold text-slate-800">
                          De {fb.authorName} · {fb.competencyName ?? 'Geral'}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-slate-600">{fb.behavior}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <BookOpenCheck className="h-4 w-4 text-violet-600" />
                    <span>Diário & Brag Doc</span>
                  </h3>
                  <Link to="/diario-pulso" className="text-xs font-medium text-indigo-600">
                    Ver tudo
                  </Link>
                </div>
                {overview.recentReflections.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    Registre seus aprendizados e conquistas para usar na avaliação.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2 text-xs">
                    {overview.recentReflections.slice(0, 3).map((ref) => (
                      <li key={ref.id} className="rounded-xl bg-slate-50 p-2.5">
                        <p className="font-semibold text-slate-800">{ref.title}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {formatDateBr(ref.entryDate)} ·{' '}
                          {ref.entryType === 'brag_achievement' ? 'Conquista' : 'Aprendizado'}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

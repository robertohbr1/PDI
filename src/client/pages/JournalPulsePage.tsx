import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Activity, Award, BookOpenCheck, Copy, Plus, Trash2 } from 'lucide-react';
import {
  REFLECTION_ENTRY_TYPE_LABELS,
  type PulseCheckin,
  type ReflectionEntry,
  type ReflectionEntryType,
} from '../../shared/journeyTypes.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import { analyzePulseTrend } from '../../shared/pulseRules.js';
import type { Cycle, PdiSummary } from '../../shared/types.js';
import { ApiError, apiClient, formatDateBr } from '../api/client.js';
import { journeyClient } from '../api/journeyClient.js';
import { usePersona } from '../context/PersonaContext.js';

export function JournalPulsePage() {
  const { persona, employees } = usePersona();
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number>(
    persona.employeeId ?? employees[0]?.id ?? 0,
  );
  const [tab, setTab] = useState<'journal' | 'brag' | 'pulse'>('journal');
  const [reflections, setReflections] = useState<ReflectionEntry[]>([]);
  const [pulses, setPulses] = useState<PulseCheckin[]>([]);
  const [cycles, setCycles] = useState<Cycle[]>([]);
  const [pdis, setPdis] = useState<PdiSummary[]>([]);
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form reflexão / brag
  const [title, setTitle] = useState('');
  const [whatLearned, setWhatLearned] = useState('');
  const [howApplied, setHowApplied] = useState('');
  const [impactSummary, setImpactSummary] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [cycleId, setCycleId] = useState<number | null>(null);

  // Form pulso
  const [moodScore, setMoodScore] = useState(4);
  const [confidenceScore, setConfidenceScore] = useState(4);
  const [progressNote, setProgressNote] = useState('');
  const [blockers, setBlockers] = useState('');
  const [helpNeeded, setHelpNeeded] = useState('');

  useEffect(() => {
    if (persona.role === 'employee' && persona.employeeId) {
      setSelectedEmployeeId(persona.employeeId);
    } else if (!selectedEmployeeId && employees[0]) {
      setSelectedEmployeeId(employees[0].id);
    }
  }, [persona.role, persona.employeeId, employees, selectedEmployeeId]);

  const loadData = useCallback(async () => {
    if (!selectedEmployeeId) return;
    setErrorMsg(null);
    try {
      const [refs, pls, cyc, pdiList] = await Promise.all([
        journeyClient.listReflections({ employeeId: selectedEmployeeId }),
        journeyClient.listPulses(selectedEmployeeId),
        apiClient.listCycles(),
        apiClient.listPdis({ employeeId: selectedEmployeeId }),
      ]);
      setReflections(refs);
      setPulses(pls);
      setCycles(cyc);
      setPdis(pdiList);
      setCycleId(cyc.find((c) => c.status === 'active')?.id ?? null);
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'Erro ao carregar diário e pulso.');
    }
  }, [selectedEmployeeId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleAddReflection(e: FormEvent, entryType: ReflectionEntryType) {
    e.preventDefault();
    if (!selectedEmployeeId || title.trim().length < 3 || whatLearned.trim().length < 5) return;
    await journeyClient.createReflection({
      employeeId: selectedEmployeeId,
      cycleId,
      pdiActionId: null,
      entryType,
      title,
      whatLearned,
      howApplied,
      impactSummary,
      tags: tagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      entryDate: getTodayIsoDate(),
    });
    setTitle('');
    setWhatLearned('');
    setHowApplied('');
    setImpactSummary('');
    setTagsRaw('');
    await loadData();
  }

  async function handleAddPulse(e: FormEvent) {
    e.preventDefault();
    if (!selectedEmployeeId || progressNote.trim().length < 3) return;
    await journeyClient.createPulse({
      employeeId: selectedEmployeeId,
      pdiId: pdis[0]?.id ?? null,
      weekStart: getTodayIsoDate(),
      moodScore,
      confidenceScore,
      progressNote,
      blockers,
      helpNeeded,
    });
    setProgressNote('');
    setBlockers('');
    setHelpNeeded('');
    await loadData();
  }

  async function handleCopyBragSummary() {
    const brags = reflections.filter((r) => r.entryType === 'brag_achievement');
    const text = brags
      .map(
        (b) =>
          `- [${formatDateBr(b.entryDate)}] ${b.title}\n  Aprendizado/Ação: ${b.whatLearned}\n  Impacto: ${b.impactSummary || b.howApplied}`,
      )
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text || 'Sem conquistas registradas ainda.');
      setCopiedMsg('Brag Document copiado para a área de transferência!');
    } catch {
      setCopiedMsg('Resumo pronto para seleção manual.');
    }
  }

  const trend = analyzePulseTrend(pulses);
  const filteredReflections = reflections.filter((r) =>
    tab === 'brag' ? r.entryType === 'brag_achievement' : r.entryType === 'learning_reflection',
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Diário de Aprendizagem, Brag Document & Pulso Semanal
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Registre reflexões pós-ação, consolide suas conquistas para ciclos de avaliação e
            mantenha seu pulso semanal em dia.
          </p>
        </div>

        {persona.role !== 'employee' ? (
          <select
            value={selectedEmployeeId}
            onChange={(e) => setSelectedEmployeeId(Number(e.target.value))}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.name} ({emp.department})
              </option>
            ))}
          </select>
        ) : null}
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['journal', 'Diário de Aprendizagem', BookOpenCheck],
            ['brag', 'Brag Document (Conquistas)', Award],
            ['pulse', 'Pulso Semanal', Activity],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === key
                ? 'bg-indigo-600 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {tab === 'pulse' ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={(e) => void handleAddPulse(e)}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
          >
            <h2 className="text-base font-bold text-slate-900">Novo Pulso Semanal</h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Energia (1-5)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={moodScore}
                  onChange={(e) => setMoodScore(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Confiança (1-5)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={confidenceScore}
                  onChange={(e) => setConfidenceScore(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
            </div>
            <textarea
              rows={3}
              required
              value={progressNote}
              onChange={(e) => setProgressNote(e.target.value)}
              placeholder="Principais avanços desta semana..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={blockers}
              onChange={(e) => setBlockers(e.target.value)}
              placeholder="Bloqueios (opcional)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={helpNeeded}
              onChange={(e) => setHelpNeeded(e.target.value)}
              placeholder="Como seu avaliador pode ajudar? (opcional)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Registrar Pulso
            </button>
          </form>

          <div className="space-y-4 lg:col-span-2">
            <div
              className={`rounded-2xl border p-4 text-sm ${
                trend.status === 'healthy'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : trend.status === 'attention'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              <p className="font-bold">Tendência Atual: {trend.summary}</p>
              <p className="mt-1 text-xs">
                Média recente — Energia: {trend.averageMood ?? '—'}/5 · Confiança:{' '}
                {trend.averageConfidence ?? '—'}/5
              </p>
            </div>

            <div className="space-y-3">
              {pulses.map((p) => (
                <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">
                      Semana de {formatDateBr(p.weekStart)}
                    </span>
                    <span className="text-slate-600">
                      Energia: <strong>{p.moodScore}/5</strong> · Confiança:{' '}
                      <strong>{p.confidenceScore}/5</strong>
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-700">{p.progressNote}</p>
                  {p.blockers ? (
                    <p className="mt-1 text-rose-700">
                      <strong>Bloqueio:</strong> {p.blockers}
                    </p>
                  ) : null}
                  {p.helpNeeded ? (
                    <p className="mt-1 text-indigo-700">
                      <strong>Apoio solicitado:</strong> {p.helpNeeded}
                    </p>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={(e) =>
              void handleAddReflection(
                e,
                tab === 'brag' ? 'brag_achievement' : 'learning_reflection',
              )
            }
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
          >
            <h2 className="text-base font-bold text-slate-900">
              {tab === 'brag' ? 'Registrar Conquista (Brag Doc)' : 'Nova Reflexão Pós-Ação'}
            </h2>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                tab === 'brag'
                  ? 'Ex.: Migração sem downtime com redução de 40% em latência'
                  : 'Ex.: O que aprendi conduzindo o último RFC'
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={3}
              required
              value={whatLearned}
              onChange={(e) => setWhatLearned(e.target.value)}
              placeholder={
                tab === 'brag'
                  ? 'Contexto e o que você executou...'
                  : 'O que aprendi na prática?'
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={howApplied}
              onChange={(e) => setHowApplied(e.target.value)}
              placeholder="Como apliquei no trabalho real?"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={impactSummary}
              onChange={(e) => setImpactSummary(e.target.value)}
              placeholder="Impacto mensurável (métrica, cliente ou time)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={cycleId ?? ''}
                onChange={(e) => setCycleId(e.target.value ? Number(e.target.value) : null)}
                className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                <option value="">Sem ciclo específico</option>
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={tagsRaw}
                onChange={(e) => setTagsRaw(e.target.value)}
                placeholder="Tags (vírgula)"
                className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              <span>Salvar Registro</span>
            </button>
          </form>

          <div className="space-y-4 lg:col-span-2">
            {tab === 'brag' ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4 text-xs">
                <span className="font-medium text-indigo-950">
                  Exporte seu Brag Document formatado para sua autoavaliação ou comitê de carreira.
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyBragSummary()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-1.5 font-semibold text-white"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copiar resumo</span>
                </button>
              </div>
            ) : null}

            {copiedMsg ? (
              <p className="text-xs font-semibold text-emerald-700">{copiedMsg}</p>
            ) : null}

            {filteredReflections.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                Nenhum registro encontrado nesta aba.
              </div>
            ) : (
              filteredReflections.map((item) => (
                <div key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {REFLECTION_ENTRY_TYPE_LABELS[item.entryType]} · {formatDateBr(item.entryDate)}
                      </span>
                      <h3 className="mt-1.5 text-base font-bold text-slate-900">{item.title}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => void journeyClient.removeReflection(item.id).then(loadData)}
                      className="rounded-lg p-1.5 text-slate-400 hover:text-rose-600"
                      aria-label="Excluir registro"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="text-sm text-slate-700">{item.whatLearned}</p>
                  {item.howApplied ? (
                    <p className="text-xs text-slate-600">
                      <strong>Aplicação:</strong> {item.howApplied}
                    </p>
                  ) : null}
                  {item.impactSummary ? (
                    <p className="text-xs font-medium text-emerald-700">
                      <strong>Impacto:</strong> {item.impactSummary}
                    </p>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

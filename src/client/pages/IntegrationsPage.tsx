import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Bot, Plug, RefreshCw, Send } from 'lucide-react';
import {
  AI_FEATURE_LABELS,
  INTEGRATION_PROVIDER_LABELS,
  type AiInteractionLog,
  type IntegrationConfig,
  type IntegrationEventLog,
  type LmsSyncResult,
} from '../../shared/ecosystemTypes.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import { ApiError, formatDateBr } from '../api/client.js';
import { ecosystemClient } from '../api/ecosystemClient.js';

export function IntegrationsPage() {
  const [configs, setConfigs] = useState<IntegrationConfig[]>([]);
  const [events, setEvents] = useState<IntegrationEventLog[]>([]);
  const [aiLogs, setAiLogs] = useState<AiInteractionLog[]>([]);
  const [lmsPayload, setLmsPayload] = useState(
    JSON.stringify(
      [
        {
          employeeEmail: 'mariana.costa@empresa.com.br',
          trainingTitle: 'Arquitetura',
          completedAt: getTodayIsoDate(),
          certificateUrl: 'https://lms.empresa.com/cert/demo-01',
        },
      ],
      null,
      2,
    ),
  );
  const [lmsResult, setLmsResult] = useState<LmsSyncResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setErrorMsg(null);
    try {
      const [cfgs, evs, ai] = await Promise.all([
        ecosystemClient.listIntegrations(),
        ecosystemClient.listIntegrationEvents(25),
        ecosystemClient.listAiInteractions(25),
      ]);
      setConfigs(cfgs);
      setEvents(evs);
      setAiLogs(ai);
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'Erro ao carregar integrações.');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleLmsSync(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    try {
      const parsed = JSON.parse(lmsPayload) as Array<{
        employeeEmail: string;
        trainingTitle: string;
        completedAt: string;
        certificateUrl?: string;
      }>;
      const result = await ecosystemClient.syncLms({
        completions: parsed.map((item) => ({
          employeeEmail: item.employeeEmail,
          trainingTitle: item.trainingTitle,
          completedAt: item.completedAt,
          certificateUrl: item.certificateUrl ?? '',
        })),
      });
      setLmsResult(result);
      await loadData();
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'JSON inválido ou erro ao sincronizar conclusões do LMS.',
      );
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
          <Plug className="h-6 w-6 text-indigo-600" />
          <span>Integrações, LMS Sync & Governança de IA</span>
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Configure webhooks (Slack/Teams), sincronize conclusões de cursos (10%) e audite
          interações com mascaramento de PII do assistente de IA.
        </p>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {configs.map((cfg) => (
          <div key={cfg.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900">
                {INTEGRATION_PROVIDER_LABELS[cfg.provider]}
              </h2>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium">
                <input
                  type="checkbox"
                  checked={cfg.enabled}
                  onChange={(e) =>
                    void ecosystemClient
                      .updateIntegration(cfg.provider, { enabled: e.target.checked })
                      .then(loadData)
                  }
                />
                <span>{cfg.enabled ? 'Ativo' : 'Desativado'}</span>
              </label>
            </div>

            <div className="grid gap-2 sm:grid-cols-3 text-xs">
              <select
                value={cfg.mode}
                onChange={(e) =>
                  void ecosystemClient
                    .updateIntegration(cfg.provider, {
                      mode: e.target.value as 'simulated' | 'live',
                    })
                    .then(loadData)
                }
                className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5"
              >
                <option value="simulated">Modo Simulado</option>
                <option value="live">Modo Webhook Live</option>
              </select>
              <input
                type="text"
                defaultValue={cfg.webhookUrl}
                onBlur={(e) =>
                  void ecosystemClient
                    .updateIntegration(cfg.provider, { webhookUrl: e.target.value })
                    .then(loadData)
                }
                placeholder="https://hooks.slack.com/..."
                className="rounded-xl border border-slate-300 px-2.5 py-1.5 sm:col-span-2"
              />
            </div>

            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">
                Último teste:{' '}
                {cfg.lastTestedAt ? formatDateBr(cfg.lastTestedAt.slice(0, 10)) : 'Nunca'}
              </span>
              <button
                type="button"
                onClick={() => void ecosystemClient.testIntegration(cfg.provider).then(loadData)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1 font-semibold text-white"
              >
                <Send className="h-3 w-3" />
                <span>Testar disparo</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* LMS Sync */}
      <div className="grid gap-6 lg:grid-cols-2">
        <form
          onSubmit={(e) => void handleLmsSync(e)}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
        >
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <RefreshCw className="h-4 w-4 text-indigo-600" />
            <span>Sincronização LMS (Conclusão automática 10% Formal)</span>
          </h2>
          <textarea
            rows={7}
            value={lmsPayload}
            onChange={(e) => setLmsPayload(e.target.value)}
            className="w-full rounded-xl border border-slate-300 font-mono text-xs p-3"
          />
          <button
            type="submit"
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Processar Lote LMS
          </button>
          {lmsResult ? (
            <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900">
              Processados: {lmsResult.processed} · Ações 10% concluídas:{' '}
              {lmsResult.completedActions} · Evidências anexadas: {lmsResult.evidencesCreated}
            </div>
          ) : null}
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <h2 className="text-base font-bold text-slate-900">Eventos de Integração Recentes</h2>
          <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
            {events.map((ev) => (
              <div key={ev.id} className="rounded-xl border border-slate-200 p-2.5">
                <div className="flex items-center justify-between font-semibold">
                  <span>
                    {ev.provider.toUpperCase()} · {ev.eventType}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] ${
                      ev.status === 'delivered'
                        ? 'bg-emerald-100 text-emerald-800'
                        : ev.status === 'simulated'
                          ? 'bg-indigo-100 text-indigo-800'
                          : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {ev.status}
                  </span>
                </div>
                <p className="mt-1 text-slate-600">{ev.payloadPreview}</p>
                <p className="mt-0.5 text-slate-400">{ev.responseSummary}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Auditoria de IA */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
          <Bot className="h-4 w-4 text-violet-600" />
          <span>Auditoria do Assistente de IA & Proteção PII ({aiLogs.length})</span>
        </h2>
        {aiLogs.length === 0 ? (
          <p className="text-xs text-slate-500">
            Nenhuma interação registrada ainda. Utilize o refinamento SMART, resumo de feedbacks,
            reescrita de tom ou sugestão de pauta 1:1.
          </p>
        ) : (
          <div className="space-y-2 text-xs">
            {aiLogs.map((log) => (
              <div key={log.id} className="rounded-xl border border-slate-200 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">
                    {AI_FEATURE_LABELS[log.feature]} · por {log.actorName}
                  </span>
                  <span className="rounded-full bg-violet-100 px-2.5 py-0.5 font-semibold text-violet-800">
                    {log.provider} · {log.piiRedactionsCount} PII mascarado(s)
                  </span>
                </div>
                <p className="mt-1 text-slate-600">{log.responsePreview}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

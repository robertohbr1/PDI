import { useCallback, useEffect, useState } from 'react';
import { Mail, RefreshCw } from 'lucide-react';
import type { EmailOutboxItem } from '../../shared/engagementTypes.js';
import { ApiError, formatDateBr } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';

export function OutboxPage() {
  const [emails, setEmails] = useState<EmailOutboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [sweeping, setSweeping] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadOutbox = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      setEmails(await v2Client.listOutbox());
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Erro ao carregar caixa de saída simulada.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOutbox();
  }, [loadOutbox]);

  async function handleRunSweep() {
    setSweeping(true);
    try {
      await v2Client.runNotificationSweep();
      await loadOutbox();
    } finally {
      setSweeping(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Caixa de Saída de E-mails (Simulada)
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Registro dos e-mails que seriam disparados pelo servidor para eventos de workflow, prazos vencendo e check-ins pendentes.
          </p>
        </div>

        <button
          type="button"
          disabled={sweeping}
          onClick={() => void handleRunSweep()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${sweeping ? 'animate-spin' : ''}`} />
          <span>Executar Varredura de Prazos</span>
        </button>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      {loading ? (
        <div className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      ) : emails.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Mail className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm text-slate-500">
            Nenhum e-mail simulado gerado até o momento.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {emails.map((mail) => (
            <div
              key={mail.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900">{mail.subject}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Para: <strong>{mail.toName}</strong> &lt;{mail.toAddress}&gt;
                  </p>
                </div>
                <span className="text-xs text-slate-400">
                  {formatDateBr(mail.createdAt)}
                </span>
              </div>
              <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 font-sans text-xs text-slate-700">
                {mail.body}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

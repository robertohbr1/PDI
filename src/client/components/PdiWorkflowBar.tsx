import { useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  Send,
  Undo2,
} from 'lucide-react';
import {
  PDI_STATUS_LABELS,
  type PdiDetail,
} from '../../shared/types.js';
import { canTransitionPdi, validateBeforeSubmit } from '../../shared/workflow.js';
import { ApiError } from '../api/client.js';
import { v2Client } from '../api/v2Client.js';
import { usePersona } from '../context/PersonaContext.js';
import { Modal } from './Modal.js';
import { PdiStatusBadge } from './StatusBadge.js';

interface PdiWorkflowBarProps {
  pdi: PdiDetail;
  onUpdated: (updated: PdiDetail) => void;
}

export function PdiWorkflowBar({ pdi, onUpdated }: PdiWorkflowBarProps) {
  const { persona } = usePersona();
  const [commentModal, setCommentModal] = useState<{
    open: boolean;
    mode: 'approve' | 'return' | 'reopen';
  }>({ open: false, mode: 'return' });
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  const canSubmit = canTransitionPdi(pdi.status, 'submit', persona.role).allowed;
  const canApprove = canTransitionPdi(pdi.status, 'approve', persona.role).allowed;
  const canReturn = canTransitionPdi(pdi.status, 'return', persona.role).allowed;
  const canReopen = canTransitionPdi(pdi.status, 'reopen', persona.role).allowed;

  const submitCheck = validateBeforeSubmit(pdi.objectives, pdi.model702010);

  async function handleSubmit() {
    setErrorMsg(null);
    setWarnings([]);
    setSubmitting(true);
    try {
      const res = await v2Client.submitPdi(pdi.id, {
        actorName: persona.actorName,
        actorRole: persona.role,
        comment: 'Enviado para validação do gestor.',
      });
      setWarnings(res.warnings);
      onUpdated(res.pdi);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Não foi possível enviar o PDI para validação.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDecisionSubmit(event: FormEvent) {
    event.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const payload = {
        actorName: persona.actorName,
        actorRole: persona.role,
        comment,
      };
      const res =
        commentModal.mode === 'approve'
          ? await v2Client.approvePdi(pdi.id, payload)
          : commentModal.mode === 'return'
            ? await v2Client.returnPdi(pdi.id, payload)
            : await v2Client.reopenPdi(pdi.id, payload);

      setCommentModal({ open: false, mode: 'return' });
      setComment('');
      onUpdated(res.pdi);
    } catch (error) {
      setErrorMsg(
        error instanceof ApiError
          ? error.message
          : 'Não foi possível concluir a transição do PDI.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  const lastReturnedEvent =
    pdi.status === 'returned'
      ? pdi.workflowEvents.find((ev) => ev.action === 'returned')
      : undefined;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Pactuação do PDI:
            </span>
            <PdiStatusBadge status={pdi.status} />
            <span className="text-xs text-slate-500">
              ({PDI_STATUS_LABELS[pdi.status]})
            </span>
          </div>

          {pdi.status === 'draft' ? (
            <p className="text-xs text-slate-600">
              Rascunho em construção pelo colaborador. Adicione objetivos e ações antes de enviar ao gestor.
            </p>
          ) : pdi.status === 'submitted' ? (
            <p className="text-xs text-violet-700">
              Plano enviado para validação de {pdi.employee.managerName}. A edição de objetivos e ações fica bloqueada até a decisão.
            </p>
          ) : pdi.status === 'returned' ? (
            <p className="text-xs text-orange-800">
              Devolvido para ajustes{lastReturnedEvent ? ` por ${lastReturnedEvent.actorName}: "${lastReturnedEvent.comment}"` : '.'}
            </p>
          ) : (
            <p className="text-xs text-emerald-700">
              PDI pactuado entre colaborador e gestor. Acompanhe o progresso e os check-ins 1:1.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canSubmit ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmit()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Enviar para validação</span>
            </button>
          ) : null}

          {canApprove ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setComment('');
                setErrorMsg(null);
                setCommentModal({ open: true, mode: 'approve' });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>Aprovar PDI</span>
            </button>
          ) : null}

          {canReturn ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setComment('');
                setErrorMsg(null);
                setCommentModal({ open: true, mode: 'return' });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-3.5 py-2 text-xs font-semibold text-orange-800 hover:bg-orange-100"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Devolver para ajustes</span>
            </button>
          ) : null}

          {canReopen ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setComment('');
                setErrorMsg(null);
                setCommentModal({ open: true, mode: 'reopen' });
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reabrir</span>
            </button>
          ) : null}
        </div>
      </div>

      {canSubmit && submitCheck.warnings.length > 0 ? (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{submitCheck.warnings[0]}</span>
        </div>
      ) : null}

      {warnings.length > 0 ? (
        <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          {warnings.join(' ')}
        </div>
      ) : null}

      {errorMsg ? (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      <Modal
        open={commentModal.open}
        onClose={() => setCommentModal({ open: false, mode: 'return' })}
        title={
          commentModal.mode === 'approve'
            ? 'Aprovar e Pactuar PDI'
            : commentModal.mode === 'return'
              ? 'Devolver PDI para Ajustes'
              : 'Reabrir PDI para Rascunho'
        }
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleDecisionSubmit} className="space-y-4">
          {errorMsg ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
              {errorMsg}
            </div>
          ) : null}

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Comentário {commentModal.mode === 'return' ? '(obrigatório) *' : '(opcional)'}
            </label>
            <textarea
              rows={3}
              required={commentModal.mode === 'return'}
              minLength={commentModal.mode === 'return' ? 3 : 0}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={
                commentModal.mode === 'return'
                  ? 'Explique claramente o que o colaborador precisa ajustar...'
                  : 'Observações para o histórico de pactuação...'
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setCommentModal({ open: false, mode: 'return' })}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {submitting ? 'Processando...' : 'Confirmar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

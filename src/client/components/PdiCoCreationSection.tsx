import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Check,
  FileDiff,
  GitPullRequest,
  Handshake,
  MessageSquare,
  Plus,
  X,
} from 'lucide-react';
import {
  CHANGE_REQUEST_STATUS_LABELS,
  PDI_COMMENT_STATUS_LABELS,
  SUPPORT_CATEGORY_LABELS,
  SUPPORT_STATUS_LABELS,
  type PdiChangeRequest,
  type PdiComment,
  type PdiSupportCommitment,
  type PdiVersion,
  type PdiVersionDiffResult,
  type SupportCommitmentCategory,
  type SupportCommitmentStatus,
} from '../../shared/journeyTypes.js';
import type { PdiDetail } from '../../shared/types.js';
import { ApiError, formatDateBr } from '../api/client.js';
import { journeyClient } from '../api/journeyClient.js';
import { usePersona } from '../context/PersonaContext.js';

interface Props {
  pdi: PdiDetail;
  onPdiReloaded: () => Promise<void>;
}

export function PdiCoCreationSection({ pdi, onPdiReloaded }: Props) {
  const { persona } = usePersona();
  const [tab, setTab] = useState<'comments' | 'support' | 'versions' | 'changes'>('comments');
  const [comments, setComments] = useState<PdiComment[]>([]);
  const [supports, setSupports] = useState<PdiSupportCommitment[]>([]);
  const [versions, setVersions] = useState<PdiVersion[]>([]);
  const [changeRequests, setChangeRequests] = useState<PdiChangeRequest[]>([]);
  const [diffResult, setDiffResult] = useState<PdiVersionDiffResult | null>(null);
  const [fromVersion, setFromVersion] = useState<number>(1);
  const [toVersion, setToVersion] = useState<number>(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Form comentário/sugestão
  const [commentType, setCommentType] = useState<'comment' | 'suggestion'>('comment');
  const [commentObjId, setCommentObjId] = useState<number | null>(null);
  const [commentText, setCommentText] = useState('');
  const [suggestedText, setSuggestedText] = useState('');

  // Form acordo de apoio
  const [supCategory, setSupCategory] = useState<SupportCommitmentCategory>('time');
  const [supDesc, setSupDesc] = useState('');

  // Form pedido de revisão
  const [chgReason, setChgReason] = useState('');
  const [chgProposed, setChgProposed] = useState('');

  const loadAll = useCallback(async () => {
    try {
      const [c, s, v, cr] = await Promise.all([
        journeyClient.listComments(pdi.id),
        journeyClient.listSupportCommitments(pdi.id),
        journeyClient.listVersions(pdi.id),
        journeyClient.listChangeRequests(pdi.id),
      ]);
      setComments(c);
      setSupports(s);
      setVersions(v);
      setChangeRequests(cr);
      if (v.length >= 2) {
        const latest = v[0]!.versionNumber;
        const previous = v[1]!.versionNumber;
        setFromVersion(previous);
        setToVersion(latest);
      } else if (v.length === 1) {
        setFromVersion(v[0]!.versionNumber);
        setToVersion(v[0]!.versionNumber);
      }
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'Erro ao carregar co-criação.');
    }
  }, [pdi.id]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleAddComment(e: FormEvent) {
    e.preventDefault();
    if (commentText.trim().length < 2) return;
    await journeyClient.createComment(pdi.id, {
      objectiveId: commentObjId,
      actionId: null,
      parentCommentId: null,
      authorName: persona.actorName,
      authorRole: persona.role,
      commentType,
      content: commentText,
      suggestedText: commentType === 'suggestion' ? suggestedText : '',
    });
    setCommentText('');
    setSuggestedText('');
    await loadAll();
  }

  async function handleDecideComment(id: number, decision: 'accepted' | 'declined' | 'resolved') {
    await journeyClient.decideComment(id, { decision, actorName: persona.actorName });
    await loadAll();
  }

  async function handleAddSupport(e: FormEvent) {
    e.preventDefault();
    if (supDesc.trim().length < 3) return;
    await journeyClient.createSupportCommitment(pdi.id, {
      category: supCategory,
      description: supDesc,
      ownerName: pdi.employee.managerName,
      dueDate: null,
    });
    setSupDesc('');
    await loadAll();
  }

  async function handleUpdateSupportStatus(id: number, status: SupportCommitmentStatus) {
    await journeyClient.updateSupportCommitment(id, { status });
    await loadAll();
  }

  async function handleRequestChange(e: FormEvent) {
    e.preventDefault();
    if (chgReason.trim().length < 5 || chgProposed.trim().length < 5) return;
    await journeyClient.createChangeRequest(pdi.id, {
      requestedByEmployeeId: pdi.employee.id,
      requestedByName: persona.actorName,
      reason: chgReason,
      proposedChanges: chgProposed,
    });
    setChgReason('');
    setChgProposed('');
    await loadAll();
  }

  async function handleDecideChange(id: number, decision: 'approved' | 'declined') {
    await journeyClient.decideChangeRequest(id, {
      decision,
      decisionByName: persona.actorName,
      decisionNotes:
        decision === 'approved'
          ? 'Ajustes autorizados pelo avaliador.'
          : 'Mantido plano atual para o ciclo.',
    });
    await Promise.all([loadAll(), onPdiReloaded()]);
  }

  async function handleCompareVersions() {
    const diff = await journeyClient.diffVersions(pdi.id, fromVersion, toVersion);
    setDiffResult(diff);
  }

  return (
    <section className="no-print rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Co-criação Avaliado ↔ Avaliador
          </h2>
          <p className="text-xs text-slate-500">
            Negocie objetivos em thread, registre acordos de apoio, compare versões e solicite
            revisões.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
          {(
            [
              ['comments', `Comentários (${comments.length})`, MessageSquare],
              ['support', `Acordo de Apoio (${supports.length})`, Handshake],
              ['versions', `Versões (${versions.length})`, FileDiff],
              ['changes', `Revisões (${changeRequests.length})`, GitPullRequest],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 transition ${
                tab === key
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {errorMsg ? (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">{errorMsg}</p>
      ) : null}

      {/* Aba Comentários & Sugestões */}
      {tab === 'comments' ? (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleAddComment(e)} className="rounded-xl bg-slate-50 p-3 space-y-2.5">
            <div className="grid gap-2 sm:grid-cols-2">
              <select
                value={commentType}
                onChange={(e) => setCommentType(e.target.value as 'comment' | 'suggestion')}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="comment">Comentário colaborativo</option>
                <option value="suggestion">Sugestão de ajuste (Avaliado aceita/recusa)</option>
              </select>
              <select
                value={commentObjId ?? ''}
                onChange={(e) =>
                  setCommentObjId(e.target.value ? Number(e.target.value) : null)
                }
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="">Sobre o PDI geral</option>
                {pdi.objectives.map((o) => (
                  <option key={o.id} value={o.id}>
                    Objetivo: {o.title}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="Escreva um comentário ou justificativa..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            {commentType === 'suggestion' ? (
              <input
                type="text"
                value={suggestedText}
                onChange={(e) => setSuggestedText(e.target.value)}
                placeholder="Texto sugerido para o objetivo ou indicador..."
                className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs"
              />
            ) : null}
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Publicar</span>
            </button>
          </form>

          <div className="space-y-2.5">
            {comments.length === 0 ? (
              <p className="text-xs text-slate-500">Nenhum comentário registrado neste PDI.</p>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-slate-900">{c.authorName}</span>{' '}
                      <span className="text-slate-500">
                        ({c.authorRole === 'employee' ? 'Avaliado' : c.authorRole === 'manager' ? 'Avaliador' : 'RH'})
                      </span>
                      {c.objectiveTitle ? (
                        <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                          {c.objectiveTitle}
                        </span>
                      ) : null}
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        c.status === 'accepted' || c.status === 'resolved'
                          ? 'bg-emerald-100 text-emerald-800'
                          : c.status === 'declined'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {PDI_COMMENT_STATUS_LABELS[c.status]}
                    </span>
                  </div>
                  <p className="mt-1.5 text-slate-700">{c.content}</p>
                  {c.suggestedText ? (
                    <p className="mt-1.5 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-indigo-900">
                      <strong>Proposta:</strong> {c.suggestedText}
                    </p>
                  ) : null}
                  {c.status === 'open' ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {c.commentType === 'suggestion' && persona.role !== 'manager' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleDecideComment(c.id, 'accepted')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            <Check className="h-3 w-3" />
                            <span>Aceitar sugestão</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDecideComment(c.id, 'declined')}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                          >
                            <X className="h-3 w-3" />
                            <span>Recusar</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleDecideComment(c.id, 'resolved')}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Marcar como resolvido
                        </button>
                      )}
                    </div>
                  ) : null}
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}

      {/* Aba Acordo de Apoio */}
      {tab === 'support' ? (
        <div className="space-y-4">
          <form onSubmit={(e) => void handleAddSupport(e)} className="grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-12">
            <select
              value={supCategory}
              onChange={(e) => setSupCategory(e.target.value as SupportCommitmentCategory)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-4"
            >
              {(Object.keys(SUPPORT_CATEGORY_LABELS) as SupportCommitmentCategory[]).map((k) => (
                <option key={k} value={k}>
                  {SUPPORT_CATEGORY_LABELS[k]}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={supDesc}
              onChange={(e) => setSupDesc(e.target.value)}
              placeholder="Descreva o compromisso de apoio necessário..."
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs sm:col-span-6"
            />
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white sm:col-span-2"
            >
              Adicionar
            </button>
          </form>

          <div className="space-y-2">
            {supports.map((sup) => (
              <div
                key={sup.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-900">
                    {SUPPORT_CATEGORY_LABELS[sup.category]} — {sup.description}
                  </p>
                  <p className="mt-0.5 text-slate-500">Responsável: {sup.ownerName}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-800">
                    {SUPPORT_STATUS_LABELS[sup.status]}
                  </span>
                  {persona.role !== 'employee' ? (
                    <select
                      value={sup.status}
                      onChange={(e) =>
                        void handleUpdateSupportStatus(
                          sup.id,
                          e.target.value as SupportCommitmentStatus,
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px]"
                    >
                      {(Object.keys(SUPPORT_STATUS_LABELS) as SupportCommitmentStatus[]).map(
                        (st) => (
                          <option key={st} value={st}>
                            {SUPPORT_STATUS_LABELS[st]}
                          </option>
                        ),
                      )}
                    </select>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Aba Versões & Diff */}
      {tab === 'versions' ? (
        <div className="space-y-4">
          {versions.length >= 2 ? (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3 text-xs">
              <span>Comparar versão</span>
              <select
                value={fromVersion}
                onChange={(e) => setFromVersion(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.versionNumber}>
                    v{v.versionNumber} ({v.triggerEvent})
                  </option>
                ))}
              </select>
              <span>com</span>
              <select
                value={toVersion}
                onChange={(e) => setToVersion(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-2 py-1"
              >
                {versions.map((v) => (
                  <option key={v.id} value={v.versionNumber}>
                    v{v.versionNumber} ({v.triggerEvent})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleCompareVersions()}
                className="rounded-lg bg-indigo-600 px-3 py-1 font-semibold text-white"
              >
                Gerar Diff
              </button>
            </div>
          ) : null}

          {diffResult ? (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs space-y-1.5">
              <p className="font-bold text-indigo-950">
                Diferenças v{diffResult.fromVersion} → v{diffResult.toVersion} (
                {diffResult.totalChanges} alteração(ões))
              </p>
              {diffResult.fieldChanges.map((fc) => (
                <p key={fc.field} className="text-indigo-900">
                  • <strong>{fc.label}:</strong> "{fc.before}" → "{fc.after}"
                </p>
              ))}
              {diffResult.objectives.added.map((t) => (
                <p key={t} className="text-emerald-800">+ Objetivo adicionado: {t}</p>
              ))}
              {diffResult.actions.added.map((t) => (
                <p key={t} className="text-emerald-800">+ Ação adicionada: {t}</p>
              ))}
              {diffResult.actions.modified.map((m) => (
                <p key={m.title} className="text-amber-800">
                  ~ Ação {m.title}: {m.changes.join(', ')}
                </p>
              ))}
            </div>
          ) : null}

          <ul className="space-y-2 text-xs">
            {versions.map((v) => (
              <li
                key={v.id}
                className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2"
              >
                <div>
                  <span className="font-bold text-slate-900">v{v.versionNumber}</span> ·{' '}
                  <span className="text-slate-600">{v.triggerEvent}</span> por {v.actorName}
                </div>
                <span className="text-slate-400">{formatDateBr(v.createdAt.slice(0, 10))}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Aba Pedidos de Revisão pelo Avaliado */}
      {tab === 'changes' ? (
        <div className="space-y-4">
          {pdi.status === 'active' ? (
            <form onSubmit={(e) => void handleRequestChange(e)} className="rounded-xl bg-slate-50 p-3 space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Solicitar revisão de PDI ativo (Avaliado)
              </p>
              <input
                type="text"
                value={chgReason}
                onChange={(e) => setChgReason(e.target.value)}
                placeholder="Motivo (ex.: mudança de prioridade do squad ou novo desafio)"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <textarea
                rows={2}
                value={chgProposed}
                onChange={(e) => setChgProposed(e.target.value)}
                placeholder="Quais objetivos ou ações você propõe ajustar?"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Enviar pedido de revisão
              </button>
            </form>
          ) : null}

          <div className="space-y-2">
            {changeRequests.map((cr) => (
              <div key={cr.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">
                    Solicitado por {cr.requestedByName}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                    {CHANGE_REQUEST_STATUS_LABELS[cr.status]}
                  </span>
                </div>
                <p className="text-slate-700">
                  <strong>Motivo:</strong> {cr.reason}
                </p>
                <p className="text-slate-600">
                  <strong>Ajustes propostos:</strong> {cr.proposedChanges}
                </p>
                {cr.status === 'pending' && persona.role !== 'employee' ? (
                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleDecideChange(cr.id, 'approved')}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 font-semibold text-white"
                    >
                      Aprovar e liberar PDI para ajustes
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDecideChange(cr.id, 'declined')}
                      className="rounded-lg border border-slate-300 px-2.5 py-1 font-semibold text-slate-700"
                    >
                      Recusar
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

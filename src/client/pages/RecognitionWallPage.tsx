import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Award, Heart, Plus, Rocket, Sparkles, Star } from 'lucide-react';
import {
  KUDOS_REACTION_LABELS,
  type KudosPost,
  type KudosReactionType,
} from '../../shared/ecosystemTypes.js';
import { CULTURAL_VALUE_OPTIONS } from '../../shared/feedbackTypes.js';
import { ApiError, formatDateBr } from '../api/client.js';
import { ecosystemClient } from '../api/ecosystemClient.js';
import { usePersona } from '../context/PersonaContext.js';

const REACTION_ICONS: Record<KudosReactionType, typeof Star> = {
  applause: Sparkles,
  star: Star,
  heart: Heart,
  rocket: Rocket,
};

export function RecognitionWallPage() {
  const { persona, employees } = usePersona();
  const [posts, setPosts] = useState<KudosPost[]>([]);
  const [valueFilter, setValueFilter] = useState('');
  const [toEmployeeId, setToEmployeeId] = useState<number>(employees[0]?.id ?? 0);
  const [culturalValue, setCulturalValue] = useState(CULTURAL_VALUE_OPTIONS[0] ?? 'Ownership');
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!toEmployeeId && employees.length > 0) {
      const other = employees.find((e) => e.id !== persona.employeeId) ?? employees[0];
      if (other) setToEmployeeId(other.id);
    }
  }, [employees, toEmployeeId, persona.employeeId]);

  const loadPosts = useCallback(async () => {
    setErrorMsg(null);
    try {
      const list = await ecosystemClient.listKudos({
        culturalValue: valueFilter || undefined,
      });
      setPosts(list);
    } catch (error) {
      setErrorMsg(error instanceof ApiError ? error.message : 'Erro ao carregar mural.');
    }
  }, [valueFilter]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  async function handlePublish(e: FormEvent) {
    e.preventDefault();
    if (!toEmployeeId || message.trim().length < 5) return;
    await ecosystemClient.createKudos({
      fromName: persona.actorName,
      fromRole: persona.role,
      toEmployeeId,
      culturalValue,
      message,
    });
    setMessage('');
    await loadPosts();
  }

  async function handleReact(postId: number, reaction: KudosReactionType) {
    const updated = await ecosystemClient.toggleKudosReaction(postId, {
      reaction,
      actorName: persona.actorName,
    });
    setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <Award className="h-6 w-6 text-amber-500" />
            <span>Mural de Reconhecimento (Kudos & Valores)</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Celebre conquistas públicas alinhadas aos valores culturais — com disparo automático
            para o Slack quando ativado.
          </p>
        </div>

        <select
          value={valueFilter}
          onChange={(e) => setValueFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">Todos os valores culturais</option>
          {CULTURAL_VALUE_OPTIONS.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </div>

      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={(e) => void handlePublish(e)}
          className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
        >
          <h2 className="text-base font-bold text-slate-900">Enviar Kudos Público</h2>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Para quem?</label>
            <select
              value={toEmployeeId}
              onChange={(e) => setToEmployeeId(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.department})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Valor cultural em destaque
            </label>
            <select
              value={culturalValue}
              onChange={(e) => setCulturalValue(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {CULTURAL_VALUE_OPTIONS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={3}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Descreva o comportamento e o impacto positivo..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" />
            <span>Publicar Reconhecimento</span>
          </button>
        </form>

        <div className="space-y-4 lg:col-span-2">
          {posts.map((post) => (
            <div
              key={post.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm">
                  <span className="font-bold text-slate-900">{post.fromName}</span>{' '}
                  <span className="text-slate-500">reconheceu</span>{' '}
                  <span className="font-bold text-indigo-700">{post.toEmployeeName}</span>{' '}
                  <span className="text-xs text-slate-400">({post.toEmployeeDepartment})</span>
                </div>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                  {post.culturalValue}
                </span>
              </div>

              <p className="text-sm text-slate-700">{post.message}</p>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(KUDOS_REACTION_LABELS) as KudosReactionType[]).map((reaction) => {
                    const Icon = REACTION_ICONS[reaction];
                    return (
                      <button
                        key={reaction}
                        type="button"
                        onClick={() => void handleReact(post.id, reaction)}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{KUDOS_REACTION_LABELS[reaction]}</span>
                        <span className="font-bold">{post.reactions[reaction]}</span>
                      </button>
                    );
                  })}
                </div>
                <span className="text-slate-400">{formatDateBr(post.createdAt.slice(0, 10))}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

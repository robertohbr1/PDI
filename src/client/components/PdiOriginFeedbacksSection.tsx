import { Link } from 'react-router-dom';
import { MessageSquareHeart, Sparkles } from 'lucide-react';
import {
  FEEDBACK_FRAMEWORK_LABELS,
  FEEDBACK_KIND_LABELS,
  type FeedbackPdiOriginItem,
} from '../../shared/feedbackTypes.js';
import { formatDateBr } from '../api/client.js';

export function PdiOriginFeedbacksSection({
  items,
}: {
  items: FeedbackPdiOriginItem[];
}) {
  if (items.length === 0) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquareHeart className="h-5 w-5 text-indigo-600" />
          <h2 className="text-sm font-bold text-slate-900">
            Feedbacks que Originaram este PDI ({items.length})
          </h2>
        </div>
        <Link
          to="/estrategia-feedback"
          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>Abrir Hub de Feedbacks</span>
        </Link>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        {items.map((item) => (
          <div
            key={item.feedbackId}
            className="rounded-xl border border-indigo-100 bg-white p-3.5 text-xs shadow-2xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-semibold text-indigo-800">
                {FEEDBACK_KIND_LABELS[item.feedback.kind]} ·{' '}
                {FEEDBACK_FRAMEWORK_LABELS[item.feedback.framework].split(' ')[0]}
              </span>
              <span className="text-slate-400">
                {formatDateBr(item.feedback.createdAt)}
              </span>
            </div>
            <p className="mt-1.5 font-semibold text-slate-900">
              Por {item.feedback.authorName}{' '}
              {item.feedback.competencyName
                ? `· ${item.feedback.competencyName}`
                : ''}
            </p>
            <p className="mt-1 text-slate-700">{item.feedback.behavior}</p>
            {item.feedback.feedforward ? (
              <p className="mt-1 font-medium text-indigo-700">
                Feedforward: {item.feedback.feedforward}
              </p>
            ) : null}
            {item.objectiveTitle ? (
              <p className="mt-1 text-[11px] text-slate-500">
                Objetivo vinculado: <strong>{item.objectiveTitle}</strong>
              </p>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

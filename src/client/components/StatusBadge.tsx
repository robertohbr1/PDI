import {
  ACTION_STATUS_LABELS,
  CHECKIN_SENTIMENT_LABELS,
  COMPETENCY_CATEGORY_LABELS,
  CYCLE_STATUS_LABELS,
  DEVELOPMENT_MODEL_SHORT_LABELS,
  PDI_STATUS_LABELS,
  PRIORITY_LABELS,
  type ActionStatus,
  type CheckinSentiment,
  type CompetencyCategory,
  type CycleStatus,
  type DevelopmentModel,
  type PdiStatus,
  type PriorityLevel,
} from '../../shared/types.js';

const PDI_STATUS_STYLE: Record<PdiStatus, string> = {
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  submitted: 'bg-violet-50 text-violet-700 border-violet-200',
  returned: 'bg-orange-50 text-orange-800 border-orange-200',
  active: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  paused: 'bg-amber-50 text-amber-700 border-amber-200',
};

const CYCLE_STATUS_STYLE: Record<CycleStatus, string> = {
  planned: 'bg-sky-50 text-sky-700 border-sky-200',
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  closed: 'bg-slate-100 text-slate-600 border-slate-200',
};

const ACTION_STATUS_STYLE: Record<ActionStatus, string> = {
  not_started: 'bg-slate-100 text-slate-700 border-slate-200',
  in_progress: 'bg-blue-50 text-blue-700 border-blue-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  blocked: 'bg-rose-50 text-rose-700 border-rose-200',
};

const PRIORITY_STYLE: Record<PriorityLevel, string> = {
  low: 'bg-slate-100 text-slate-600 border-slate-200',
  medium: 'bg-amber-50 text-amber-700 border-amber-200',
  high: 'bg-rose-50 text-rose-700 border-rose-200',
};

const CATEGORY_STYLE: Record<CompetencyCategory, string> = {
  technical: 'bg-violet-50 text-violet-700 border-violet-200',
  behavioral: 'bg-teal-50 text-teal-700 border-teal-200',
  leadership: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  business: 'bg-amber-50 text-amber-800 border-amber-200',
};

const MODEL_STYLE: Record<DevelopmentModel, string> = {
  '70_experience': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  '20_social': 'bg-teal-50 text-teal-700 border-teal-200',
  '10_formal': 'bg-amber-50 text-amber-700 border-amber-200',
};

const SENTIMENT_STYLE: Record<CheckinSentiment, string> = {
  on_track: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  attention: 'bg-amber-50 text-amber-700 border-amber-200',
  at_risk: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function PdiStatusBadge({ status }: { status: PdiStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${PDI_STATUS_STYLE[status]}`}
    >
      {PDI_STATUS_LABELS[status]}
    </span>
  );
}

export function CycleStatusBadge({ status }: { status: CycleStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${CYCLE_STATUS_STYLE[status]}`}
    >
      {CYCLE_STATUS_LABELS[status]}
    </span>
  );
}

export function ActionStatusBadge({
  status,
  isOverdue,
  isDueSoon,
}: {
  status: ActionStatus;
  isOverdue?: boolean;
  isDueSoon?: boolean;
}) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span
        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${ACTION_STATUS_STYLE[status]}`}
      >
        {ACTION_STATUS_LABELS[status]}
      </span>
      {isOverdue ? (
        <span className="inline-flex items-center rounded-full border border-rose-300 bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-800">
          Atrasada
        </span>
      ) : isDueSoon ? (
        <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
          Vence em breve
        </span>
      ) : null}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: PriorityLevel }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${PRIORITY_STYLE[priority]}`}
    >
      Prioridade {PRIORITY_LABELS[priority]}
    </span>
  );
}

export function CategoryBadge({ category }: { category: CompetencyCategory }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${CATEGORY_STYLE[category]}`}
    >
      {COMPETENCY_CATEGORY_LABELS[category]}
    </span>
  );
}

export function Model702010Badge({ model }: { model: DevelopmentModel }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${MODEL_STYLE[model]}`}
    >
      {DEVELOPMENT_MODEL_SHORT_LABELS[model]}
    </span>
  );
}

export function SentimentBadge({ sentiment }: { sentiment: CheckinSentiment }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${SENTIMENT_STYLE[sentiment]}`}
    >
      {CHECKIN_SENTIMENT_LABELS[sentiment]}
    </span>
  );
}

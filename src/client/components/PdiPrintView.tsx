import type { FeedbackPdiOriginItem } from '../../shared/feedbackTypes.js';
import {
  ACTION_STATUS_LABELS,
  CHECKIN_AUTHOR_ROLE_LABELS,
  CHECKIN_SENTIMENT_LABELS,
  COMPETENCY_CATEGORY_LABELS,
  DEVELOPMENT_MODEL_SHORT_LABELS,
  PDI_STATUS_LABELS,
  PRIORITY_LABELS,
  type PdiDetail,
} from '../../shared/types.js';
import { formatDateBr } from '../api/client.js';

export function PdiPrintView({
  pdi,
  originFeedbacks = [],
}: {
  pdi: PdiDetail;
  originFeedbacks?: FeedbackPdiOriginItem[];
}) {
  return (
    <section className="print-only hidden bg-white text-slate-900">
      <div className="border-b-2 border-slate-900 pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-indigo-700">
              Plano de Desenvolvimento Individual (PDI)
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">{pdi.title}</h1>
          </div>
          <div className="text-right text-xs text-slate-600">
            <p className="font-semibold text-slate-900">
              Status: {PDI_STATUS_LABELS[pdi.status]}
            </p>
            <p>Progresso Geral: {pdi.progress}%</p>
            <p>Emitido em: {formatDateBr(new Date().toISOString().slice(0, 10))}</p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 rounded-lg border border-slate-300 p-3 text-xs">
          <div>
            <p>
              <strong>Colaborador(a):</strong> {pdi.employee.name}
            </p>
            <p>
              <strong>Cargo / Área:</strong> {pdi.employee.role} — {pdi.employee.department}
            </p>
            <p>
              <strong>E-mail:</strong> {pdi.employee.email}
            </p>
          </div>
          <div>
            <p>
              <strong>Gestor(a) Direto(a):</strong> {pdi.employee.managerName}
            </p>
            <p>
              <strong>Ciclo:</strong> {pdi.cycle.name}
            </p>
            <p>
              <strong>Vigência:</strong> {formatDateBr(pdi.cycle.startDate)} a{' '}
              {formatDateBr(pdi.cycle.endDate)}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-4 space-y-3 text-xs">
        <div className="rounded-lg border border-slate-300 p-3">
          <p className="font-bold uppercase tracking-wide text-slate-700">
            Objetivo de Carreira
          </p>
          <p className="mt-1 text-slate-800">{pdi.careerGoal}</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-slate-300 p-3">
            <p className="font-bold uppercase tracking-wide text-slate-700">
              Pontos Fortes
            </p>
            <p className="mt-1 text-slate-800">{pdi.strengths || 'Não informado'}</p>
          </div>
          <div className="rounded-lg border border-slate-300 p-3">
            <p className="font-bold uppercase tracking-wide text-slate-700">
              Pontos a Desenvolver
            </p>
            <p className="mt-1 text-slate-800">
              {pdi.improvementAreas || 'Não informado'}
            </p>
          </div>
        </div>

        <div className="rounded-lg border border-slate-300 p-3">
          <p className="font-bold uppercase tracking-wide text-slate-700">
            Distribuição 70-20-10 ({pdi.model702010.totalActions} ações)
          </p>
          <p className="mt-1">
            70% Prática: <strong>{pdi.model702010.experience70.percent}%</strong> (
            {pdi.model702010.experience70.count}) · 20% Trocas:{' '}
            <strong>{pdi.model702010.social20.percent}%</strong> (
            {pdi.model702010.social20.count}) · 10% Formal:{' '}
            <strong>{pdi.model702010.formal10.percent}%</strong> (
            {pdi.model702010.formal10.count})
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-4">
        <h2 className="border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wide text-slate-800">
          Objetivos e Plano de Ação
        </h2>
        {pdi.objectives.map((objective, idx) => (
          <div
            key={objective.id}
            className="print-break-inside-avoid rounded-lg border border-slate-300 p-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {idx + 1}. {objective.title}
                </p>
                <p className="mt-0.5 text-xs text-slate-600">
                  Competência: {objective.competency} (
                  {COMPETENCY_CATEGORY_LABELS[objective.category]}) · Prioridade{' '}
                  {PRIORITY_LABELS[objective.priority]}
                </p>
                <p className="mt-1 text-xs text-slate-700">
                  <strong>Indicador de sucesso:</strong> {objective.successIndicator}
                </p>
              </div>
              <span className="text-xs font-bold text-slate-900">
                {objective.progress}%
              </span>
            </div>

            {objective.actions.length > 0 ? (
              <table className="mt-3 w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-300 bg-slate-100">
                    <th className="p-1.5 font-semibold">Ação</th>
                    <th className="p-1.5 font-semibold">70-20-10</th>
                    <th className="p-1.5 font-semibold">Prazo</th>
                    <th className="p-1.5 font-semibold">Status</th>
                    <th className="p-1.5 font-semibold text-right">Progresso</th>
                  </tr>
                </thead>
                <tbody>
                  {objective.actions.map((action) => (
                    <tr key={action.id} className="border-b border-slate-200">
                      <td className="p-1.5">
                        <p className="font-medium text-slate-900">{action.title}</p>
                        {action.evidenceNotes ? (
                          <p className="text-[11px] text-slate-600">
                            Evidência: {action.evidenceNotes}
                          </p>
                        ) : null}
                      </td>
                      <td className="p-1.5">
                        {DEVELOPMENT_MODEL_SHORT_LABELS[action.model702010]}
                      </td>
                      <td className="p-1.5">{formatDateBr(action.dueDate)}</td>
                      <td className="p-1.5">{ACTION_STATUS_LABELS[action.status]}</td>
                      <td className="p-1.5 text-right font-semibold">
                        {action.progress}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="mt-2 text-xs italic text-slate-500">
                Nenhuma ação cadastrada neste objetivo.
              </p>
            )}
          </div>
        ))}
      </div>

      {pdi.checkins.length > 0 ? (
        <div className="mt-5 space-y-3">
          <h2 className="border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wide text-slate-800">
            Histórico de Check-ins / 1:1
          </h2>
          {pdi.checkins.map((checkin) => (
            <div
              key={checkin.id}
              className="print-break-inside-avoid rounded-lg border border-slate-300 p-3 text-xs"
            >
              <div className="flex justify-between font-semibold text-slate-800">
                <span>
                  {formatDateBr(checkin.checkinDate)} — {checkin.authorName} (
                  {CHECKIN_AUTHOR_ROLE_LABELS[checkin.authorRole]})
                </span>
                <span>{CHECKIN_SENTIMENT_LABELS[checkin.sentiment]}</span>
              </div>
              <p className="mt-1 text-slate-800">{checkin.summary}</p>
              {checkin.achievements ? (
                <p className="mt-1 text-slate-700">
                  <strong>Conquistas:</strong> {checkin.achievements}
                </p>
              ) : null}
              {checkin.blockers ? (
                <p className="mt-1 text-slate-700">
                  <strong>Impedimentos:</strong> {checkin.blockers}
                </p>
              ) : null}
              {checkin.nextSteps ? (
                <p className="mt-1 text-slate-700">
                  <strong>Próximos passos:</strong> {checkin.nextSteps}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {originFeedbacks.length > 0 ? (
        <div className="print-break-inside-avoid mt-5 rounded-lg border border-slate-300 p-3 text-xs">
          <h2 className="font-bold uppercase tracking-wide text-slate-800">
            Feedbacks que Originaram este PDI ({originFeedbacks.length})
          </h2>
          <div className="mt-2 space-y-2">
            {originFeedbacks.map((item) => (
              <div key={item.feedbackId} className="border-t border-slate-200 pt-2">
                <p className="font-semibold text-slate-900">
                  {item.feedback.competencyName ?? 'Desenvolvimento Geral'} · Por {item.feedback.authorName} ({formatDateBr(item.feedback.createdAt)})
                </p>
                <p className="text-slate-700">{item.feedback.behavior}</p>
                {item.feedback.feedforward ? (
                  <p className="text-slate-700">
                    <strong>Feedforward:</strong> {item.feedback.feedforward}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="print-break-inside-avoid mt-6 rounded-lg border border-slate-300 p-4 text-xs">
        <h2 className="font-bold uppercase tracking-wide text-slate-800">
          Termo de Ciência Formal e Pactuação
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-6">
          <div>
            <p className="font-semibold text-slate-800">Colaborador(a): {pdi.employee.name}</p>
            <p className="mt-1 text-slate-600">
              {pdi.employeeAcknowledgedAt
                ? `Ciência registrada por ${pdi.employeeAcknowledgedBy || pdi.employee.name} em ${formatDateBr(pdi.employeeAcknowledgedAt)}`
                : 'Assinatura / Ciência: ____________________________________'}
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-800">Gestor(a): {pdi.employee.managerName}</p>
            <p className="mt-1 text-slate-600">
              {pdi.managerAcknowledgedAt
                ? `Ciência registrada por ${pdi.managerAcknowledgedBy || pdi.employee.managerName} em ${formatDateBr(pdi.managerAcknowledgedAt)}`
                : 'Assinatura / Ciência: ____________________________________'}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

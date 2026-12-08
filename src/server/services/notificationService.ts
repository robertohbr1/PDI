import type { DatabaseSync } from 'node:sqlite';
import { computeCertificationValidity } from '../../shared/enterpriseOpsRules.js';
import {
  diffCalendarDays,
  getTodayIsoDate,
  isActionDueSoon,
  isActionOverdue,
} from '../../shared/pdiMetrics.js';
import type { ActionStatus, PersonaRole } from '../../shared/types.js';
import { NotificationRepository } from '../repositories/notificationRepository.js';

export interface SweepResult {
  createdCount: number;
  checkedAt: string;
}

export class NotificationService {
  private readonly repo: NotificationRepository;

  constructor(private readonly db: DatabaseSync) {
    this.repo = new NotificationRepository(db);
  }

  notifyPdiSubmitted(params: {
    pdiId: number;
    pdiTitle: string;
    employeeName: string;
    managerName: string;
  }): void {
    this.repo.createWithOutbox({
      recipientRole: 'manager',
      recipientName: params.managerName,
      kind: 'pdi_submitted',
      title: `PDI enviado para validação: ${params.employeeName}`,
      message: `${params.employeeName} enviou o PDI "${params.pdiTitle}" para sua aprovação.`,
      link: `/pdis/${params.pdiId}`,
      dedupeKey: `wf_submitted_${params.pdiId}_${Date.now()}`,
    });
  }

  notifyPdiApproved(params: {
    pdiId: number;
    pdiTitle: string;
    employeeId: number;
    employeeName: string;
    managerName: string;
    comment: string;
  }): void {
    const commentPart = params.comment ? ` Comentário: "${params.comment}".` : '';
    this.repo.createWithOutbox({
      recipientRole: 'employee',
      recipientName: params.employeeName,
      recipientEmployeeId: params.employeeId,
      kind: 'pdi_approved',
      title: `Seu PDI foi aprovado por ${params.managerName}`,
      message: `O plano "${params.pdiTitle}" foi pactuado e está em andamento.${commentPart}`,
      link: `/pdis/${params.pdiId}`,
      dedupeKey: `wf_approved_${params.pdiId}_${Date.now()}`,
    });
  }

  notifyPdiReturned(params: {
    pdiId: number;
    pdiTitle: string;
    employeeId: number;
    employeeName: string;
    managerName: string;
    comment: string;
  }): void {
    this.repo.createWithOutbox({
      recipientRole: 'employee',
      recipientName: params.employeeName,
      recipientEmployeeId: params.employeeId,
      kind: 'pdi_returned',
      title: `PDI devolvido para ajustes por ${params.managerName}`,
      message: `${params.managerName} solicitou ajustes em "${params.pdiTitle}": "${params.comment}".`,
      link: `/pdis/${params.pdiId}`,
      dedupeKey: `wf_returned_${params.pdiId}_${Date.now()}`,
    });
  }

  notifyGeneric(params: {
    recipientRole: PersonaRole;
    recipientName: string;
    recipientEmployeeId?: number | null;
    kind: string;
    title: string;
    message: string;
    link: string;
    dedupeKey: string;
  }): void {
    this.repo.createWithOutbox(params);
  }

  notifyCalibrationReleased(params: {
    reviewId: number;
    employeeId: number;
    employeeName: string;
    managerName: string;
    cycleName: string;
  }): void {
    this.repo.createWithOutbox({
      recipientRole: 'employee',
      recipientName: params.employeeName,
      recipientEmployeeId: params.employeeId,
      kind: 'calibration_released',
      title: `Avaliação 9-Box liberada para devolutiva (${params.cycleName})`,
      message: `Sua avaliação calibrada do ciclo ${params.cycleName} foi liberada para devolutiva com ${params.managerName}.`,
      link: `/colaboradores/${params.employeeId}`,
      dedupeKey: `cal_released_emp_${params.reviewId}_${Date.now()}`,
    });
  }

  notifyFeedbackReceived(params: {
    feedbackId: number;
    employeeId: number;
    employeeName: string;
    authorName: string;
    kindLabel: string;
  }): void {
    this.repo.createWithOutbox({
      recipientRole: 'employee',
      recipientName: params.employeeName,
      recipientEmployeeId: params.employeeId,
      kind: 'continuous_feedback',
      title: `Novo ${params.kindLabel} registrado por ${params.authorName}`,
      message: `${params.authorName} registrou um feedback estruturado para você. Você pode transformá-lo em objetivo ou novo PDI.`,
      link: '/estrategia-feedback',
      dedupeKey: `feedback_${params.feedbackId}_${Date.now()}`,
    });
  }

  notifyFeedbackRequested(params: {
    requestId: number;
    requesterName: string;
    responderName: string;
    responderRole: PersonaRole;
    dueDate: string;
  }): void {
    this.repo.createWithOutbox({
      recipientRole: params.responderRole,
      recipientName: params.responderName,
      kind: 'feedback_requested',
      title: `Solicitação de feedback 180° de ${params.requesterName}`,
      message: `${params.requesterName} pediu seu feedback até ${params.dueDate} para apoiar seu próximo PDI.`,
      link: '/estrategia-feedback',
      dedupeKey: `fb_req_${params.requestId}_${Date.now()}`,
    });
  }

  notifyFeedbackResponded(params: {
    feedbackId: number;
    authorName: string;
    authorRole: PersonaRole;
    employeeName: string;
    responderName: string;
    hasResponseText: boolean;
  }): void {
    this.repo.createWithOutbox({
      recipientRole: params.authorRole,
      recipientName: params.authorName,
      kind: 'feedback_responded',
      title: `Ciência e retorno em feedback (${params.employeeName})`,
      message: params.hasResponseText
        ? `${params.responderName} confirmou ciência e respondeu ao feedback #${params.feedbackId}.`
        : `${params.responderName} confirmou ciência no feedback #${params.feedbackId}.`,
      link: '/estrategia-feedback',
      dedupeKey: `fb_resp_${params.feedbackId}_${Date.now()}`,
    });
  }

  notifyPdiCreatedFromFeedback(params: {
    pdiId: number;
    pdiTitle: string;
    employeeId: number;
    employeeName: string;
    actorName: string;
    feedbackCount: number;
  }): void {
    this.repo.createWithOutbox({
      recipientRole: 'employee',
      recipientName: params.employeeName,
      recipientEmployeeId: params.employeeId,
      kind: 'pdi_from_feedback',
      title: `Novo PDI originado de ${params.feedbackCount} feedback(s)`,
      message: `${params.actorName} gerou o PDI "${params.pdiTitle}" a partir dos seus feedbacks para o próximo ciclo.`,
      link: `/pdis/${params.pdiId}`,
      dedupeKey: `pdi_from_fb_${params.pdiId}_${Date.now()}`,
    });
  }

  notifyTrainingRequestDecision(params: {
    requestId: number;
    employeeId: number;
    employeeName: string;
    trainingTitle: string;
    statusLabel: string;
    actorName: string;
  }): void {
    this.repo.createWithOutbox({
      recipientRole: 'employee',
      recipientName: params.employeeName,
      recipientEmployeeId: params.employeeId,
      kind: 'training_request_decision',
      title: `Solicitação de treinamento: ${params.statusLabel}`,
      message: `${params.actorName} atualizou sua solicitação para "${params.trainingTitle}" (${params.statusLabel}).`,
      link: '/treinamentos',
      dedupeKey: `tr_req_${params.requestId}_${Date.now()}`,
    });
  }

  notifyMentorshipEvent(params: {
    requestId: number;
    recipientRole: PersonaRole;
    recipientEmployeeId: number;
    recipientName: string;
    title: string;
    message: string;
  }): void {
    this.repo.createWithOutbox({
      recipientRole: params.recipientRole,
      recipientName: params.recipientName,
      recipientEmployeeId: params.recipientEmployeeId,
      kind: 'mentorship_update',
      title: params.title,
      message: params.message,
      link: '/mentoria',
      dedupeKey: `mentorship_${params.requestId}_${Date.now()}`,
    });
  }

  /**
   * Varredura de lembretes automáticos (ações vencendo em 7 dias, ações atrasadas e check-ins ausentes).
   * Usa `dedupeKey` para evitar duplicações no mesmo estado/dia.
   */
  runDeadlineSweep(referenceDate: string = getTodayIsoDate()): SweepResult {
    let createdCount = 0;

    const activeActions = this.db
      .prepare(`
        SELECT
          a.id AS action_id,
          a.title AS action_title,
          a.due_date AS due_date,
          a.status AS status,
          p.id AS pdi_id,
          p.title AS pdi_title,
          e.id AS employee_id,
          e.name AS employee_name,
          e.manager_name AS manager_name
        FROM pdi_actions a
        INNER JOIN pdi_objectives o ON o.id = a.objective_id
        INNER JOIN pdis p ON p.id = o.pdi_id
        INNER JOIN employees e ON e.id = p.employee_id
        WHERE p.status = 'active' AND a.status != 'completed'
      `)
      .all() as unknown as Array<{
      action_id: number;
      action_title: string;
      due_date: string;
      status: ActionStatus;
      pdi_id: number;
      pdi_title: string;
      employee_id: number;
      employee_name: string;
      manager_name: string;
    }>;

    for (const row of activeActions) {
      if (isActionOverdue({ status: row.status, dueDate: row.due_date }, referenceDate)) {
        const daysLate = Math.abs(diffCalendarDays(row.due_date, referenceDate));
        if (
          this.repo.createWithOutbox({
            recipientRole: 'employee',
            recipientName: row.employee_name,
            recipientEmployeeId: row.employee_id,
            kind: 'action_overdue',
            title: `Ação em atraso: ${row.action_title}`,
            message: `A ação "${row.action_title}" (${row.pdi_title}) venceu há ${daysLate} dia(s) (${row.due_date}).`,
            link: `/pdis/${row.pdi_id}`,
            dedupeKey: `overdue_emp_${row.action_id}_${row.due_date}`,
          })
        ) {
          createdCount += 1;
        }
        if (
          this.repo.createWithOutbox({
            recipientRole: 'manager',
            recipientName: row.manager_name,
            kind: 'action_overdue',
            title: `Ação atrasada de ${row.employee_name}`,
            message: `A ação "${row.action_title}" de ${row.employee_name} está atrasada há ${daysLate} dia(s).`,
            link: `/pdis/${row.pdi_id}`,
            dedupeKey: `overdue_mgr_${row.action_id}_${row.due_date}`,
          })
        ) {
          createdCount += 1;
        }
        continue;
      }

      if (
        isActionDueSoon(
          { status: row.status, dueDate: row.due_date },
          referenceDate,
          7,
        )
      ) {
        const daysLeft = diffCalendarDays(row.due_date, referenceDate);
        if (
          this.repo.createWithOutbox({
            recipientRole: 'employee',
            recipientName: row.employee_name,
            recipientEmployeeId: row.employee_id,
            kind: 'action_due_soon',
            title: `Prazo próximo: ${row.action_title}`,
            message: `Faltam ${daysLeft} dia(s) para o prazo (${row.due_date}) da ação "${row.action_title}".`,
            link: `/pdis/${row.pdi_id}`,
            dedupeKey: `duesoon_${row.action_id}_${row.due_date}`,
          })
        ) {
          createdCount += 1;
        }
      }
    }

    const checkinCutoff = new Date(Date.parse(`${referenceDate}T00:00:00Z`) - 30 * 86_400_000)
      .toISOString()
      .slice(0, 10);

    const stalePdis = this.db
      .prepare(`
        SELECT
          p.id AS pdi_id,
          p.title AS pdi_title,
          p.created_at AS created_at,
          e.id AS employee_id,
          e.name AS employee_name,
          e.manager_name AS manager_name,
          MAX(c.checkin_date) AS last_checkin_date
        FROM pdis p
        INNER JOIN employees e ON e.id = p.employee_id
        LEFT JOIN pdi_checkins c ON c.pdi_id = p.id
        WHERE p.status = 'active'
        GROUP BY p.id
        HAVING (last_checkin_date IS NOT NULL AND last_checkin_date <= ?)
            OR (last_checkin_date IS NULL AND substr(p.created_at, 1, 10) <= ?)
      `)
      .all(checkinCutoff, checkinCutoff) as unknown as Array<{
      pdi_id: number;
      pdi_title: string;
      employee_id: number;
      employee_name: string;
      manager_name: string;
      last_checkin_date: string | null;
    }>;

    const monthKey = referenceDate.slice(0, 7);
    for (const pdi of stalePdis) {
      if (
        this.repo.createWithOutbox({
          recipientRole: 'manager',
          recipientName: pdi.manager_name,
          kind: 'checkin_pending',
          title: `Check-in 1:1 pendente: ${pdi.employee_name}`,
          message: `O PDI "${pdi.pdi_title}" está há mais de 30 dias sem check-in registrado.`,
          link: `/pdis/${pdi.pdi_id}`,
          dedupeKey: `checkin_mgr_${pdi.pdi_id}_${monthKey}`,
        })
      ) {
        createdCount += 1;
      }
    }

    // Varredura de certificações obrigatórias vencidas ou vencendo em 30 dias
    const certRows = this.db
      .prepare(`
        SELECT
          ec.id AS cert_id,
          ec.expires_at AS expires_at,
          cr.title AS requirement_title,
          e.id AS employee_id,
          e.name AS employee_name
        FROM employee_certifications ec
        INNER JOIN compliance_requirements cr ON cr.id = ec.requirement_id
        INNER JOIN employees e ON e.id = ec.employee_id
        WHERE e.active = 1 AND cr.active = 1 AND ec.expires_at IS NOT NULL
      `)
      .all() as unknown as Array<{
      cert_id: number;
      expires_at: string;
      requirement_title: string;
      employee_id: number;
      employee_name: string;
    }>;

    for (const cert of certRows) {
      const validity = computeCertificationValidity(
        cert.expires_at,
        referenceDate,
        30,
      );
      if (validity.status === 'expired') {
        if (
          this.repo.createWithOutbox({
            recipientRole: 'employee',
            recipientName: cert.employee_name,
            recipientEmployeeId: cert.employee_id,
            kind: 'compliance_expired',
            title: `Certificação vencida: ${cert.requirement_title}`,
            message: `Sua certificação "${cert.requirement_title}" venceu em ${cert.expires_at}. Realize a reciclagem obrigatória.`,
            link: '/compliance',
            dedupeKey: `cert_expired_${cert.cert_id}_${cert.expires_at}`,
          })
        ) {
          createdCount += 1;
        }
      } else if (validity.status === 'expiring_soon') {
        if (
          this.repo.createWithOutbox({
            recipientRole: 'employee',
            recipientName: cert.employee_name,
            recipientEmployeeId: cert.employee_id,
            kind: 'compliance_expiring_soon',
            title: `Certificação vencendo em breve: ${cert.requirement_title}`,
            message: `Sua certificação "${cert.requirement_title}" vence em ${validity.daysToExpiry ?? 0} dia(s) (${cert.expires_at}).`,
            link: '/compliance',
            dedupeKey: `cert_expiring_${cert.cert_id}_${cert.expires_at}`,
          })
        ) {
          createdCount += 1;
        }
      }
    }

    // Varredura de solicitações de feedback (Pull) vencidas
    const overdueFbRequests = this.db
      .prepare(`
        SELECT
          r.id AS request_id,
          r.responder_name AS responder_name,
          r.responder_role AS responder_role,
          r.due_date AS due_date,
          e.name AS requester_name
        FROM feedback_requests r
        INNER JOIN employees e ON e.id = r.requester_employee_id
        WHERE r.status = 'pending' AND r.due_date < ? AND e.active = 1
      `)
      .all(referenceDate) as unknown as Array<{
      request_id: number;
      responder_name: string;
      responder_role: PersonaRole;
      due_date: string;
      requester_name: string;
    }>;

    for (const reqRow of overdueFbRequests) {
      if (
        this.repo.createWithOutbox({
          recipientRole: reqRow.responder_role,
          recipientName: reqRow.responder_name,
          kind: 'feedback_request_overdue',
          title: `Solicitação de feedback em atraso (${reqRow.requester_name})`,
          message: `${reqRow.requester_name} aguarda seu feedback 180° (prazo ${reqRow.due_date}).`,
          link: '/estrategia-feedback',
          dedupeKey: `fb_req_overdue_${reqRow.request_id}_${reqRow.due_date}`,
        })
      ) {
        createdCount += 1;
      }
    }

    // Feedbacks construtivos/feedforward de alta severidade sem PDI originado há >= 14 dias
    const feedbackCutoff = new Date(
      Date.parse(`${referenceDate}T00:00:00Z`) - 14 * 86_400_000,
    )
      .toISOString()
      .slice(0, 10);

    const staleActionableFeedbacks = this.db
      .prepare(`
        SELECT
          f.id AS feedback_id,
          substr(f.created_at, 1, 10) AS created_date,
          e.name AS employee_name,
          e.manager_name AS manager_name
        FROM continuous_feedbacks f
        INNER JOIN employees e ON e.id = f.employee_id
        WHERE e.active = 1
          AND f.visibility = 'shared'
          AND f.kind IN ('constructive', 'feedforward', 'coaching')
          AND f.severity = 'high'
          AND f.converted_pdi_id IS NULL
          AND f.converted_objective_id IS NULL
          AND substr(f.created_at, 1, 10) <= ?
          AND NOT EXISTS (SELECT 1 FROM feedback_pdi_links l WHERE l.feedback_id = f.id)
      `)
      .all(feedbackCutoff) as unknown as Array<{
      feedback_id: number;
      created_date: string;
      employee_name: string;
      manager_name: string;
    }>;

    for (const fbRow of staleActionableFeedbacks) {
      if (
        this.repo.createWithOutbox({
          recipientRole: 'manager',
          recipientName: fbRow.manager_name,
          kind: 'feedback_pending_pdi',
          title: `Feedback prioritário sem PDI (${fbRow.employee_name})`,
          message: `O feedback #${fbRow.feedback_id} de alta prioridade para ${fbRow.employee_name} ainda não foi desdobrado em ação de PDI.`,
          link: '/estrategia-feedback',
          dedupeKey: `fb_pending_pdi_${fbRow.feedback_id}_${fbRow.created_date}`,
        })
      ) {
        createdCount += 1;
      }
    }

    return {
      createdCount,
      checkedAt: new Date().toISOString(),
    };
  }
}

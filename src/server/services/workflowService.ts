import type { DatabaseSync } from 'node:sqlite';
import type { WorkflowTransitionInput } from '../../shared/schemas.js';
import type { PdiDetail, WorkflowAction } from '../../shared/types.js';
import {
  canTransitionPdi,
  validateBeforeSubmit,
  type WorkflowTransitionCommand,
} from '../../shared/workflow.js';
import { HttpError } from '../middleware/errorHandler.js';
import { PdiCollabRepository } from '../repositories/pdiCollabRepository.js';
import { PdiRepository } from '../repositories/pdiRepository.js';
import { NotificationService } from './notificationService.js';

const COMMAND_TO_EVENT_ACTION: Record<WorkflowTransitionCommand, WorkflowAction> = {
  submit: 'submitted',
  approve: 'approved',
  return: 'returned',
  reopen: 'reopened',
};

export interface WorkflowTransitionResult {
  pdi: PdiDetail;
  warnings: string[];
}

export class WorkflowService {
  private readonly pdiRepo: PdiRepository;
  private readonly notifications: NotificationService;

  constructor(private readonly db: DatabaseSync) {
    this.pdiRepo = new PdiRepository(db);
    this.notifications = new NotificationService(db);
  }

  transition(
    pdiId: number,
    command: WorkflowTransitionCommand,
    input: WorkflowTransitionInput,
  ): WorkflowTransitionResult {
    const pdi = this.pdiRepo.getDetail(pdiId);
    if (!pdi) {
      throw new HttpError(404, 'PDI_NOT_FOUND', 'PDI não encontrado.');
    }

    const check = canTransitionPdi(pdi.status, command, input.actorRole);
    if (!check.allowed || !check.targetStatus) {
      throw new HttpError(
        409,
        'INVALID_WORKFLOW_TRANSITION',
        check.reason ?? 'Transição de status não permitida.',
      );
    }

    if (command === 'return' && input.comment.trim().length < 3) {
      throw new HttpError(
        400,
        'COMMENT_REQUIRED',
        'Informe um comentário explicando os ajustes necessários ao devolver o PDI.',
      );
    }

    let warnings: string[] = [];
    if (command === 'submit') {
      const submitValidation = validateBeforeSubmit(pdi.objectives, pdi.model702010);
      if (!submitValidation.valid) {
        throw new HttpError(
          400,
          'PDI_INCOMPLETE_FOR_SUBMISSION',
          submitValidation.errors.join(' '),
        );
      }
      warnings = submitValidation.warnings;
    }

    const nowIso = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      this.db
        .prepare('UPDATE pdis SET status = ?, updated_at = ? WHERE id = ?')
        .run(check.targetStatus, nowIso, pdiId);

      this.db
        .prepare(`
          INSERT INTO pdi_workflow_events
            (pdi_id, action, from_status, to_status, actor_name, actor_role, comment, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          pdiId,
          COMMAND_TO_EVENT_ACTION[command],
          pdi.status,
          check.targetStatus,
          input.actorName,
          input.actorRole,
          input.comment,
          nowIso,
        );

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    if (command === 'submit') {
      this.notifications.notifyPdiSubmitted({
        pdiId: pdi.id,
        pdiTitle: pdi.title,
        employeeName: pdi.employee.name,
        managerName: pdi.employee.managerName,
      });
    } else if (command === 'approve') {
      this.notifications.notifyPdiApproved({
        pdiId: pdi.id,
        pdiTitle: pdi.title,
        employeeId: pdi.employee.id,
        employeeName: pdi.employee.name,
        managerName: input.actorName,
        comment: input.comment,
      });
    } else if (command === 'return') {
      this.notifications.notifyPdiReturned({
        pdiId: pdi.id,
        pdiTitle: pdi.title,
        employeeId: pdi.employee.id,
        employeeName: pdi.employee.name,
        managerName: input.actorName,
        comment: input.comment,
      });
    }

    const updated = this.pdiRepo.getDetail(pdiId)!;
    const collab = new PdiCollabRepository(this.db);
    collab.createVersionSnapshot(
      pdiId,
      COMMAND_TO_EVENT_ACTION[command],
      input.actorName,
      input.actorRole,
    );
    return { pdi: updated, warnings };
  }
}

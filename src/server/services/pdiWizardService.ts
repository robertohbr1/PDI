import type { DatabaseSync } from 'node:sqlite';
import type { PdiWizardCreateInput } from '../../shared/journeySchemas.js';
import type { PdiDetail } from '../../shared/types.js';
import { HttpError } from '../middleware/errorHandler.js';
import { CycleRepository } from '../repositories/cycleRepository.js';
import { EmployeeRepository } from '../repositories/employeeRepository.js';
import { PdiCollabRepository } from '../repositories/pdiCollabRepository.js';
import { PdiRepository } from '../repositories/pdiRepository.js';
import { WorkflowService } from './workflowService.js';

export class PdiWizardService {
  private readonly employees: EmployeeRepository;
  private readonly cycles: CycleRepository;
  private readonly pdiRepo: PdiRepository;
  private readonly collabRepo: PdiCollabRepository;
  private readonly workflow: WorkflowService;

  constructor(private readonly db: DatabaseSync) {
    this.employees = new EmployeeRepository(db);
    this.cycles = new CycleRepository(db);
    this.pdiRepo = new PdiRepository(db);
    this.collabRepo = new PdiCollabRepository(db);
    this.workflow = new WorkflowService(db);
  }

  createFromWizard(input: PdiWizardCreateInput): { pdi: PdiDetail; warnings: string[] } {
    const employee = this.employees.getById(input.employeeId);
    if (!employee) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }
    const cycle = this.cycles.getById(input.cycleId);
    if (!cycle) {
      throw new HttpError(404, 'CYCLE_NOT_FOUND', 'Ciclo não encontrado.');
    }

    const nowIso = new Date().toISOString();
    let createdPdiId = 0;

    this.db.exec('BEGIN');
    try {
      const pdiRes = this.db
        .prepare(`
          INSERT INTO pdis (
            employee_id, cycle_id, title, career_goal, strengths, improvement_areas,
            career_aspirations, motivators, energy_drainers, plan_type, created_by_role, status, created_at, updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?)
        `)
        .run(
          input.employeeId,
          input.cycleId,
          input.title,
          input.careerGoal,
          input.strengths,
          input.improvementAreas,
          input.careerAspirations,
          input.motivators,
          input.energyDrainers,
          input.planType,
          input.actorRole,
          nowIso,
          nowIso,
        );
      createdPdiId = Number(pdiRes.lastInsertRowid);

      this.db
        .prepare(`
          INSERT INTO pdi_workflow_events (pdi_id, action, from_status, to_status, actor_name, actor_role, comment, created_at)
          VALUES (?, 'created', '', 'draft', ?, ?, ?, ?)
        `)
        .run(
          createdPdiId,
          input.actorName,
          input.actorRole,
          'PDI criado via Wizard autoral do avaliado.',
          nowIso,
        );

      const insertObj = this.db.prepare(`
        INSERT INTO pdi_objectives (
          pdi_id, title, competency, competency_id, okr_id, category, success_indicator, priority, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertAction = this.db.prepare(`
        INSERT INTO pdi_actions (
          objective_id, title, description, model_70_20_10, due_date, status, progress,
          evidence_notes, training_id, mentor_employee_id, estimated_cost, completed_at, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, ?, 'not_started', 0, '', ?, ?, ?, NULL, ?, ?)
      `);

      for (const obj of input.objectives) {
        const objRes = insertObj.run(
          createdPdiId,
          obj.title,
          obj.competency,
          obj.competencyId ?? null,
          obj.okrId ?? null,
          obj.category,
          obj.successIndicator,
          obj.priority,
          nowIso,
          nowIso,
        );
        const objectiveId = Number(objRes.lastInsertRowid);
        for (const act of obj.actions) {
          insertAction.run(
            objectiveId,
            act.title,
            act.description ?? '',
            act.model702010,
            act.dueDate,
            act.trainingId ?? null,
            act.mentorEmployeeId ?? null,
            act.estimatedCost ?? 0,
            nowIso,
            nowIso,
          );
        }
      }

      const insertSupport = this.db.prepare(`
        INSERT INTO pdi_support_commitments (
          pdi_id, category, description, status, owner_name, manager_notes, due_date, created_at, updated_at
        )
        VALUES (?, ?, ?, 'requested', ?, '', ?, ?, ?)
      `);
      for (const support of input.supportCommitments) {
        insertSupport.run(
          createdPdiId,
          support.category,
          support.description,
          employee.managerName,
          support.dueDate ?? null,
          nowIso,
          nowIso,
        );
      }

      if (input.backlogItemIds.length > 0) {
        const updateBacklog = this.db.prepare(`
          UPDATE development_backlog_items
          SET status = 'converted_to_pdi', converted_pdi_id = ?, updated_at = ?
          WHERE id = ? AND employee_id = ?
        `);
        for (const backlogId of input.backlogItemIds) {
          updateBacklog.run(createdPdiId, nowIso, backlogId, input.employeeId);
        }
      }

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    this.collabRepo.createVersionSnapshot(
      createdPdiId,
      'wizard_created',
      input.actorName,
      input.actorRole,
    );

    if (input.submitAfterCreate) {
      return this.workflow.transition(createdPdiId, 'submit', {
        actorName: input.actorName,
        actorRole: input.actorRole,
        comment: 'Enviado automaticamente após conclusão do Wizard de criação.',
      });
    }

    return {
      pdi: this.pdiRepo.getDetail(createdPdiId)!,
      warnings: [],
    };
  }
}

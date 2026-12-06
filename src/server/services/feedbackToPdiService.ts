import type { DatabaseSync } from 'node:sqlite';
import { canAcceptMentorship } from '../../shared/enterpriseOpsRules.js';
import { groupFeedbacksForPdi } from '../../shared/feedbackCoach.js';
import type {
  ParsedConvertFeedbackToObjectiveInput,
  ParsedGeneratePdiFromFeedbacksInput,
} from '../../shared/feedbackSchemas.js';
import type { ContinuousFeedback } from '../../shared/feedbackTypes.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import {
  buildPracticeSuggestions,
  scoreMentorForCompetency,
  scoreTrainingForCompetency,
} from '../../shared/recommendationRules.js';
import { addDaysIsoDate } from '../../shared/templateInstantiation.js';
import type {
  CompetencyCategory,
  PdiDetail,
  PdiObjectiveWithActions,
  PriorityLevel,
} from '../../shared/types.js';
import { HttpError } from '../middleware/errorHandler.js';
import { NotificationService } from '../services/notificationService.js';
import { AuditRepository } from '../repositories/auditRepository.js';
import { CycleRepository } from '../repositories/cycleRepository.js';
import { EmployeeRepository } from '../repositories/employeeRepository.js';
import { FeedbackRepository } from '../repositories/feedbackRepository.js';
import { LearningRepository } from '../repositories/learningRepository.js';
import { PdiContentRepository } from '../repositories/pdiContentRepository.js';
import { PdiRepository } from '../repositories/pdiRepository.js';

export class FeedbackToPdiService {
  private readonly feedbacks: FeedbackRepository;
  private readonly employees: EmployeeRepository;
  private readonly cycles: CycleRepository;
  private readonly pdiRepo: PdiRepository;
  private readonly pdiContent: PdiContentRepository;
  private readonly learning: LearningRepository;
  private readonly notifications: NotificationService;
  private readonly audit: AuditRepository;

  constructor(private readonly db: DatabaseSync) {
    this.feedbacks = new FeedbackRepository(db);
    this.employees = new EmployeeRepository(db);
    this.cycles = new CycleRepository(db);
    this.pdiRepo = new PdiRepository(db);
    this.pdiContent = new PdiContentRepository(db);
    this.learning = new LearningRepository(db);
    this.notifications = new NotificationService(db);
    this.audit = new AuditRepository(db);
  }

  private resolveRemainingBudget(
    department: string,
    cycleId: number,
  ): number | null {
    const budgets = this.learning.listDepartmentBudgets(cycleId);
    const deptBudget = budgets.find((b) => b.department === department);
    if (!deptBudget || !deptBudget.hasBudgetRecord) {
      return null;
    }
    return deptBudget.remainingAmount;
  }

  private create702010ActionsForFeedbackGroup(params: {
    objectiveId: number;
    employeeId: number;
    employeeDepartment: string;
    competencyId: number | null;
    competencyName: string;
    category: CompetencyCategory;
    feedforwardText: string;
    impactText: string;
    startDate: string;
    includeBudgetFriendlyOnly: boolean;
    remainingBudget: number | null;
  }): number | null {
    let budget = params.remainingBudget;

    // 70% Prática no trabalho: prioriza o Feedforward explícito do feedback
    const practiceTitle = params.feedforwardText
      ? `Prática 70% (Feedforward): ${params.feedforwardText.slice(0, 110)}`
      : `Aplicar ${params.competencyName} em entrega real do ciclo`;
    const practiceDescription = params.feedforwardText
      ? `${params.feedforwardText} — Impacto esperado: ${params.impactText}`
      : (buildPracticeSuggestions(
          {
            id: params.competencyId ?? 0,
            name: params.competencyName,
            category: params.category,
          },
          4,
          [],
        )[0]?.description ??
        `Aplicar ${params.competencyName} no dia a dia e registrar evidências.`);

    this.pdiContent.createAction(params.objectiveId, {
      title: practiceTitle,
      description: practiceDescription,
      model702010: '70_experience',
      dueDate: addDaysIsoDate(params.startDate, 30),
      status: 'not_started',
      progress: 0,
      evidenceNotes: '',
      trainingId: null,
      mentorEmployeeId: null,
      estimatedCost: 0,
    });

    // 20% Aprendizagem social: busca mentor com capacidade disponível (respeitando maxMentees)
    const mentors = this.learning
      .listMentors()
      .filter((m) => canAcceptMentorship(m.acceptedRequestCount, m.maxMentees));

    const scoredMentor = mentors
      .map((m) =>
        scoreMentorForCompetency(
          m,
          { name: params.competencyName, category: params.category },
          params.employeeId,
          params.employeeDepartment,
        ),
      )
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort(
        (a, b) =>
          b.score - a.score ||
          a.activeMentorshipCount - b.activeMentorshipCount,
      )[0];

    this.pdiContent.createAction(params.objectiveId, {
      title: scoredMentor
        ? `Mentoria / Shadowing com ${scoredMentor.name}`
        : `Sessões 1:1 de acompanhamento sobre ${params.competencyName}`,
      description: scoredMentor
        ? `Realizar 3 encontros práticos sobre ${params.competencyName} (${scoredMentor.matchReason}).`
        : `Acompanhar aplicação prática de ${params.competencyName} nos rituais quinzenais 1:1.`,
      model702010: '20_social',
      dueDate: addDaysIsoDate(params.startDate, 45),
      status: 'not_started',
      progress: 0,
      evidenceNotes: '',
      trainingId: null,
      mentorEmployeeId: scoredMentor?.employeeId ?? null,
      estimatedCost: 0,
    });

    // 10% Aprendizagem formal: busca treinamento compatível do catálogo
    const trainings = this.learning.listTrainings(true);
    const candidateTrainings = trainings
      .map((t) =>
        scoreTrainingForCompetency(
          t,
          {
            id: params.competencyId ?? 0,
            name: params.competencyName,
            category: params.category,
          },
          budget,
        ),
      )
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => b.score - a.score || a.cost - b.cost);

    const chosenTraining = params.includeBudgetFriendlyOnly
      ? candidateTrainings.find(
          (t) => t.cost === 0 || budget === null || t.cost <= budget,
        )
      : candidateTrainings[0];

    if (chosenTraining) {
      if (budget !== null && chosenTraining.cost > 0) {
        budget = Math.max(0, budget - chosenTraining.cost);
      }
      this.pdiContent.createAction(params.objectiveId, {
        title: `Concluir: ${chosenTraining.title}`,
        description: `${chosenTraining.provider} (${chosenTraining.workloadHours}h) — ${chosenTraining.matchReason}.`,
        model702010: '10_formal',
        dueDate: addDaysIsoDate(params.startDate, 60),
        status: 'not_started',
        progress: 0,
        evidenceNotes: '',
        trainingId: chosenTraining.trainingId,
        mentorEmployeeId: null,
        estimatedCost: chosenTraining.cost,
      });
    } else {
      this.pdiContent.createAction(params.objectiveId, {
        title: `Estudo dirigido e síntese prática em ${params.competencyName}`,
        description:
          'Selecionar referência técnica ou curso curto e compartilhar aprendizados com o gestor.',
        model702010: '10_formal',
        dueDate: addDaysIsoDate(params.startDate, 60),
        status: 'not_started',
        progress: 0,
        evidenceNotes: '',
        trainingId: null,
        mentorEmployeeId: null,
        estimatedCost: 0,
      });
    }

    return budget;
  }

  convertFeedbackToObjective(
    feedbackId: number,
    input: ParsedConvertFeedbackToObjectiveInput,
  ): { feedback: ContinuousFeedback; objective: PdiObjectiveWithActions } {
    const feedback = this.feedbacks.getFeedbackById(feedbackId);
    if (!feedback) {
      throw new HttpError(404, 'FEEDBACK_NOT_FOUND', 'Feedback não encontrado.');
    }
    if (feedback.visibility === 'draft') {
      throw new HttpError(
        409,
        'FEEDBACK_DRAFT_CANNOT_CONVERT',
        'Publique o rascunho de feedback antes de vinculá-lo a um PDI.',
      );
    }

    const targetPdi = this.pdiRepo.getDetail(input.pdiId);
    if (!targetPdi) {
      throw new HttpError(404, 'PDI_NOT_FOUND', 'PDI não encontrado.');
    }

    const compMeta = feedback.competencyId
      ? (this.db
          .prepare('SELECT id, name, category FROM competencies WHERE id = ?')
          .get(feedback.competencyId) as
          | { id: number; name: string; category: CompetencyCategory }
          | undefined)
      : undefined;

    const compName = compMeta?.name ?? 'Desenvolvimento Contínuo';
    const category = compMeta?.category ?? 'behavioral';
    const title =
      input.title ?? `Desenvolver ${compName} a partir de feedback`;
    const indicator =
      input.successIndicator ??
      (feedback.feedforward.trim().length > 0
        ? `Aplicar plano acordado: ${feedback.feedforward}`
        : `Superar impacto apontado: ${feedback.impact}`);

    const nowIso = new Date().toISOString();
    const today = getTodayIsoDate();

    this.db.exec('BEGIN');
    let objectiveId = 0;
    try {
      const createdObj = this.pdiContent.createObjective(input.pdiId, {
        title,
        competency: compName,
        competencyId: compMeta?.id ?? null,
        okrId: input.okrId ?? null,
        category,
        successIndicator: indicator,
        priority: input.priority,
      });

      if (!createdObj) {
        throw new HttpError(404, 'PDI_NOT_FOUND', 'PDI não encontrado.');
      }
      objectiveId = createdObj.id;

      if (input.autoGenerate702010) {
        const remainingBudget = this.resolveRemainingBudget(
          targetPdi.employee.department,
          targetPdi.cycle.id,
        );
        this.create702010ActionsForFeedbackGroup({
          objectiveId,
          employeeId: targetPdi.employee.id,
          employeeDepartment: targetPdi.employee.department,
          competencyId: compMeta?.id ?? null,
          competencyName: compName,
          category,
          feedforwardText: feedback.feedforward,
          impactText: feedback.impact,
          startDate: today,
          includeBudgetFriendlyOnly: true,
          remainingBudget,
        });
      }

      this.db
        .prepare(`
          UPDATE continuous_feedbacks
          SET converted_objective_id = ?, converted_pdi_id = ?, updated_at = ?
          WHERE id = ?
        `)
        .run(objectiveId, input.pdiId, nowIso, feedbackId);

      this.db
        .prepare(`
          INSERT INTO feedback_pdi_links (feedback_id, pdi_id, objective_id, link_type, created_at)
          VALUES (?, ?, ?, 'objective', ?)
        `)
        .run(feedbackId, input.pdiId, objectiveId, nowIso);

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    const updatedPdi = this.pdiRepo.getDetail(input.pdiId);
    const hydratedObjective = updatedPdi?.objectives.find(
      (o) => o.id === objectiveId,
    );
    if (!hydratedObjective) {
      throw new HttpError(
        500,
        'OBJECTIVE_LOAD_FAILED',
        'Erro ao recarregar objetivo convertido.',
      );
    }

    this.audit.record({
      entityType: 'feedback',
      entityId: feedbackId,
      action: 'feedback_converted_objective',
      actorName: targetPdi.employee.managerName,
      actorRole: 'manager',
      summary: `Converteu feedback #${feedbackId} no objetivo "${hydratedObjective.title}" do PDI #${input.pdiId}.`,
      metadata: {
        pdiId: input.pdiId,
        objectiveId,
        autoGenerate702010: input.autoGenerate702010,
      },
    });

    return {
      feedback: this.feedbacks.getFeedbackById(feedbackId)!,
      objective: hydratedObjective,
    };
  }

  generatePdiFromFeedbacks(
    input: ParsedGeneratePdiFromFeedbacksInput,
  ): PdiDetail {
    const employee = this.employees.getById(input.employeeId);
    if (!employee) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }

    const cycle = this.cycles.getById(input.cycleId);
    if (!cycle) {
      throw new HttpError(404, 'CYCLE_NOT_FOUND', 'Ciclo não encontrado.');
    }

    const uniqueIds = Array.from(new Set(input.feedbackIds));
    const selectedFeedbacks: ContinuousFeedback[] = [];
    for (const fbId of uniqueIds) {
      const fb = this.feedbacks.getFeedbackById(fbId);
      if (!fb) {
        throw new HttpError(
          404,
          'FEEDBACK_NOT_FOUND',
          `Feedback #${fbId} não encontrado.`,
        );
      }
      if (fb.employeeId !== employee.id) {
        throw new HttpError(
          400,
          'FEEDBACK_EMPLOYEE_MISMATCH',
          `O feedback #${fbId} pertence a outro colaborador e não pode ser agrupado neste PDI.`,
        );
      }
      if (fb.visibility === 'draft') {
        throw new HttpError(
          409,
          'FEEDBACK_DRAFT_CANNOT_GENERATE_PDI',
          `O feedback #${fbId} ainda está em rascunho. Publique-o antes de gerar o PDI.`,
        );
      }
      selectedFeedbacks.push(fb);
    }

    // Buscar reconhecimentos compartilhados para preencher Pontos Fortes
    let strengthsText = '';
    if (input.includeRecognitionsAsStrengths) {
      const recognitions = this.feedbacks
        .listFeedbacks({
          employeeId: employee.id,
          kind: 'recognition',
          viewerRole: 'employee',
        })
        .slice(0, 3);
      if (recognitions.length > 0) {
        strengthsText = recognitions
          .map(
            (r) =>
              `${r.competencyName ? `[${r.competencyName}] ` : ''}${r.behavior} (${r.impact})`,
          )
          .join(' | ');
      }
    }

    const groups = groupFeedbacksForPdi(selectedFeedbacks);
    const improvementAreas = groups
      .map(
        (g) =>
          `${g.competencyName}: ${g.feedbacks.map((f) => f.feedforward || f.impact).join('; ')}`,
      )
      .join(' | ')
      .slice(0, 1200);

    const startDate = input.startDate ?? getTodayIsoDate();
    const defaultTitle = `PDI Originado de Feedbacks — ${employee.name} (${cycle.name})`;
    const defaultGoal = `Transformar ${selectedFeedbacks.length} feedback(s) contínuo(s) em evolução prática nas competências prioritárias (${groups.map((g) => g.competencyName).join(', ')}).`;

    const compRows = this.db
      .prepare('SELECT id, name, category FROM competencies')
      .all() as unknown as Array<{
      id: number;
      name: string;
      category: CompetencyCategory;
    }>;
    const compMap = new Map(compRows.map((c) => [c.id, c]));

    const nowIso = new Date().toISOString();
    let createdPdiId = 0;

    this.db.exec('BEGIN');
    try {
      const pdi = this.pdiRepo.createPdi({
        employeeId: employee.id,
        cycleId: cycle.id,
        title: (input.title ?? defaultTitle).slice(0, 160),
        careerGoal: (input.careerGoal ?? defaultGoal).slice(0, 500),
        strengths: strengthsText.slice(0, 1500),
        improvementAreas,
        planType: input.planType,
        status: 'draft',
        actorName: input.actorName,
        actorRole: input.actorRole,
      });
      createdPdiId = pdi.id;

      let remainingBudget = this.resolveRemainingBudget(
        employee.department,
        cycle.id,
      );

      for (const group of groups) {
        const compMeta = group.competencyId
          ? compMap.get(group.competencyId)
          : undefined;
        const category = compMeta?.category ?? 'behavioral';
        const priority: PriorityLevel =
          group.highestSeverity === 'high'
            ? 'high'
            : group.highestSeverity === 'medium'
              ? 'medium'
              : 'low';

        const combinedFeedforward = group.feedbacks
          .map((f) => f.feedforward.trim())
          .filter((txt) => txt.length > 0)
          .join(' | ');
        const combinedImpact = group.feedbacks
          .map((f) => f.impact.trim())
          .join(' | ');

        const objective = this.pdiContent.createObjective(pdi.id, {
          title: group.suggestedObjectiveTitle.slice(0, 180),
          competency: group.competencyName,
          competencyId: group.competencyId,
          okrId: input.okrId ?? null,
          category,
          successIndicator: (
            combinedFeedforward ||
            `Evidenciar evolução após feedbacks: ${combinedImpact}`
          ).slice(0, 500),
          priority,
        });

        if (!objective) continue;

        if (input.autoGenerate702010) {
          remainingBudget = this.create702010ActionsForFeedbackGroup({
            objectiveId: objective.id,
            employeeId: employee.id,
            employeeDepartment: employee.department,
            competencyId: group.competencyId,
            competencyName: group.competencyName,
            category,
            feedforwardText: combinedFeedforward,
            impactText: combinedImpact,
            startDate,
            includeBudgetFriendlyOnly: input.includeBudgetFriendlyOnly,
            remainingBudget,
          });
        }

        for (const fb of group.feedbacks) {
          this.db
            .prepare(`
              INSERT INTO feedback_pdi_links (feedback_id, pdi_id, objective_id, link_type, created_at)
              VALUES (?, ?, ?, 'origin_pdi', ?)
            `)
            .run(fb.id, pdi.id, objective.id, nowIso);

          this.db
            .prepare(`
              UPDATE continuous_feedbacks
              SET
                converted_pdi_id = COALESCE(converted_pdi_id, ?),
                converted_objective_id = COALESCE(converted_objective_id, ?),
                updated_at = ?
              WHERE id = ?
            `)
            .run(pdi.id, objective.id, nowIso, fb.id);
        }
      }

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    const detail = this.pdiRepo.getDetail(createdPdiId);
    if (!detail) {
      throw new HttpError(
        500,
        'PDI_GENERATION_FAILED',
        'Erro ao carregar PDI gerado a partir dos feedbacks.',
      );
    }

    this.notifications.notifyPdiCreatedFromFeedback({
      pdiId: detail.id,
      pdiTitle: detail.title,
      employeeId: employee.id,
      employeeName: employee.name,
      actorName: input.actorName,
      feedbackCount: selectedFeedbacks.length,
    });

    this.audit.record({
      entityType: 'pdi',
      entityId: detail.id,
      action: 'feedback_pdi_generated',
      actorName: input.actorName,
      actorRole: input.actorRole,
      summary: `Gerou PDI #${detail.id} (${detail.objectives.length} objetivo(s)) a partir de ${selectedFeedbacks.length} feedback(s) para ${employee.name}.`,
      metadata: {
        feedbackIds: uniqueIds,
        autoGenerate702010: input.autoGenerate702010,
      },
    });

    return detail;
  }
}

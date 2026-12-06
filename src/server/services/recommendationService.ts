import type { DatabaseSync } from 'node:sqlite';
import {
  classifyCareerMove,
  computeCareerReadiness,
  computeCompetencyAdherence,
} from '../../shared/careerPathRules.js';
import type { GeneratePdiFromCareerPathInput } from '../../shared/careerPathSchemas.js';
import type {
  CareerPathSimulation,
  CareerTargetOption,
  TargetCompetencyComparison,
} from '../../shared/careerPathTypes.js';
import { computeCompetencyGap } from '../../shared/competencyGap.js';
import { getTodayIsoDate } from '../../shared/pdiMetrics.js';
import {
  buildPracticeSuggestions,
  evaluate702010BalanceAlerts,
  scoreMentorForCompetency,
  scoreTrainingForCompetency,
  type TemplatePracticeSource,
} from '../../shared/recommendationRules.js';
import type {
  CareerSimulationResponse,
  CompetencyRecommendation,
  EmployeeRecommendationBundle,
  PdiRecommendationBundle,
} from '../../shared/recommendationTypes.js';
import { addDaysIsoDate } from '../../shared/templateInstantiation.js';
import type { CompetencyCategory, PdiDetail } from '../../shared/types.js';
import { HttpError } from '../middleware/errorHandler.js';
import { AssessmentRepository } from '../repositories/assessmentRepository.js';
import { CatalogRepository } from '../repositories/catalogRepository.js';
import { CycleRepository } from '../repositories/cycleRepository.js';
import { EmployeeRepository } from '../repositories/employeeRepository.js';
import { LearningRepository } from '../repositories/learningRepository.js';
import { PdiContentRepository } from '../repositories/pdiContentRepository.js';
import { PdiRepository } from '../repositories/pdiRepository.js';
import { TemplateRepository } from '../repositories/templateRepository.js';

interface AssessmentPair {
  selfLevel: number | null;
  managerLevel: number | null;
}

export class RecommendationService {
  private readonly employees: EmployeeRepository;
  private readonly cycles: CycleRepository;
  private readonly catalog: CatalogRepository;
  private readonly assessments: AssessmentRepository;
  private readonly learning: LearningRepository;
  private readonly templates: TemplateRepository;
  private readonly pdiRepo: PdiRepository;
  private readonly pdiContentRepo: PdiContentRepository;

  constructor(private readonly db: DatabaseSync) {
    this.employees = new EmployeeRepository(db);
    this.cycles = new CycleRepository(db);
    this.catalog = new CatalogRepository(db);
    this.assessments = new AssessmentRepository(db);
    this.learning = new LearningRepository(db);
    this.templates = new TemplateRepository(db);
    this.pdiRepo = new PdiRepository(db);
    this.pdiContentRepo = new PdiContentRepository(db);
  }

  private getEmployeeAssessmentsMap(employeeId: number): Map<number, AssessmentPair> {
    const rows = this.db
      .prepare(
        'SELECT competency_id, self_level, manager_level FROM employee_competency_assessments WHERE employee_id = ?',
      )
      .all(employeeId) as unknown as Array<{
      competency_id: number;
      self_level: number | null;
      manager_level: number | null;
    }>;

    const map = new Map<number, AssessmentPair>();
    for (const row of rows) {
      map.set(row.competency_id, {
        selfLevel: row.self_level,
        managerLevel: row.manager_level,
      });
    }
    return map;
  }

  private resolveDepartmentBudget(
    department: string,
    cycleId?: number,
  ): {
    cycleId: number | null;
    cycleName: string | null;
    remainingAmount: number | null;
    hasBudgetConfigured: boolean;
  } {
    const budgets = this.learning.listDepartmentBudgets(cycleId);
    const firstBudget = budgets[0];
    if (!firstBudget) {
      return {
        cycleId: cycleId ?? null,
        cycleName: null,
        remainingAmount: null,
        hasBudgetConfigured: false,
      };
    }

    const deptBudget = budgets.find((b) => b.department === department);
    if (!deptBudget || !deptBudget.hasBudgetRecord) {
      return {
        cycleId: firstBudget.cycleId,
        cycleName: firstBudget.cycleName,
        remainingAmount: null,
        hasBudgetConfigured: false,
      };
    }

    return {
      cycleId: deptBudget.cycleId,
      cycleName: deptBudget.cycleName,
      remainingAmount: deptBudget.remainingAmount,
      hasBudgetConfigured: true,
    };
  }

  private buildTemplatePracticeByCompetency(): Map<number, TemplatePracticeSource[]> {
    const map = new Map<number, TemplatePracticeSource[]>();
    const allTemplates = this.templates.list();

    for (const tpl of allTemplates) {
      for (const obj of tpl.content.objectives) {
        if (!obj.competencyId) continue;
        const list = map.get(obj.competencyId) ?? [];
        for (const action of obj.actions) {
          if (action.model702010 === '70_experience') {
            list.push({
              title: action.title,
              description: action.description,
              templateName: tpl.name,
              dueOffsetDays: action.dueOffsetDays,
            });
          }
        }
        map.set(obj.competencyId, list);
      }
    }

    return map;
  }

  private buildCompetencyRecommendations(params: {
    employeeId: number;
    employeeDepartment: string;
    targetDepartment: string;
    remainingBudget: number | null;
    targets: ReadonlyArray<{
      competencyId: number;
      competencyName: string;
      category: CompetencyCategory;
      expectedLevel: number;
      effectiveLevel: number | null;
      gap: number;
    }>;
  }): CompetencyRecommendation[] {
    const trainings = this.learning.listTrainings(true);
    const mentors = this.learning.listMentors();
    const templatePracticeMap = this.buildTemplatePracticeByCompetency();

    return params.targets.map((target) => {
      const trainings10 = trainings
        .map((t) =>
          scoreTrainingForCompetency(
            t,
            {
              id: target.competencyId,
              name: target.competencyName,
              category: target.category,
            },
            params.remainingBudget,
          ),
        )
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => b.score - a.score || a.cost - b.cost)
        .slice(0, 3);

      const mentors20 = mentors
        .map((m) =>
          scoreMentorForCompetency(
            m,
            {
              name: target.competencyName,
              category: target.category,
            },
            params.employeeId,
            params.targetDepartment,
          ),
        )
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort(
          (a, b) =>
            b.score - a.score ||
            a.activeMentorshipCount - b.activeMentorshipCount ||
            a.name.localeCompare(b.name),
        )
        .slice(0, 3);

      const practice70 = buildPracticeSuggestions(
        {
          id: target.competencyId,
          name: target.competencyName,
          category: target.category,
        },
        target.expectedLevel,
        templatePracticeMap.get(target.competencyId) ?? [],
      );

      return {
        competencyId: target.competencyId,
        competencyName: target.competencyName,
        category: target.category,
        expectedLevel: target.expectedLevel,
        effectiveLevel: target.effectiveLevel,
        gap: target.gap,
        practice70,
        mentors20,
        trainings10,
      };
    });
  }

  private buildSimulation(
    employeeId: number,
    targetPositionId: number,
  ): CareerPathSimulation {
    const employee = this.employees.getById(employeeId);
    if (!employee) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }

    const positions = this.catalog.listPositions();
    const targetPosition = positions.find((p) => p.id === targetPositionId);
    if (!targetPosition) {
      throw new HttpError(404, 'POSITION_NOT_FOUND', 'Cargo-alvo não encontrado.');
    }

    const currentPosition =
      employee.positionId !== null
        ? (positions.find((p) => p.id === employee.positionId) ?? null)
        : null;

    const currentExpectedMap = new Map<number, number>(
      (currentPosition?.competencies ?? []).map((c) => [
        c.competencyId,
        c.expectedLevel,
      ]),
    );
    const assessMap = this.getEmployeeAssessmentsMap(employeeId);

    const items: TargetCompetencyComparison[] = targetPosition.competencies.map(
      (comp) => {
        const assess = assessMap.get(comp.competencyId);
        const selfLevel = assess?.selfLevel ?? null;
        const managerLevel = assess?.managerLevel ?? null;
        const { effectiveLevel } = computeCompetencyGap(
          comp.expectedLevel,
          selfLevel,
          managerLevel,
        );
        const adherence = computeCompetencyAdherence(
          comp.expectedLevel,
          effectiveLevel,
        );

        return {
          competencyId: comp.competencyId,
          competencyName: comp.competencyName,
          category: comp.category,
          targetExpectedLevel: comp.expectedLevel,
          currentExpectedLevel: currentExpectedMap.get(comp.competencyId) ?? null,
          selfLevel,
          managerLevel,
          effectiveLevel,
          gap: adherence.gap,
          meetsTarget: adherence.meetsTarget,
          adherencePercent: adherence.adherencePercent,
        };
      },
    );

    const sortedItems = items.sort(
      (a, b) => b.gap - a.gap || a.competencyName.localeCompare(b.competencyName),
    );
    const summary = computeCareerReadiness(sortedItems);
    const moveType = classifyCareerMove(
      {
        positionId: currentPosition?.id ?? null,
        trackId: currentPosition?.trackId ?? null,
        levelOrder: currentPosition?.levelOrder ?? null,
        department: currentPosition?.department ?? employee.department,
      },
      {
        positionId: targetPosition.id,
        trackId: targetPosition.trackId,
        levelOrder: targetPosition.levelOrder,
        department: targetPosition.department,
      },
    );

    return {
      employeeId: employee.id,
      employeeName: employee.name,
      employeeDepartment: employee.department,
      currentPositionId: currentPosition?.id ?? null,
      currentPositionName: currentPosition?.name ?? null,
      currentTrackId: currentPosition?.trackId ?? null,
      currentTrackName: currentPosition?.trackName ?? null,
      currentLevelOrder: currentPosition?.levelOrder ?? null,
      targetPositionId: targetPosition.id,
      targetPositionName: targetPosition.name,
      targetDepartment: targetPosition.department,
      targetTrackId: targetPosition.trackId,
      targetTrackName: targetPosition.trackName,
      targetLevelOrder: targetPosition.levelOrder,
      targetIsCritical: targetPosition.isCritical,
      moveType,
      readinessPercent: summary.readinessPercent,
      metCount: summary.metCount,
      gapCount: summary.gapCount,
      averageGap: summary.averageGap,
      items: sortedItems,
    };
  }

  listCareerTargetOptions(employeeId: number): CareerTargetOption[] {
    const employee = this.employees.getById(employeeId);
    if (!employee) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }

    const positions = this.catalog.listPositions();
    const currentPosition =
      employee.positionId !== null
        ? (positions.find((p) => p.id === employee.positionId) ?? null)
        : null;
    const assessMap = this.getEmployeeAssessmentsMap(employeeId);

    const options: CareerTargetOption[] = positions.map((target) => {
      const comparisons = target.competencies.map((comp) => {
        const assess = assessMap.get(comp.competencyId);
        const { effectiveLevel } = computeCompetencyGap(
          comp.expectedLevel,
          assess?.selfLevel ?? null,
          assess?.managerLevel ?? null,
        );
        const adherence = computeCompetencyAdherence(
          comp.expectedLevel,
          effectiveLevel,
        );
        return {
          targetExpectedLevel: comp.expectedLevel,
          effectiveLevel,
          gap: adherence.gap,
          meetsTarget: adherence.meetsTarget,
        };
      });

      const readiness = computeCareerReadiness(comparisons);
      const moveType = classifyCareerMove(
        {
          positionId: currentPosition?.id ?? null,
          trackId: currentPosition?.trackId ?? null,
          levelOrder: currentPosition?.levelOrder ?? null,
          department: currentPosition?.department ?? employee.department,
        },
        {
          positionId: target.id,
          trackId: target.trackId,
          levelOrder: target.levelOrder,
          department: target.department,
        },
      );

      return {
        positionId: target.id,
        positionName: target.name,
        department: target.department,
        trackId: target.trackId,
        trackName: target.trackName,
        levelOrder: target.levelOrder,
        isCritical: target.isCritical,
        moveType,
        readinessPercent: readiness.readinessPercent,
        gapCount: readiness.gapCount,
        competencyCount: target.competencies.length,
      };
    });

    const movePriority: Record<CareerTargetOption['moveType'], number> = {
      vertical: 0,
      lateral: 1,
      cross_department: 2,
      same_role: 3,
    };

    return options.sort(
      (a, b) =>
        movePriority[a.moveType] - movePriority[b.moveType] ||
        b.readinessPercent - a.readinessPercent ||
        a.positionName.localeCompare(b.positionName),
    );
  }

  simulateCareerPath(
    employeeId: number,
    targetPositionId: number,
    cycleId?: number,
  ): CareerSimulationResponse {
    const simulation = this.buildSimulation(employeeId, targetPositionId);
    const budget = this.resolveDepartmentBudget(
      simulation.employeeDepartment,
      cycleId,
    );

    const gapItems = simulation.items.filter((item) => item.gap > 0);
    const recommendations = this.buildCompetencyRecommendations({
      employeeId: simulation.employeeId,
      employeeDepartment: simulation.employeeDepartment,
      targetDepartment: simulation.targetDepartment,
      remainingBudget: budget.remainingAmount,
      targets: gapItems.map((item) => ({
        competencyId: item.competencyId,
        competencyName: item.competencyName,
        category: item.category,
        expectedLevel: item.targetExpectedLevel,
        effectiveLevel: item.effectiveLevel,
        gap: item.gap,
      })),
    });

    return {
      simulation,
      remainingDepartmentBudget: budget.remainingAmount,
      hasBudgetConfigured: budget.hasBudgetConfigured,
      recommendations,
    };
  }

  getEmployeeRecommendations(
    employeeId: number,
    options?: { targetPositionId?: number; cycleId?: number },
  ): EmployeeRecommendationBundle {
    if (options?.targetPositionId) {
      const sim = this.simulateCareerPath(
        employeeId,
        options.targetPositionId,
        options.cycleId,
      );
      const budget = this.resolveDepartmentBudget(
        sim.simulation.employeeDepartment,
        options.cycleId,
      );
      return {
        employeeId: sim.simulation.employeeId,
        employeeName: sim.simulation.employeeName,
        department: sim.simulation.employeeDepartment,
        cycleId: budget.cycleId,
        cycleName: budget.cycleName,
        remainingDepartmentBudget: budget.remainingAmount,
        hasBudgetConfigured: budget.hasBudgetConfigured,
        targetPositionId: sim.simulation.targetPositionId,
        targetPositionName: sim.simulation.targetPositionName,
        recommendations: sim.recommendations,
      };
    }

    const gapProfile = this.assessments.getEmployeeGapProfile(employeeId);
    if (!gapProfile) {
      throw new HttpError(404, 'EMPLOYEE_NOT_FOUND', 'Colaborador não encontrado.');
    }

    const budget = this.resolveDepartmentBudget(
      gapProfile.department,
      options?.cycleId,
    );
    const gaps = gapProfile.items
      .filter(
        (item): item is typeof item & { expectedLevel: number; gap: number } =>
          item.expectedLevel !== null && item.gap !== null && item.gap > 0,
      )
      .sort(
        (a, b) =>
          b.gap - a.gap || a.competencyName.localeCompare(b.competencyName),
      );

    const recommendations = this.buildCompetencyRecommendations({
      employeeId: gapProfile.employeeId,
      employeeDepartment: gapProfile.department,
      targetDepartment: gapProfile.department,
      remainingBudget: budget.remainingAmount,
      targets: gaps.map((item) => ({
        competencyId: item.competencyId,
        competencyName: item.competencyName,
        category: item.category,
        expectedLevel: item.expectedLevel,
        effectiveLevel: item.effectiveLevel,
        gap: item.gap,
      })),
    });

    return {
      employeeId: gapProfile.employeeId,
      employeeName: gapProfile.employeeName,
      department: gapProfile.department,
      cycleId: budget.cycleId,
      cycleName: budget.cycleName,
      remainingDepartmentBudget: budget.remainingAmount,
      hasBudgetConfigured: budget.hasBudgetConfigured,
      targetPositionId: gapProfile.positionId,
      targetPositionName: gapProfile.positionName,
      recommendations,
    };
  }

  getPdiRecommendations(pdiId: number): PdiRecommendationBundle {
    const pdi = this.pdiRepo.getDetail(pdiId);
    if (!pdi) {
      throw new HttpError(404, 'PDI_NOT_FOUND', 'PDI não encontrado.');
    }

    const budget = this.resolveDepartmentBudget(
      pdi.employee.department,
      pdi.cycle.id,
    );
    const gapProfile = this.assessments.getEmployeeGapProfile(pdi.employee.id);
    const catalogCompetencies = this.catalog.listCompetencies();

    const targetMap = new Map<
      number,
      {
        competencyId: number;
        competencyName: string;
        category: CompetencyCategory;
        expectedLevel: number;
        effectiveLevel: number | null;
        gap: number;
      }
    >();

    for (const obj of pdi.objectives) {
      const compId =
        obj.competencyId ??
        catalogCompetencies.find(
          (c) => c.name.toLowerCase() === obj.competency.toLowerCase(),
        )?.id ??
        null;
      if (!compId) continue;

      const assessmentItem = gapProfile?.items.find(
        (i) => i.competencyId === compId,
      );
      targetMap.set(compId, {
        competencyId: compId,
        competencyName: assessmentItem?.competencyName ?? obj.competency,
        category: assessmentItem?.category ?? obj.category,
        expectedLevel: assessmentItem?.expectedLevel ?? 4,
        effectiveLevel: assessmentItem?.effectiveLevel ?? null,
        gap: assessmentItem?.gap ?? 1,
      });
    }

    if (gapProfile) {
      for (const topGap of gapProfile.topGaps) {
        if (!targetMap.has(topGap.competencyId)) {
          targetMap.set(topGap.competencyId, {
            competencyId: topGap.competencyId,
            competencyName: topGap.competencyName,
            category: topGap.category,
            expectedLevel: topGap.expectedLevel,
            effectiveLevel: topGap.effectiveLevel,
            gap: topGap.gap,
          });
        }
      }
    }

    const recommendations = this.buildCompetencyRecommendations({
      employeeId: pdi.employee.id,
      employeeDepartment: pdi.employee.department,
      targetDepartment: pdi.employee.department,
      remainingBudget: budget.remainingAmount,
      targets: Array.from(targetMap.values()),
    });

    return {
      pdiId: pdi.id,
      breakdown: pdi.model702010,
      alerts: evaluate702010BalanceAlerts(pdi.model702010),
      remainingDepartmentBudget: budget.remainingAmount,
      hasBudgetConfigured: budget.hasBudgetConfigured,
      recommendations,
    };
  }

  generatePdiFromCareerPath(
    employeeId: number,
    input: GeneratePdiFromCareerPathInput,
  ): PdiDetail {
    const cycle = this.cycles.getById(input.cycleId);
    if (!cycle) {
      throw new HttpError(404, 'CYCLE_NOT_FOUND', 'Ciclo não encontrado.');
    }

    const simResult = this.simulateCareerPath(
      employeeId,
      input.targetPositionId,
      input.cycleId,
    );
    const { simulation, recommendations } = simResult;
    const startDate = input.startDate ?? getTodayIsoDate();

    const gapTargets = simulation.items
      .filter((item) => item.gap > 0)
      .slice(0, input.maxObjectives);

    const selectedTargets =
      gapTargets.length > 0
        ? gapTargets
        : [...simulation.items]
            .sort((a, b) => b.targetExpectedLevel - a.targetExpectedLevel)
            .slice(0, input.maxObjectives);

    const fallbackRecs =
      gapTargets.length > 0
        ? recommendations
        : this.buildCompetencyRecommendations({
            employeeId: simulation.employeeId,
            employeeDepartment: simulation.employeeDepartment,
            targetDepartment: simulation.targetDepartment,
            remainingBudget: simResult.remainingDepartmentBudget,
            targets: selectedTargets.map((item) => ({
              competencyId: item.competencyId,
              competencyName: item.competencyName,
              category: item.category,
              expectedLevel: item.targetExpectedLevel,
              effectiveLevel: item.effectiveLevel,
              gap: item.gap,
            })),
          });

    const recByCompId = new Map(
      fallbackRecs.map((rec) => [rec.competencyId, rec]),
    );

    const defaultTitle = `Plano de Carreira: ${simulation.targetPositionName}`;
    const defaultCareerGoal = simulation.currentPositionName
      ? `Evoluir de ${simulation.currentPositionName} para ${simulation.targetPositionName} (aderência inicial de ${simulation.readinessPercent}%).`
      : `Preparação para assumir ${simulation.targetPositionName} (aderência inicial de ${simulation.readinessPercent}%).`;

    const metNames = simulation.items
      .filter((i) => i.meetsTarget)
      .map((i) => i.competencyName)
      .slice(0, 4);
    const gapNames = selectedTargets.map(
      (i) => `${i.competencyName} (gap ${i.gap})`,
    );

    this.db.exec('BEGIN');
    let createdPdiId = 0;
    try {
      const pdi = this.pdiRepo.createPdi({
        employeeId: simulation.employeeId,
        cycleId: cycle.id,
        title: input.title ?? defaultTitle,
        careerGoal: input.careerGoal ?? defaultCareerGoal,
        strengths:
          metNames.length > 0
            ? `Competências já aderentes ao cargo-alvo: ${metNames.join(', ')}.`
            : '',
        improvementAreas:
          gapNames.length > 0
            ? `Lacunas prioritárias para ${simulation.targetPositionName}: ${gapNames.join(', ')}.`
            : '',
        planType: 'career_pdi',
        status: 'draft',
        actorName: input.actorName,
        actorRole: input.actorRole,
      });
      createdPdiId = pdi.id;

      let remainingBudget = simResult.remainingDepartmentBudget;

      for (const target of selectedTargets) {
        const objective = this.pdiContentRepo.createObjective(pdi.id, {
          title: `Desenvolver ${target.competencyName} para nível ${target.targetExpectedLevel}/5`,
          competency: target.competencyName,
          competencyId: target.competencyId,
          okrId: null,
          category: target.category,
          successIndicator: `Atingir proficiência ${target.targetExpectedLevel}/5 validada na calibração 180° do ciclo.`,
          priority: target.gap >= 2 ? 'high' : 'medium',
        });

        if (!objective) continue;

        const compRec = recByCompId.get(target.competencyId);
        const practice = compRec?.practice70[0];

        // 70% Prática no trabalho
        this.pdiContentRepo.createAction(objective.id, {
          title:
            practice?.title ??
            `Assumir entrega prática envolvendo ${target.competencyName}`,
          description:
            practice?.description ??
            `Aplicar ${target.competencyName} em projeto real do ciclo com evidências documentadas.`,
          model702010: '70_experience',
          dueDate: addDaysIsoDate(
            startDate,
            practice?.suggestedDueOffsetDays ?? 45,
          ),
          status: 'not_started',
          progress: 0,
          evidenceNotes: '',
          trainingId: null,
          mentorEmployeeId: null,
          estimatedCost: 0,
        });

        // 20% Mentoria / Trocas
        const mentor = compRec?.mentors20[0];
        this.pdiContentRepo.createAction(objective.id, {
          title: mentor
            ? `Sessões quinzenais de mentoria com ${mentor.name}`
            : `Sessões de mentoria / shadowing em ${target.competencyName}`,
          description: mentor
            ? `Trocas práticas sobre ${target.competencyName} aproveitando expertise em: ${mentor.mentorExpertise || mentor.role}.`
            : `Realizar encontros estruturados de feedback e shadowing com pares sêniores ou gestor(a).`,
          model702010: '20_social',
          dueDate: addDaysIsoDate(startDate, 60),
          status: 'not_started',
          progress: 0,
          evidenceNotes: '',
          trainingId: null,
          mentorEmployeeId: mentor?.employeeId ?? null,
          estimatedCost: 0,
        });

        // 10% Aprendizagem formal
        const candidateTrainings = compRec?.trainings10 ?? [];
        const selectedTraining = input.includeBudgetFriendlyOnly
          ? candidateTrainings.find(
              (t) =>
                t.cost === 0 ||
                remainingBudget === null ||
                t.cost <= remainingBudget,
            )
          : candidateTrainings[0];

        if (selectedTraining) {
          if (remainingBudget !== null && selectedTraining.cost > 0) {
            remainingBudget = Math.max(0, remainingBudget - selectedTraining.cost);
          }
          this.pdiContentRepo.createAction(objective.id, {
            title: `Concluir: ${selectedTraining.title}`,
            description: `${selectedTraining.provider} (${selectedTraining.workloadHours}h) — ${selectedTraining.matchReason}.`,
            model702010: '10_formal',
            dueDate: addDaysIsoDate(startDate, 75),
            status: 'not_started',
            progress: 0,
            evidenceNotes: '',
            trainingId: selectedTraining.trainingId,
            mentorEmployeeId: null,
            estimatedCost: selectedTraining.cost,
          });
        } else {
          this.pdiContentRepo.createAction(objective.id, {
            title: `Estudo dirigido e síntese em ${target.competencyName}`,
            description:
              'Selecionar material técnico/referência de mercado e compartilhar resumo prático com o time.',
            model702010: '10_formal',
            dueDate: addDaysIsoDate(startDate, 75),
            status: 'not_started',
            progress: 0,
            evidenceNotes: '',
            trainingId: null,
            mentorEmployeeId: null,
            estimatedCost: 0,
          });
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
        'INTERNAL_SERVER_ERROR',
        'Falha ao carregar o PDI gerado a partir do simulador de carreira.',
      );
    }
    return detail;
  }
}

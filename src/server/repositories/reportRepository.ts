import type { DatabaseSync } from 'node:sqlite';
import type {
  CycleEvolutionRow,
  DepartmentAdherenceRow,
  ExecutiveReportData,
  TopSkillGapRow,
} from '../../shared/engagementTypes.js';
import type { EmployeeDrivenAnalytics } from '../../shared/journeyTypes.js';
import { calculateModel702010Breakdown } from '../../shared/pdiMetrics.js';
import type { DevelopmentModel, PdiStatus } from '../../shared/types.js';
import { AssessmentRepository } from './assessmentRepository.js';
import { LearningRepository } from './learningRepository.js';
import { PdiRepository } from './pdiRepository.js';

const AGREED_STATUSES = new Set<PdiStatus>(['active', 'completed', 'paused']);

export class ReportRepository {
  private readonly pdiRepo: PdiRepository;
  private readonly assessmentRepo: AssessmentRepository;
  private readonly learningRepo: LearningRepository;

  constructor(private readonly db: DatabaseSync) {
    this.pdiRepo = new PdiRepository(db);
    this.assessmentRepo = new AssessmentRepository(db);
    this.learningRepo = new LearningRepository(db);
  }

  getExecutiveReport(cycleId?: number): ExecutiveReportData {
    let targetCycle = cycleId
      ? (this.db
          .prepare('SELECT id, name FROM cycles WHERE id = ?')
          .get(cycleId) as { id: number; name: string } | undefined)
      : (this.db
          .prepare("SELECT id, name FROM cycles WHERE status = 'active' ORDER BY id ASC LIMIT 1")
          .get() as { id: number; name: string } | undefined);

    if (!targetCycle && !cycleId) {
      targetCycle = this.db
        .prepare('SELECT id, name FROM cycles ORDER BY start_date DESC LIMIT 1')
        .get() as { id: number; name: string } | undefined;
    }

    const resolvedCycleId = targetCycle?.id ?? null;
    const resolvedCycleName = targetCycle?.name ?? 'Todos os ciclos';

    const activeEmployees = this.db
      .prepare('SELECT id, department FROM employees WHERE active = 1')
      .all() as unknown as Array<{ id: number; department: string }>;

    const summaries = this.pdiRepo.listSummaries(
      resolvedCycleId ? { cycleId: resolvedCycleId } : {},
    );

    const actionsByDeptRows = this.db
      .prepare(`
        SELECT e.department AS department, a.model_70_20_10 AS model_70_20_10
        FROM pdi_actions a
        INNER JOIN pdi_objectives o ON o.id = a.objective_id
        INNER JOIN pdis p ON p.id = o.pdi_id
        INNER JOIN employees e ON e.id = p.employee_id
        ${resolvedCycleId ? 'WHERE p.cycle_id = ?' : ''}
      `)
      .all(...(resolvedCycleId ? [resolvedCycleId] : [])) as unknown as Array<{
      department: string;
      model_70_20_10: DevelopmentModel;
    }>;

    const actionsByDept = new Map<string, Array<{ model702010: DevelopmentModel }>>();
    for (const row of actionsByDeptRows) {
      const list = actionsByDept.get(row.department) ?? [];
      list.push({ model702010: row.model_70_20_10 });
      actionsByDept.set(row.department, list);
    }

    const deptSet = new Set<string>([
      ...activeEmployees.map((e) => e.department),
      ...summaries.map((s) => s.department),
    ]);

    const departmentAdherence: DepartmentAdherenceRow[] = Array.from(deptSet)
      .sort()
      .map((department) => {
        const deptActive = activeEmployees.filter((e) => e.department === department);
        const deptPdis = summaries.filter((s) => s.department === department);
        const empWithPdi = new Set(deptPdis.map((p) => p.employeeId)).size;
        const agreedPdis = deptPdis.filter((p) => AGREED_STATUSES.has(p.status)).length;

        return {
          department,
          activeEmployees: deptActive.length,
          employeesWithPdi: empWithPdi,
          adherencePercent:
            deptActive.length === 0
              ? 0
              : Math.round((empWithPdi / deptActive.length) * 100),
          agreedPdis,
          agreedPercent:
            deptPdis.length === 0 ? 0 : Math.round((agreedPdis / deptPdis.length) * 100),
          averageProgress:
            deptPdis.length === 0
              ? 0
              : Math.round(
                  deptPdis.reduce((acc, p) => acc + p.progress, 0) / deptPdis.length,
                ),
          model702010: calculateModel702010Breakdown(
            actionsByDept.get(department) ?? [],
          ),
        };
      });

    // Tempo médio entre criação e aprovação
    const approvalRows = this.db
      .prepare(`
        SELECT
          p.created_at AS created_at,
          MIN(w.created_at) AS approved_at
        FROM pdis p
        INNER JOIN pdi_workflow_events w
          ON w.pdi_id = p.id AND w.action = 'approved'
        ${resolvedCycleId ? 'WHERE p.cycle_id = ?' : ''}
        GROUP BY p.id
      `)
      .all(...(resolvedCycleId ? [resolvedCycleId] : [])) as unknown as Array<{
      created_at: string;
      approved_at: string;
    }>;

    const averageApprovalDays =
      approvalRows.length === 0
        ? null
        : Number(
            (
              approvalRows.reduce((acc, row) => {
                const diffMs = Math.max(
                  0,
                  Date.parse(row.approved_at) - Date.parse(row.created_at),
                );
                return acc + diffMs / 86_400_000;
              }, 0) / approvalRows.length
            ).toFixed(1),
          );

    // Evolução entre ciclos
    const allCycles = this.db
      .prepare('SELECT id, name, start_date, end_date FROM cycles ORDER BY start_date ASC')
      .all() as unknown as Array<{
      id: number;
      name: string;
      start_date: string;
      end_date: string;
    }>;

    const cycleEvolution: CycleEvolutionRow[] = allCycles.map((cycle) => {
      const cyclePdis = this.pdiRepo.listSummaries({ cycleId: cycle.id });
      return {
        cycleId: cycle.id,
        cycleName: cycle.name,
        startDate: cycle.start_date,
        endDate: cycle.end_date,
        pdiCount: cyclePdis.length,
        agreedCount: cyclePdis.filter((p) => AGREED_STATUSES.has(p.status)).length,
        completedCount: cyclePdis.filter((p) => p.status === 'completed').length,
        averageProgress:
          cyclePdis.length === 0
            ? 0
            : Math.round(
                cyclePdis.reduce((acc, p) => acc + p.progress, 0) / cyclePdis.length,
              ),
      };
    });

    // Top lacunas organizacionais
    const deptGaps = this.assessmentRepo.getDepartmentGapMap();
    const skillAgg = new Map<
      number,
      {
        competencyId: number;
        competencyName: string;
        category: TopSkillGapRow['category'];
        assessed: number;
        withGap: number;
        gapSum: number;
      }
    >();

    for (const dept of deptGaps) {
      for (const cell of dept.competencies) {
        const entry = skillAgg.get(cell.competencyId) ?? {
          competencyId: cell.competencyId,
          competencyName: cell.competencyName,
          category: cell.category,
          assessed: 0,
          withGap: 0,
          gapSum: 0,
        };
        entry.assessed += cell.assessedCount;
        if (cell.averageGap > 0) {
          entry.withGap += cell.assessedCount;
        }
        entry.gapSum += cell.averageGap * cell.assessedCount;
        skillAgg.set(cell.competencyId, entry);
      }
    }

    const topSkillGaps: TopSkillGapRow[] = Array.from(skillAgg.values())
      .map((item) => ({
        competencyId: item.competencyId,
        competencyName: item.competencyName,
        category: item.category,
        employeesAssessed: item.assessed,
        employeesWithGap: item.withGap,
        averageGap:
          item.assessed === 0 ? 0 : Number((item.gapSum / item.assessed).toFixed(2)),
      }))
      .sort((a, b) => b.averageGap - a.averageGap)
      .slice(0, 6);

    const budgetSummary = this.learningRepo
      .listDepartmentBudgets(resolvedCycleId ?? undefined)
      .map((b) => ({
        department: b.department,
        allocatedAmount: b.allocatedAmount,
        committedAmount: b.committedAmount,
        spentAmount: b.spentAmount,
        remainingAmount: b.remainingAmount,
      }));

    const employeesWithPdi = new Set(summaries.map((s) => s.employeeId)).size;
    const agreedPdis = summaries.filter((s) => AGREED_STATUSES.has(s.status)).length;

    return {
      cycleId: resolvedCycleId,
      cycleName: resolvedCycleName,
      totalActiveEmployees: activeEmployees.length,
      employeesWithPdi,
      adherencePercent:
        activeEmployees.length === 0
          ? 0
          : Math.round((employeesWithPdi / activeEmployees.length) * 100),
      totalPdis: summaries.length,
      agreedPdis,
      agreedPercent:
        summaries.length === 0
          ? 0
          : Math.round((agreedPdis / summaries.length) * 100),
      averageApprovalDays,
      departmentAdherence,
      cycleEvolution,
      topSkillGaps,
      budgetSummary,
    };
  }

  getEmployeeDrivenAnalytics(cycleId?: number): EmployeeDrivenAnalytics {
    const exec = this.getExecutiveReport(cycleId);
    const resolvedCycleId = exec.cycleId;
    const summaries = this.pdiRepo.listSummaries(
      resolvedCycleId ? { cycleId: resolvedCycleId } : {},
    );

    const employeeCreatedPdis = summaries.filter((s) => s.createdByRole === 'employee').length;
    const totalActions = summaries.reduce((acc, s) => acc + s.totalActions, 0);
    const completedActions = summaries.reduce((acc, s) => acc + s.completedActions, 0);

    const activeEmployees = this.db
      .prepare('SELECT id, department FROM employees WHERE active = 1')
      .all() as unknown as Array<{ id: number; department: string }>;

    const pulseEmployees = this.db
      .prepare('SELECT DISTINCT employee_id FROM pulse_checkins')
      .all() as unknown as Array<{ employee_id: number }>;
    const oneOnOneEmployees = this.db
      .prepare('SELECT DISTINCT employee_id FROM one_on_one_meetings')
      .all() as unknown as Array<{ employee_id: number }>;
    const reflectionCountRow = this.db
      .prepare('SELECT COUNT(*) AS count FROM reflection_entries')
      .get() as { count: number };
    const backlogRows = this.db
      .prepare('SELECT status FROM development_backlog_items')
      .all() as unknown as Array<{ status: string }>;
    const convertedBacklog = backlogRows.filter((b) => b.status === 'converted_to_pdi').length;

    const retentionHighRows = this.db
      .prepare(`
        SELECT e.department AS department, COUNT(*) AS count
        FROM employee_retention_risks r
        INNER JOIN employees e ON e.id = r.employee_id
        WHERE (r.flight_risk = 'high' AND r.impact_of_loss IN ('high', 'medium'))
           OR (r.flight_risk = 'medium' AND r.impact_of_loss = 'high')
        GROUP BY e.department
      `)
      .all() as unknown as Array<{ department: string; count: number }>;
    const retentionByDept = new Map(retentionHighRows.map((r) => [r.department, r.count]));

    const highPerfRows = this.db
      .prepare(`
        SELECT e.department AS department, COUNT(*) AS count
        FROM performance_reviews pr
        INNER JOIN employees e ON e.id = pr.employee_id
        WHERE pr.calibration_status = 'released'
          AND pr.performance >= 2 AND pr.potential >= 2
          ${resolvedCycleId ? 'AND pr.cycle_id = ?' : ''}
        GROUP BY e.department
      `)
      .all(...(resolvedCycleId ? [resolvedCycleId] : [])) as unknown as Array<{
      department: string;
      count: number;
    }>;
    const highPerfByDept = new Map(highPerfRows.map((r) => [r.department, r.count]));

    const deptNames = Array.from(
      new Set([...activeEmployees.map((e) => e.department), ...summaries.map((s) => s.department)]),
    ).sort();

    const departmentCorrelation = deptNames.map((department) => {
      const deptPdis = summaries.filter((s) => s.department === department);
      const deptEmpCreated = deptPdis.filter((s) => s.createdByRole === 'employee').length;
      return {
        department,
        totalPdis: deptPdis.length,
        employeeCreatedPercent:
          deptPdis.length === 0 ? 0 : Math.round((deptEmpCreated / deptPdis.length) * 100),
        averageProgress:
          deptPdis.length === 0
            ? 0
            : Math.round(deptPdis.reduce((acc, s) => acc + s.progress, 0) / deptPdis.length),
        highRetentionRiskCount: retentionByDept.get(department) ?? 0,
        releasedHighPerformersCount: highPerfByDept.get(department) ?? 0,
      };
    });

    return {
      cycleId: exec.cycleId,
      cycleName: exec.cycleName,
      totalPdis: summaries.length,
      employeeCreatedPdis,
      employeeCreatedPercent:
        summaries.length === 0
          ? 0
          : Math.round((employeeCreatedPdis / summaries.length) * 100),
      averageApprovalDays: exec.averageApprovalDays,
      actionCompletionRatePercent:
        totalActions === 0 ? 0 : Math.round((completedActions / totalActions) * 100),
      activeEmployeesCount: activeEmployees.length,
      pulseAdoptionPercent:
        activeEmployees.length === 0
          ? 0
          : Math.round((pulseEmployees.length / activeEmployees.length) * 100),
      oneOnOneAdoptionPercent:
        activeEmployees.length === 0
          ? 0
          : Math.round((oneOnOneEmployees.length / activeEmployees.length) * 100),
      reflectionCount: reflectionCountRow.count,
      backlogConvertedPercent:
        backlogRows.length === 0
          ? 0
          : Math.round((convertedBacklog / backlogRows.length) * 100),
      departmentCorrelation,
    };
  }
}

import type { DatabaseSync } from 'node:sqlite';
import {
  calculateModel702010Breakdown,
  diffCalendarDays,
  getTodayIsoDate,
  isActionDueSoon,
  isActionOverdue,
} from '../../shared/pdiMetrics.js';
import type {
  ActionStatus,
  AlertItem,
  DashboardData,
  DepartmentProgress,
  DevelopmentModel,
  EmployeeProgressItem,
  PdiAction,
} from '../../shared/types.js';
import { PdiRepository } from './pdiRepository.js';

interface JoinedActionRow {
  action_id: number;
  objective_id: number;
  action_title: string;
  description: string;
  model_70_20_10: DevelopmentModel;
  due_date: string;
  status: ActionStatus;
  progress: number;
  evidence_notes: string;
  training_id: number | null;
  mentor_employee_id: number | null;
  estimated_cost: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  objective_title: string;
  pdi_id: number;
  pdi_title: string;
  employee_id: number;
  employee_name: string;
  department: string;
}

export class DashboardRepository {
  private readonly pdiRepo: PdiRepository;

  constructor(private readonly db: DatabaseSync) {
    this.pdiRepo = new PdiRepository(db);
  }

  getDashboardData(
    filters: {
      cycleId?: number;
      department?: string;
      employeeId?: number;
      managerName?: string;
    } = {},
    referenceDate: string = getTodayIsoDate(),
  ): DashboardData {
    const empCountRow = this.db
      .prepare(`
        SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS active_total
        FROM employees
      `)
      .get() as { total: number; active_total: number | null };

    const departmentRows = this.db
      .prepare('SELECT DISTINCT department FROM employees ORDER BY department ASC')
      .all() as unknown as Array<{ department: string }>;

    const pdiSummaries = this.pdiRepo.listSummaries(
      {
        cycleId: filters.cycleId,
        department: filters.department,
        employeeId: filters.employeeId,
        managerName: filters.managerName,
      },
      referenceDate,
    );

    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (filters.cycleId) {
      conditions.push('p.cycle_id = ?');
      params.push(filters.cycleId);
    }
    if (filters.department) {
      conditions.push('e.department = ?');
      params.push(filters.department);
    }
    if (filters.employeeId) {
      conditions.push('p.employee_id = ?');
      params.push(filters.employeeId);
    }
    if (filters.managerName) {
      conditions.push('e.manager_name = ?');
      params.push(filters.managerName);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const actionRows = this.db
      .prepare(`
        SELECT
          a.id AS action_id,
          a.objective_id AS objective_id,
          a.title AS action_title,
          a.description AS description,
          a.model_70_20_10 AS model_70_20_10,
          a.due_date AS due_date,
          a.status AS status,
          a.progress AS progress,
          a.evidence_notes AS evidence_notes,
          a.training_id AS training_id,
          a.mentor_employee_id AS mentor_employee_id,
          a.estimated_cost AS estimated_cost,
          a.completed_at AS completed_at,
          a.created_at AS created_at,
          a.updated_at AS updated_at,
          o.title AS objective_title,
          p.id AS pdi_id,
          p.title AS pdi_title,
          e.id AS employee_id,
          e.name AS employee_name,
          e.department AS department
        FROM pdi_actions a
        INNER JOIN pdi_objectives o ON o.id = a.objective_id
        INNER JOIN pdis p ON p.id = o.pdi_id
        INNER JOIN employees e ON e.id = p.employee_id
        ${whereClause}
      `)
      .all(...params) as unknown as JoinedActionRow[];

    const checkinCutoff = new Date(Date.parse(`${referenceDate}T00:00:00Z`) - 30 * 86_400_000)
      .toISOString()
      .slice(0, 10);

    const checkinCountRow = this.db
      .prepare(`
        SELECT COUNT(*) AS count
        FROM pdi_checkins c
        INNER JOIN pdis p ON p.id = c.pdi_id
        INNER JOIN employees e ON e.id = p.employee_id
        ${whereClause ? `${whereClause} AND` : 'WHERE'} c.checkin_date >= ?
      `)
      .get(...params, checkinCutoff) as { count: number };

    const actionsForMetrics: PdiAction[] = actionRows.map((row) => ({
      id: row.action_id,
      objectiveId: row.objective_id,
      title: row.action_title,
      description: row.description,
      model702010: row.model_70_20_10,
      dueDate: row.due_date,
      status: row.status,
      progress: row.progress,
      evidenceNotes: row.evidence_notes,
      trainingId: row.training_id ?? null,
      trainingTitle: null,
      mentorEmployeeId: row.mentor_employee_id ?? null,
      mentorEmployeeName: null,
      estimatedCost: row.estimated_cost ?? 0,
      evidences: [],
      completedAt: row.completed_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));

    const actionStatusDistribution = {
      notStarted: actionsForMetrics.filter((a) => a.status === 'not_started').length,
      inProgress: actionsForMetrics.filter((a) => a.status === 'in_progress').length,
      completed: actionsForMetrics.filter((a) => a.status === 'completed').length,
      blocked: actionsForMetrics.filter((a) => a.status === 'blocked').length,
      total: actionsForMetrics.length,
    };

    const alerts: AlertItem[] = [];
    for (const row of actionRows) {
      const actionLike = { status: row.status, dueDate: row.due_date };
      const overdue = isActionOverdue(actionLike, referenceDate);
      const blocked = row.status === 'blocked';
      const dueSoon = !overdue && isActionDueSoon(actionLike, referenceDate, 14);

      if (!overdue && !blocked && !dueSoon) {
        continue;
      }

      const alertType: AlertItem['alertType'] = overdue
        ? 'overdue'
        : blocked
          ? 'blocked'
          : 'due_soon';

      alerts.push({
        actionId: row.action_id,
        actionTitle: row.action_title,
        pdiId: row.pdi_id,
        pdiTitle: row.pdi_title,
        employeeId: row.employee_id,
        employeeName: row.employee_name,
        department: row.department,
        objectiveTitle: row.objective_title,
        dueDate: row.due_date,
        status: row.status,
        progress: row.progress,
        model702010: row.model_70_20_10,
        alertType,
        daysOffset: diffCalendarDays(row.due_date, referenceDate),
      });
    }

    const alertWeight: Record<AlertItem['alertType'], number> = {
      overdue: 0,
      blocked: 1,
      due_soon: 2,
    };
    alerts.sort((a, b) => {
      const weightDiff = alertWeight[a.alertType] - alertWeight[b.alertType];
      if (weightDiff !== 0) {
        return weightDiff;
      }
      return a.dueDate.localeCompare(b.dueDate);
    });

    const deptGroup = new Map<
      string,
      { pdiCount: number; progressSum: number; overdueActions: number }
    >();
    for (const pdi of pdiSummaries) {
      const entry = deptGroup.get(pdi.department) ?? {
        pdiCount: 0,
        progressSum: 0,
        overdueActions: 0,
      };
      entry.pdiCount += 1;
      entry.progressSum += pdi.progress;
      entry.overdueActions += pdi.overdueActions;
      deptGroup.set(pdi.department, entry);
    }

    const departmentProgress: DepartmentProgress[] = Array.from(deptGroup.entries())
      .map(([department, stats]) => ({
        department,
        pdiCount: stats.pdiCount,
        averageProgress: Math.round(stats.progressSum / stats.pdiCount),
        overdueActions: stats.overdueActions,
      }))
      .sort((a, b) => b.averageProgress - a.averageProgress);

    const employeeProgress: EmployeeProgressItem[] = pdiSummaries.map((pdi) => ({
      pdiId: pdi.id,
      employeeId: pdi.employeeId,
      employeeName: pdi.employeeName,
      role: pdi.employeeRole,
      department: pdi.department,
      cycleName: pdi.cycleName,
      pdiTitle: pdi.title,
      status: pdi.status,
      progress: pdi.progress,
      totalActions: pdi.totalActions,
      completedActions: pdi.completedActions,
      overdueActions: pdi.overdueActions,
      lastCheckinDate: pdi.lastCheckinDate,
    }));

    const averageProgress =
      pdiSummaries.length === 0
        ? 0
        : Math.round(
            pdiSummaries.reduce((acc, item) => acc + item.progress, 0) / pdiSummaries.length,
          );

    const overdueCount = actionsForMetrics.filter((a) =>
      isActionOverdue(a, referenceDate),
    ).length;
    const dueSoonCount = actionsForMetrics.filter((a) =>
      isActionDueSoon(a, referenceDate, 14),
    ).length;

    return {
      kpis: {
        totalEmployees: empCountRow.total,
        activeEmployees: empCountRow.active_total ?? 0,
        totalPdis: pdiSummaries.length,
        activePdis: pdiSummaries.filter((p) => p.status === 'active').length,
        averageProgress,
        totalActions: actionsForMetrics.length,
        completedActions: actionStatusDistribution.completed,
        overdueActions: overdueCount,
        blockedActions: actionStatusDistribution.blocked,
        dueSoonActions: dueSoonCount,
        checkinsLast30Days: checkinCountRow.count,
      },
      model702010: calculateModel702010Breakdown(actionsForMetrics),
      actionStatusDistribution,
      departmentProgress,
      employeeProgress,
      alerts,
      availableDepartments: departmentRows.map((d) => d.department),
    };
  }
}

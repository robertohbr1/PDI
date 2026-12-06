import type { DatabaseSync } from 'node:sqlite';
import { calculateDepartmentBudgetSummary } from '../../shared/budget.js';
import type {
  CreateTrainingInput,
  UpdateTrainingInput,
  UpsertDepartmentBudgetInput,
} from '../../shared/learningSchemas.js';
import type {
  DepartmentBudgetSummary,
  MentorProfile,
  MentorshipPair,
  Training,
  TrainingModality,
  TrainingOrigin,
} from '../../shared/learningTypes.js';

interface TrainingRow {
  id: number;
  title: string;
  provider: string;
  modality: TrainingModality;
  origin: TrainingOrigin;
  workload_hours: number;
  cost: number;
  url: string;
  competency_id: number | null;
  competency_name: string | null;
  description: string;
  active: number;
  usage_count: number;
  created_at: string;
  updated_at: string;
}

function mapTrainingRow(row: TrainingRow): Training {
  return {
    id: row.id,
    title: row.title,
    provider: row.provider,
    modality: row.modality,
    origin: row.origin,
    workloadHours: row.workload_hours,
    cost: row.cost,
    url: row.url,
    competencyId: row.competency_id ?? null,
    competencyName: row.competency_name ?? null,
    description: row.description,
    active: row.active === 1,
    usageCount: row.usage_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class LearningRepository {
  constructor(private readonly db: DatabaseSync) {}

  listTrainings(activeOnly = false): Training[] {
    const whereClause = activeOnly ? 'WHERE t.active = 1' : '';
    const rows = this.db
      .prepare(`
        SELECT
          t.*,
          c.name AS competency_name,
          COUNT(a.id) AS usage_count
        FROM trainings t
        LEFT JOIN competencies c ON c.id = t.competency_id
        LEFT JOIN pdi_actions a ON a.training_id = t.id
        ${whereClause}
        GROUP BY t.id
        ORDER BY t.active DESC, t.title ASC
      `)
      .all() as unknown as TrainingRow[];

    return rows.map(mapTrainingRow);
  }

  getTrainingById(id: number): Training | null {
    return this.listTrainings(false).find((t) => t.id === id) ?? null;
  }

  createTraining(input: CreateTrainingInput): Training {
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO trainings
          (title, provider, modality, origin, workload_hours, cost, url, competency_id, description, active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.title,
        input.provider,
        input.modality,
        input.origin,
        input.workloadHours,
        input.cost,
        input.url,
        input.competencyId ?? null,
        input.description,
        input.active ? 1 : 0,
        nowIso,
        nowIso,
      );
    return this.getTrainingById(Number(res.lastInsertRowid))!;
  }

  updateTraining(id: number, input: UpdateTrainingInput): Training | null {
    const existing = this.getTrainingById(id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE trainings
        SET title = ?, provider = ?, modality = ?, origin = ?, workload_hours = ?, cost = ?, url = ?, competency_id = ?, description = ?, active = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.title ?? existing.title,
        input.provider ?? existing.provider,
        input.modality ?? existing.modality,
        input.origin ?? existing.origin,
        input.workloadHours ?? existing.workloadHours,
        input.cost ?? existing.cost,
        input.url ?? existing.url,
        input.competencyId !== undefined ? input.competencyId : existing.competencyId,
        input.description ?? existing.description,
        (input.active ?? existing.active) ? 1 : 0,
        nowIso,
        id,
      );
    return this.getTrainingById(id);
  }

  removeTraining(id: number): boolean {
    const res = this.db.prepare('DELETE FROM trainings WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  listDepartmentBudgets(cycleId?: number): DepartmentBudgetSummary[] {
    let targetCycleId = cycleId;
    if (!targetCycleId) {
      const active = this.db
        .prepare("SELECT id FROM cycles WHERE status = 'active' ORDER BY id ASC LIMIT 1")
        .get() as { id: number } | undefined;
      const anyCycle =
        active ??
        (this.db.prepare('SELECT id FROM cycles ORDER BY id DESC LIMIT 1').get() as
          | { id: number }
          | undefined);
      targetCycleId = anyCycle?.id;
    }

    if (!targetCycleId) {
      return [];
    }

    const cycleRow = this.db
      .prepare('SELECT id, name FROM cycles WHERE id = ?')
      .get(targetCycleId) as { id: number; name: string } | undefined;
    if (!cycleRow) {
      return [];
    }

    const budgetRows = this.db
      .prepare('SELECT department, amount FROM department_budgets WHERE cycle_id = ?')
      .all(targetCycleId) as unknown as Array<{ department: string; amount: number }>;

    const empDepts = this.db
      .prepare('SELECT DISTINCT department FROM employees ORDER BY department ASC')
      .all() as unknown as Array<{ department: string }>;

    const costRows = this.db
      .prepare(`
        SELECT
          e.department AS department,
          a.status AS action_status,
          a.estimated_cost AS estimated_cost
        FROM pdi_actions a
        INNER JOIN pdi_objectives o ON o.id = a.objective_id
        INNER JOIN pdis p ON p.id = o.pdi_id
        INNER JOIN employees e ON e.id = p.employee_id
        WHERE p.cycle_id = ? AND a.estimated_cost > 0
      `)
      .all(targetCycleId) as unknown as Array<{
      department: string;
      action_status: string;
      estimated_cost: number;
    }>;

    const deptNames = new Set<string>([
      ...empDepts.map((d) => d.department),
      ...budgetRows.map((b) => b.department),
      ...costRows.map((c) => c.department),
    ]);

    const allocatedMap = new Map(budgetRows.map((b) => [b.department, b.amount]));
    const usageMap = new Map<string, { committed: number; spent: number }>();

    for (const cost of costRows) {
      const entry = usageMap.get(cost.department) ?? { committed: 0, spent: 0 };
      if (cost.action_status === 'completed') {
        entry.spent += cost.estimated_cost;
      } else {
        entry.committed += cost.estimated_cost;
      }
      usageMap.set(cost.department, entry);
    }

    return Array.from(deptNames)
      .sort()
      .map((department) => {
        const usage = usageMap.get(department) ?? { committed: 0, spent: 0 };
        return {
          ...calculateDepartmentBudgetSummary({
            department,
            cycleId: cycleRow.id,
            cycleName: cycleRow.name,
            allocatedAmount: allocatedMap.get(department) ?? 0,
            committedAmount: usage.committed,
            spentAmount: usage.spent,
          }),
          hasBudgetRecord: allocatedMap.has(department),
        };
      });
  }

  removeDepartmentBudget(cycleId: number, department: string): boolean {
    const res = this.db
      .prepare('DELETE FROM department_budgets WHERE cycle_id = ? AND department = ?')
      .run(cycleId, department);
    return Number(res.changes) > 0;
  }

  upsertDepartmentBudget(input: UpsertDepartmentBudgetInput): DepartmentBudgetSummary | null {
    const cycle = this.db
      .prepare('SELECT id FROM cycles WHERE id = ?')
      .get(input.cycleId);
    if (!cycle) {
      return null;
    }

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO department_budgets (department, cycle_id, amount, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(department, cycle_id) DO UPDATE SET
          amount = excluded.amount,
          updated_at = excluded.updated_at
      `)
      .run(input.department, input.cycleId, input.amount, nowIso, nowIso);

    return (
      this.listDepartmentBudgets(input.cycleId).find(
        (b) => b.department === input.department,
      ) ?? null
    );
  }

  listMentors(): MentorProfile[] {
    const mentors = this.db
      .prepare(`
        SELECT id, name, role, department, mentor_expertise, max_mentees
        FROM employees
        WHERE active = 1 AND is_mentor = 1
        ORDER BY name ASC
      `)
      .all() as unknown as Array<{
      id: number;
      name: string;
      role: string;
      department: string;
      mentor_expertise: string;
      max_mentees: number;
    }>;

    const acceptedRows = this.db
      .prepare(
        "SELECT mentor_employee_id, COUNT(*) AS count FROM mentorship_requests WHERE status = 'accepted' GROUP BY mentor_employee_id",
      )
      .all() as unknown as Array<{ mentor_employee_id: number; count: number }>;
    const acceptedMap = new Map(
      acceptedRows.map((r) => [r.mentor_employee_id, r.count]),
    );

    const pairs = this.db
      .prepare(`
        SELECT
          a.id AS action_id,
          a.title AS action_title,
          a.status AS action_status,
          a.due_date AS due_date,
          a.progress AS progress,
          a.mentor_employee_id AS mentor_employee_id,
          p.id AS pdi_id,
          p.title AS pdi_title,
          e.id AS mentee_id,
          e.name AS mentee_name,
          e.department AS mentee_department
        FROM pdi_actions a
        INNER JOIN pdi_objectives o ON o.id = a.objective_id
        INNER JOIN pdis p ON p.id = o.pdi_id
        INNER JOIN employees e ON e.id = p.employee_id
        WHERE a.mentor_employee_id IS NOT NULL
        ORDER BY a.due_date ASC
      `)
      .all() as unknown as Array<{
      action_id: number;
      action_title: string;
      action_status: string;
      due_date: string;
      progress: number;
      mentor_employee_id: number;
      pdi_id: number;
      pdi_title: string;
      mentee_id: number;
      mentee_name: string;
      mentee_department: string;
    }>;

    const pairsByMentor = new Map<number, MentorshipPair[]>();
    for (const row of pairs) {
      const list = pairsByMentor.get(row.mentor_employee_id) ?? [];
      list.push({
        actionId: row.action_id,
        actionTitle: row.action_title,
        actionStatus: row.action_status,
        pdiId: row.pdi_id,
        pdiTitle: row.pdi_title,
        menteeId: row.mentee_id,
        menteeName: row.mentee_name,
        menteeDepartment: row.mentee_department,
        dueDate: row.due_date,
        progress: row.progress,
      });
      pairsByMentor.set(row.mentor_employee_id, list);
    }

    return mentors.map((m) => ({
      employeeId: m.id,
      name: m.name,
      role: m.role,
      department: m.department,
      mentorExpertise: m.mentor_expertise,
      maxMentees: m.max_mentees ?? 3,
      acceptedRequestCount: acceptedMap.get(m.id) ?? 0,
      activeMentorships: pairsByMentor.get(m.id) ?? [],
    }));
  }
}

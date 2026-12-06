import type { DatabaseSync } from 'node:sqlite';
import {
  pdiTemplateContentSchema,
  type CreatePdiTemplateInput,
  type CreateTemplateFromPdiInput,
  type InstantiateTemplateInput,
  type UpdatePdiTemplateInput,
} from '../../shared/engagementSchemas.js';
import type { PdiTemplate, PdiTemplateContent } from '../../shared/engagementTypes.js';
import { diffCalendarDays, getTodayIsoDate } from '../../shared/pdiMetrics.js';
import { materializeTemplateItems } from '../../shared/templateInstantiation.js';
import type { PdiDetail } from '../../shared/types.js';
import { PdiContentRepository } from './pdiContentRepository.js';
import { PdiRepository } from './pdiRepository.js';

interface TemplateRow {
  id: number;
  name: string;
  description: string;
  position_id: number | null;
  position_name: string | null;
  career_goal_suggestion: string;
  content_json: string;
  created_at: string;
  updated_at: string;
}

function mapTemplateRow(row: TemplateRow): PdiTemplate {
  const parsed = pdiTemplateContentSchema.parse(JSON.parse(row.content_json) as unknown);
  const actionCount = parsed.objectives.reduce(
    (acc, obj) => acc + obj.actions.length,
    0,
  );
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    positionId: row.position_id ?? null,
    positionName: row.position_name ?? null,
    careerGoalSuggestion: row.career_goal_suggestion,
    content: parsed,
    objectiveCount: parsed.objectives.length,
    actionCount,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class TemplateRepository {
  private readonly pdiRepo: PdiRepository;
  private readonly pdiContentRepo: PdiContentRepository;

  constructor(private readonly db: DatabaseSync) {
    this.pdiRepo = new PdiRepository(db);
    this.pdiContentRepo = new PdiContentRepository(db);
  }

  list(): PdiTemplate[] {
    const rows = this.db
      .prepare(`
        SELECT t.*, jp.name AS position_name
        FROM pdi_templates t
        LEFT JOIN job_positions jp ON jp.id = t.position_id
        ORDER BY t.name ASC
      `)
      .all() as unknown as TemplateRow[];

    return rows.map(mapTemplateRow);
  }

  getById(id: number): PdiTemplate | null {
    const row = this.db
      .prepare(`
        SELECT t.*, jp.name AS position_name
        FROM pdi_templates t
        LEFT JOIN job_positions jp ON jp.id = t.position_id
        WHERE t.id = ?
      `)
      .get(id) as unknown as TemplateRow | undefined;

    return row ? mapTemplateRow(row) : null;
  }

  create(input: CreatePdiTemplateInput): PdiTemplate {
    const nowIso = new Date().toISOString();
    const res = this.db
      .prepare(`
        INSERT INTO pdi_templates (name, description, position_id, career_goal_suggestion, content_json, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.name,
        input.description,
        input.positionId ?? null,
        input.careerGoalSuggestion,
        JSON.stringify(input.content),
        nowIso,
        nowIso,
      );

    return this.getById(Number(res.lastInsertRowid))!;
  }

  createFromPdi(pdiId: number, input: CreateTemplateFromPdiInput): PdiTemplate | null {
    const pdi = this.pdiRepo.getDetail(pdiId);
    if (!pdi) return null;

    const today = getTodayIsoDate();
    const content: PdiTemplateContent = {
      objectives: pdi.objectives.map((obj) => ({
        title: obj.title,
        competency: obj.competency,
        competencyId: obj.competencyId,
        category: obj.category,
        successIndicator: obj.successIndicator,
        priority: obj.priority,
        actions: obj.actions.map((act) => ({
          title: act.title,
          description: act.description,
          model702010: act.model702010,
          dueOffsetDays: Math.max(15, diffCalendarDays(act.dueDate, today)),
          estimatedCost: act.estimatedCost,
        })),
      })),
    };

    const validated = pdiTemplateContentSchema.parse(content);
    return this.create({
      name: input.name,
      description: input.description,
      positionId: input.positionId ?? pdi.employee.positionId ?? null,
      careerGoalSuggestion: pdi.careerGoal,
      content: validated,
    });
  }

  update(id: number, input: UpdatePdiTemplateInput): PdiTemplate | null {
    const existing = this.getById(id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    this.db
      .prepare(`
        UPDATE pdi_templates
        SET name = ?, description = ?, position_id = ?, career_goal_suggestion = ?, content_json = ?, updated_at = ?
        WHERE id = ?
      `)
      .run(
        input.name ?? existing.name,
        input.description ?? existing.description,
        input.positionId !== undefined ? input.positionId : existing.positionId,
        input.careerGoalSuggestion ?? existing.careerGoalSuggestion,
        JSON.stringify(input.content ?? existing.content),
        nowIso,
        id,
      );

    return this.getById(id);
  }

  remove(id: number): boolean {
    const res = this.db.prepare('DELETE FROM pdi_templates WHERE id = ?').run(id);
    return Number(res.changes) > 0;
  }

  instantiate(templateId: number, input: InstantiateTemplateInput): PdiDetail | null {
    const template = this.getById(templateId);
    if (!template) return null;

    const startDate = input.startDate ?? getTodayIsoDate();
    const objectives = materializeTemplateItems(template.content, startDate);

    this.db.exec('BEGIN');
    let createdPdiId = 0;
    try {
      const pdi = this.pdiRepo.createPdi({
        employeeId: input.employeeId,
        cycleId: input.cycleId,
        title: input.title ?? template.name,
        careerGoal:
          input.careerGoal ??
          (template.careerGoalSuggestion ||
            'Evoluir nas competências estratégicas do cargo.'),
        strengths: '',
        improvementAreas: '',
        planType: 'career_pdi',
        status: 'draft',
        actorName: input.actorName,
        actorRole: input.actorRole,
      });
      createdPdiId = pdi.id;

      for (const obj of objectives) {
        const createdObj = this.pdiContentRepo.createObjective(pdi.id, {
          title: obj.title,
          competency: obj.competency,
          competencyId: obj.competencyId,
          okrId: null,
          category: obj.category,
          successIndicator: obj.successIndicator,
          priority: obj.priority,
        });
        if (!createdObj) continue;

        for (const act of obj.actions) {
          this.pdiContentRepo.createAction(createdObj.id, {
            title: act.title,
            description: act.description,
            model702010: act.model702010,
            dueDate: act.dueDate,
            status: 'not_started',
            progress: 0,
            evidenceNotes: '',
            trainingId: null,
            mentorEmployeeId: null,
            estimatedCost: act.estimatedCost,
          });
        }
      }

      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }

    return this.pdiRepo.getDetail(createdPdiId);
  }
}

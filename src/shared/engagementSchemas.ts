import { z } from 'zod';
import {
  competencyCategorySchema,
  developmentModelSchema,
  isoDateSchema,
  personaRoleSchema,
  priorityLevelSchema,
} from './schemas.js';

export const pdiTemplateActionSchema = z.object({
  title: z.string().trim().min(3, 'Título da ação é obrigatório').max(180),
  description: z.string().trim().max(1000).default(''),
  model702010: developmentModelSchema.default('70_experience'),
  dueOffsetDays: z.number().int().min(1).max(730).default(30),
  estimatedCost: z.number().min(0).default(0),
});

export const pdiTemplateObjectiveSchema = z.object({
  title: z.string().trim().min(3, 'Título do objetivo é obrigatório').max(180),
  competency: z.string().trim().min(2, 'Competência é obrigatória').max(120),
  competencyId: z.number().int().positive().nullable().optional().default(null),
  category: competencyCategorySchema.default('technical'),
  successIndicator: z
    .string()
    .trim()
    .min(3, 'Indicador de sucesso é obrigatório')
    .max(500),
  priority: priorityLevelSchema.default('medium'),
  actions: z.array(pdiTemplateActionSchema).default([]),
});

export const pdiTemplateContentSchema = z.object({
  objectives: z
    .array(pdiTemplateObjectiveSchema)
    .min(1, 'Template deve ter ao menos um objetivo'),
});

export const createPdiTemplateSchema = z.object({
  name: z.string().trim().min(3, 'Nome do template é obrigatório').max(140),
  description: z.string().trim().max(500).default(''),
  positionId: z.number().int().positive().nullable().optional().default(null),
  careerGoalSuggestion: z.string().trim().max(1000).default(''),
  content: pdiTemplateContentSchema,
});

export const updatePdiTemplateSchema = createPdiTemplateSchema.partial().refine(
  (v) => Object.keys(v).length > 0,
  'Informe ao menos um campo para atualizar',
);

export const createTemplateFromPdiSchema = z.object({
  name: z.string().trim().min(3, 'Nome do template é obrigatório').max(140),
  description: z.string().trim().max(500).default(''),
  positionId: z.number().int().positive().nullable().optional().default(null),
});

export const instantiateTemplateSchema = z.object({
  employeeId: z.number().int().positive('Selecione um colaborador válido'),
  cycleId: z.number().int().positive('Selecione um ciclo válido'),
  title: z.string().trim().min(3).max(160).optional(),
  careerGoal: z.string().trim().min(3).max(1000).optional(),
  startDate: isoDateSchema.optional(),
  actorName: z.string().trim().max(120).optional(),
  actorRole: personaRoleSchema.optional(),
});

export type CreatePdiTemplateInput = z.infer<typeof createPdiTemplateSchema>;
export type UpdatePdiTemplateInput = z.infer<typeof updatePdiTemplateSchema>;
export type CreateTemplateFromPdiInput = z.infer<typeof createTemplateFromPdiSchema>;
export type InstantiateTemplateInput = z.infer<typeof instantiateTemplateSchema>;

import { z } from 'zod';
import {
  isoDateSchema,
  pdiPlanTypeSchema,
  personaRoleSchema,
  priorityLevelSchema,
} from './schemas.js';

export const feedbackKindSchema = z.enum([
  'recognition',
  'constructive',
  'feedforward',
  'coaching',
]);

export const feedbackFrameworkSchema = z.enum([
  'sbi',
  'feedforward',
  'start_stop_continue',
  'cnv',
]);

export const feedbackVisibilitySchema = z.enum([
  'shared',
  'draft',
  'private_manager_hr',
]);

export const feedbackDirectionSchema = z.enum([
  'manager_to_employee',
  'employee_to_manager',
  'hr_to_employee',
  'self_reflection',
]);

export const feedbackSeveritySchema = z.enum(['low', 'medium', 'high']);

export const feedbackRequestStatusSchema = z.enum([
  'pending',
  'fulfilled',
  'declined',
]);

export const createContinuousFeedbackSchema = z.object({
  employeeId: z.number().int().positive('Selecione um colaborador válido'),
  authorName: z.string().trim().min(2, 'Autor é obrigatório').max(120),
  authorRole: personaRoleSchema,
  kind: feedbackKindSchema.default('constructive'),
  framework: feedbackFrameworkSchema.optional().default('sbi'),
  visibility: feedbackVisibilitySchema.optional().default('shared'),
  direction: feedbackDirectionSchema.optional(),
  severity: feedbackSeveritySchema.optional().default('medium'),
  competencyId: z.number().int().positive().nullable().optional().default(null),
  cycleId: z.number().int().positive().nullable().optional().default(null),
  requestId: z.number().int().positive().nullable().optional().default(null),
  situation: z
    .string()
    .trim()
    .min(5, 'Descreva a situação/contexto (mínimo 5 caracteres)')
    .max(600),
  behavior: z
    .string()
    .trim()
    .min(5, 'Descreva o comportamento observado (mínimo 5 caracteres)')
    .max(600),
  impact: z
    .string()
    .trim()
    .min(5, 'Descreva o impacto gerado (mínimo 5 caracteres)')
    .max(600),
  feedforward: z.string().trim().max(600).optional().default(''),
  valuesTags: z
    .array(z.string().trim().min(2).max(40))
    .max(6)
    .optional()
    .default([]),
});

export const updateContinuousFeedbackSchema = z
  .object({
    kind: feedbackKindSchema.optional(),
    framework: feedbackFrameworkSchema.optional(),
    visibility: feedbackVisibilitySchema.optional(),
    direction: feedbackDirectionSchema.optional(),
    severity: feedbackSeveritySchema.optional(),
    competencyId: z.number().int().positive().nullable().optional(),
    cycleId: z.number().int().positive().nullable().optional(),
    situation: z.string().trim().min(5).max(600).optional(),
    behavior: z.string().trim().min(5).max(600).optional(),
    impact: z.string().trim().min(5).max(600).optional(),
    feedforward: z.string().trim().max(600).optional(),
    valuesTags: z.array(z.string().trim().min(2).max(40)).max(6).optional(),
  })
  .refine(
    (v) => Object.keys(v).length > 0,
    'Informe ao menos um campo para atualizar o feedback',
  );

export const publishFeedbackSchema = z.object({
  actorName: z.string().trim().min(2, 'Responsável é obrigatório').max(120),
  actorRole: personaRoleSchema,
});

export const respondFeedbackSchema = z.object({
  actorName: z.string().trim().min(2, 'Nome é obrigatório').max(120),
  acknowledge: z.boolean().optional().default(true),
  response: z.string().trim().max(800).optional().default(''),
  helpfulRating: z.number().int().min(1).max(5).nullable().optional(),
});

export const createFeedbackRequestSchema = z.object({
  requesterEmployeeId: z
    .number()
    .int()
    .positive('Selecione o colaborador solicitante'),
  responderName: z
    .string()
    .trim()
    .min(2, 'Informe o nome de quem responderá')
    .max(120),
  responderRole: personaRoleSchema,
  cycleId: z.number().int().positive().nullable().optional().default(null),
  competencyId: z.number().int().positive().nullable().optional().default(null),
  context: z
    .string()
    .trim()
    .min(5, 'Descreva o contexto ou entrega (mínimo 5 caracteres)')
    .max(500),
  questions: z.string().trim().max(600).optional().default(''),
  dueDate: isoDateSchema,
});

export const declineFeedbackRequestSchema = z.object({
  reason: z.string().trim().max(300).optional().default(''),
});

export const convertFeedbackToObjectiveSchema = z.object({
  pdiId: z.number().int().positive('Selecione um PDI válido'),
  title: z.string().trim().min(3).max(180).optional(),
  successIndicator: z.string().trim().min(3).max(500).optional(),
  priority: priorityLevelSchema.optional().default('high'),
  okrId: z.number().int().positive().nullable().optional().default(null),
  autoGenerate702010: z.boolean().optional().default(false),
});

export const generatePdiFromFeedbacksSchema = z.object({
  employeeId: z.number().int().positive('Selecione o colaborador'),
  cycleId: z.number().int().positive('Selecione o ciclo'),
  feedbackIds: z
    .array(z.number().int().positive())
    .min(1, 'Selecione ao menos um feedback para originar o PDI')
    .max(20),
  title: z.string().trim().min(3).max(160).optional(),
  careerGoal: z.string().trim().min(3).max(500).optional(),
  planType: pdiPlanTypeSchema.optional().default('career_pdi'),
  okrId: z.number().int().positive().nullable().optional().default(null),
  autoGenerate702010: z.boolean().optional().default(true),
  includeBudgetFriendlyOnly: z.boolean().optional().default(true),
  includeRecognitionsAsStrengths: z.boolean().optional().default(true),
  actorName: z.string().trim().min(2, 'Responsável é obrigatório').max(120),
  actorRole: personaRoleSchema,
  startDate: isoDateSchema.optional(),
});

export type CreateContinuousFeedbackInput = z.input<
  typeof createContinuousFeedbackSchema
>;
export type ParsedCreateContinuousFeedbackInput = z.infer<
  typeof createContinuousFeedbackSchema
>;
export type UpdateContinuousFeedbackInput = z.infer<
  typeof updateContinuousFeedbackSchema
>;
export type PublishFeedbackInput = z.infer<typeof publishFeedbackSchema>;
export type RespondFeedbackInput = z.input<typeof respondFeedbackSchema>;
export type ParsedRespondFeedbackInput = z.infer<typeof respondFeedbackSchema>;
export type CreateFeedbackRequestInput = z.input<
  typeof createFeedbackRequestSchema
>;
export type ParsedCreateFeedbackRequestInput = z.infer<
  typeof createFeedbackRequestSchema
>;
export type DeclineFeedbackRequestInput = z.input<
  typeof declineFeedbackRequestSchema
>;
export type ConvertFeedbackToObjectiveInput = z.input<
  typeof convertFeedbackToObjectiveSchema
>;
export type ParsedConvertFeedbackToObjectiveInput = z.infer<
  typeof convertFeedbackToObjectiveSchema
>;
export type GeneratePdiFromFeedbacksInput = z.input<
  typeof generatePdiFromFeedbacksSchema
>;
export type ParsedGeneratePdiFromFeedbacksInput = z.infer<
  typeof generatePdiFromFeedbacksSchema
>;

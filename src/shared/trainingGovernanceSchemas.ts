import { z } from 'zod';
import { personaRoleSchema } from './schemas.js';

export const trainingRequestStatusSchema = z.enum([
  'pending_manager',
  'pending_hr',
  'approved',
  'rejected',
]);

export const createTrainingRequestSchema = z
  .object({
    employeeId: z.number().int().positive('Selecione um colaborador válido'),
    cycleId: z.number().int().positive('Selecione um ciclo válido'),
    trainingId: z.number().int().positive().nullable().optional().default(null),
    pdiActionId: z.number().int().positive().nullable().optional().default(null),
    customTitle: z.string().trim().max(180).optional().default(''),
    provider: z.string().trim().max(140).optional().default(''),
    estimatedCost: z
      .number()
      .min(0, 'Custo estimado não pode ser negativo')
      .optional()
      .default(0),
    justification: z
      .string()
      .trim()
      .min(5, 'Justificativa é obrigatória (mínimo 5 caracteres)')
      .max(800),
  })
  .refine(
    (data) => data.trainingId !== null || data.customTitle.trim().length >= 3,
    {
      message: 'Selecione um treinamento do catálogo ou informe o título do curso.',
      path: ['customTitle'],
    },
  );

export const decideTrainingRequestSchema = z.object({
  decision: z.enum(['approve', 'reject']),
  actorName: z.string().trim().min(2, 'Responsável é obrigatório').max(120),
  actorRole: personaRoleSchema,
  notes: z.string().trim().max(800).optional().default(''),
});

export const createTrainingEvaluationSchema = z.object({
  trainingId: z.number().int().positive('Selecione um treinamento válido'),
  employeeId: z.number().int().positive('Selecione um colaborador válido'),
  pdiActionId: z.number().int().positive().nullable().optional().default(null),
  reactionScore: z.number().int().min(1).max(5),
  npsScore: z.number().int().min(0).max(10),
  wouldRecommend: z.boolean().default(true),
  reactionNotes: z.string().trim().max(800).optional().default(''),
});

export const evaluateTrainingApplicationSchema = z.object({
  applicationScore: z.number().int().min(1).max(5),
  applicationNotes: z
    .string()
    .trim()
    .min(3, 'Descreva evidências de aplicação prática')
    .max(800),
  evaluatedBy: z.string().trim().min(2, 'Avaliador é obrigatório').max(120),
});

export type CreateTrainingRequestInput = z.infer<
  typeof createTrainingRequestSchema
>;
export type DecideTrainingRequestInput = z.infer<
  typeof decideTrainingRequestSchema
>;
export type CreateTrainingEvaluationInput = z.infer<
  typeof createTrainingEvaluationSchema
>;
export type EvaluateTrainingApplicationInput = z.infer<
  typeof evaluateTrainingApplicationSchema
>;

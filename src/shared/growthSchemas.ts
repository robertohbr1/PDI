import { z } from 'zod';
import { personaRoleSchema } from './schemas.js';
export {
  convertFeedbackToObjectiveSchema,
  createContinuousFeedbackSchema,
  createFeedbackRequestSchema,
  declineFeedbackRequestSchema,
  feedbackDirectionSchema,
  feedbackFrameworkSchema,
  feedbackKindSchema,
  feedbackRequestStatusSchema,
  feedbackSeveritySchema,
  feedbackVisibilitySchema,
  generatePdiFromFeedbacksSchema,
  publishFeedbackSchema,
  respondFeedbackSchema,
  updateContinuousFeedbackSchema,
  type ConvertFeedbackToObjectiveInput,
  type CreateContinuousFeedbackInput,
  type CreateFeedbackRequestInput,
  type DeclineFeedbackRequestInput,
  type GeneratePdiFromFeedbacksInput,
  type PublishFeedbackInput,
  type RespondFeedbackInput,
  type UpdateContinuousFeedbackInput,
} from './feedbackSchemas.js';

export const okrStatusSchema = z.enum(['on_track', 'at_risk', 'completed']);

export const createStrategicOkrSchema = z.object({
  cycleId: z.number().int().positive('Selecione um ciclo válido'),
  department: z
    .string()
    .trim()
    .min(2, 'Informe o departamento ou "Corporativo"')
    .max(100),
  title: z.string().trim().min(3, 'Título do OKR é obrigatório').max(180),
  keyResults: z
    .string()
    .trim()
    .min(3, 'Descreva os Resultados-Chave')
    .max(800),
  ownerName: z.string().trim().min(2, 'Responsável é obrigatório').max(120),
  progress: z.number().int().min(0).max(100).optional().default(0),
  status: okrStatusSchema.optional().default('on_track'),
});

export const updateStrategicOkrSchema = createStrategicOkrSchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo para atualizar');

export const acknowledgePdiSchema = z.object({
  role: z.enum(['employee', 'manager']),
  actorName: z.string().trim().min(2, 'Nome é obrigatório').max(120),
});

export const carryOverPdiSchema = z.object({
  targetCycleId: z.number().int().positive('Selecione o ciclo de destino'),
  title: z.string().trim().min(3).max(160).optional(),
  actorName: z.string().trim().min(2, 'Responsável é obrigatório').max(120),
  actorRole: personaRoleSchema,
  shiftDays: z.number().int().min(15).max(365).optional().default(90),
});

export type CreateStrategicOkrInput = z.infer<typeof createStrategicOkrSchema>;
export type UpdateStrategicOkrInput = z.infer<typeof updateStrategicOkrSchema>;
export type AcknowledgePdiInput = z.infer<typeof acknowledgePdiSchema>;
export type CarryOverPdiInput = z.infer<typeof carryOverPdiSchema>;

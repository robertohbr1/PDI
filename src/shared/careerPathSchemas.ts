import { z } from 'zod';
import { isoDateSchema, personaRoleSchema } from './schemas.js';

export const generatePdiFromCareerPathSchema = z.object({
  targetPositionId: z
    .number()
    .int()
    .positive('Selecione um cargo-alvo válido'),
  cycleId: z.number().int().positive('Selecione um ciclo válido'),
  title: z.string().trim().min(3).max(160).optional(),
  careerGoal: z.string().trim().min(5).max(500).optional(),
  startDate: isoDateSchema.optional(),
  maxObjectives: z.number().int().min(1).max(6).optional().default(3),
  includeBudgetFriendlyOnly: z.boolean().optional().default(false),
  actorName: z.string().trim().min(2).max(120).optional().default('Colaborador'),
  actorRole: personaRoleSchema.optional().default('employee'),
});

export type GeneratePdiFromCareerPathInput = z.infer<
  typeof generatePdiFromCareerPathSchema
>;

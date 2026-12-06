import { z } from 'zod';
import { isoDateSchema, personaRoleSchema } from './schemas.js';

export const calibrationStatusSchema = z.enum([
  'draft',
  'in_calibration',
  'calibrated',
  'released',
]);

export const calibrationActionSchema = z.enum([
  'submitted_for_calibration',
  'calibrated',
  'released',
  'reopened',
]);

export const riskLevelSchema = z.enum(['low', 'medium', 'high']);

export const calibrateReviewSchema = z.object({
  action: calibrationActionSchema,
  performance: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  potential: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  actorName: z.string().trim().min(2, 'Autor é obrigatório').max(120),
  actorRole: personaRoleSchema,
  justification: z.string().trim().max(1000).optional().default(''),
});

export const releaseCycleCalibrationSchema = z.object({
  cycleId: z.number().int().positive('Selecione um ciclo válido'),
  actorName: z.string().trim().min(2, 'Autor é obrigatório').max(120),
  actorRole: personaRoleSchema,
});

export const upsertRetentionRiskSchema = z.object({
  flightRisk: riskLevelSchema,
  impactOfLoss: riskLevelSchema,
  riskFactors: z.string().trim().max(1000).default(''),
  mitigationPlan: z.string().trim().max(1000).default(''),
  assessedBy: z.string().trim().min(2, 'Avaliador é obrigatório').max(120),
});

export const generateSuccessionPdiSchema = z.object({
  cycleId: z.number().int().positive('Selecione um ciclo válido'),
  startDate: isoDateSchema.optional(),
  actorName: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .optional()
    .default('RH / People'),
  actorRole: personaRoleSchema.optional().default('hr'),
});

export type CalibrateReviewInput = z.infer<typeof calibrateReviewSchema>;
export type ReleaseCycleCalibrationInput = z.infer<
  typeof releaseCycleCalibrationSchema
>;
export type UpsertRetentionRiskInput = z.infer<
  typeof upsertRetentionRiskSchema
>;
export type GenerateSuccessionPdiInput = z.infer<
  typeof generateSuccessionPdiSchema
>;

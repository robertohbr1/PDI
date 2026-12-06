import { z } from 'zod';
import { competencyCategorySchema } from './schemas.js';

export const successionReadinessSchema = z.enum([
  'ready_now',
  'ready_1_2_years',
  'ready_3_plus',
]);

export const createCareerTrackSchema = z.object({
  name: z.string().trim().min(2, 'Nome da trilha é obrigatório').max(120),
  department: z.string().trim().min(2, 'Departamento é obrigatório').max(100),
  description: z.string().trim().max(500).default(''),
});

export const updateCareerTrackSchema = createCareerTrackSchema.partial().refine(
  (v) => Object.keys(v).length > 0,
  'Informe ao menos um campo para atualizar',
);

export const createJobPositionSchema = z.object({
  name: z.string().trim().min(2, 'Nome do cargo é obrigatório').max(120),
  department: z.string().trim().min(2, 'Departamento é obrigatório').max(100),
  trackId: z.number().int().positive().nullable().optional().default(null),
  levelOrder: z.number().int().min(1).max(20).default(1),
  isCritical: z.boolean().default(false),
  description: z.string().trim().max(500).default(''),
});

export const updateJobPositionSchema = createJobPositionSchema.partial().refine(
  (v) => Object.keys(v).length > 0,
  'Informe ao menos um campo para atualizar',
);

export const createCompetencySchema = z.object({
  name: z.string().trim().min(2, 'Nome da competência é obrigatório').max(120),
  category: competencyCategorySchema.default('technical'),
  description: z.string().trim().max(500).default(''),
});

export const updateCompetencySchema = createCompetencySchema.partial().refine(
  (v) => Object.keys(v).length > 0,
  'Informe ao menos um campo para atualizar',
);

export const setPositionCompetenciesSchema = z.object({
  items: z.array(
    z.object({
      competencyId: z.number().int().positive(),
      expectedLevel: z.number().int().min(1).max(5),
    }),
  ),
});

export const saveAssessmentLevelSchema = z.object({
  competencyId: z.number().int().positive(),
  level: z.number().int().min(1).max(5),
});

export const upsertPerformanceReviewSchema = z.object({
  employeeId: z.number().int().positive('Selecione um colaborador válido'),
  cycleId: z.number().int().positive('Selecione um ciclo válido'),
  performance: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  potential: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  reviewerName: z.string().trim().min(2, 'Avaliador é obrigatório').max(120),
  notes: z.string().trim().max(1500).default(''),
});

export const createSuccessionCandidateSchema = z.object({
  positionId: z.number().int().positive('Selecione um cargo crítico'),
  employeeId: z.number().int().positive('Selecione um sucessor'),
  readiness: successionReadinessSchema,
  notes: z.string().trim().max(800).default(''),
});

export const updateSuccessionCandidateSchema = z
  .object({
    readiness: successionReadinessSchema.optional(),
    notes: z.string().trim().max(800).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo para atualizar');

export type CreateCareerTrackInput = z.infer<typeof createCareerTrackSchema>;
export type UpdateCareerTrackInput = z.infer<typeof updateCareerTrackSchema>;
export type CreateJobPositionInput = z.infer<typeof createJobPositionSchema>;
export type UpdateJobPositionInput = z.infer<typeof updateJobPositionSchema>;
export type CreateCompetencyInput = z.infer<typeof createCompetencySchema>;
export type UpdateCompetencyInput = z.infer<typeof updateCompetencySchema>;
export type SetPositionCompetenciesInput = z.infer<typeof setPositionCompetenciesSchema>;
export type SaveAssessmentLevelInput = z.infer<typeof saveAssessmentLevelSchema>;
export type UpsertPerformanceReviewInput = z.infer<typeof upsertPerformanceReviewSchema>;
export type CreateSuccessionCandidateInput = z.infer<typeof createSuccessionCandidateSchema>;
export type UpdateSuccessionCandidateInput = z.infer<typeof updateSuccessionCandidateSchema>;

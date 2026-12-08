import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const isoDateSchema = z
  .string()
  .trim()
  .regex(isoDateRegex, 'Data deve estar no formato AAAA-MM-DD');

export const cycleStatusSchema = z.enum(['planned', 'active', 'closed']);
export const pdiStatusSchema = z.enum([
  'draft',
  'submitted',
  'returned',
  'active',
  'completed',
  'paused',
]);
export const pdiPlanTypeSchema = z.enum([
  'career_pdi',
  'onboarding_30_60_90',
  'succession',
  'pip',
]);
export const personaRoleSchema = z.enum(['employee', 'manager', 'hr']);
export const competencyCategorySchema = z.enum([
  'technical',
  'behavioral',
  'leadership',
  'business',
]);
export const priorityLevelSchema = z.enum(['low', 'medium', 'high']);
export const developmentModelSchema = z.enum([
  '70_experience',
  '20_social',
  '10_formal',
]);
export const actionStatusSchema = z.enum([
  'not_started',
  'in_progress',
  'completed',
  'blocked',
]);
export const checkinAuthorRoleSchema = z.enum(['manager', 'hr', 'employee']);
export const checkinSentimentSchema = z.enum([
  'on_track',
  'attention',
  'at_risk',
]);

export const createEmployeeSchema = z.object({
  name: z.string().trim().min(2, 'Nome deve ter pelo menos 2 caracteres').max(120),
  email: z.string().trim().email('E-mail inválido').max(160),
  role: z.string().trim().min(2, 'Cargo é obrigatório').max(120),
  department: z.string().trim().min(2, 'Departamento é obrigatório').max(100),
  managerName: z.string().trim().min(2, 'Nome do gestor é obrigatório').max(120),
  hireDate: isoDateSchema,
  active: z.boolean().default(true),
  positionId: z.number().int().positive().nullable().optional().default(null),
  isMentor: z.boolean().optional().default(false),
  mentorExpertise: z.string().trim().max(300).optional().default(''),
  maxMentees: z.number().int().min(1).max(20).optional().default(3),
});

export const updateEmployeeSchema = createEmployeeSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  'Informe ao menos um campo para atualizar',
);

const cycleBaseSchema = z.object({
  name: z.string().trim().min(2, 'Nome do ciclo é obrigatório').max(120),
  startDate: isoDateSchema,
  endDate: isoDateSchema,
  status: cycleStatusSchema.default('planned'),
  description: z.string().trim().max(500).default(''),
});

export const createCycleSchema = cycleBaseSchema.refine(
  (data) => data.endDate >= data.startDate,
  {
    message: 'Data de término deve ser igual ou posterior à data de início',
    path: ['endDate'],
  },
);

export const updateCycleSchema = cycleBaseSchema
  .partial()
  .refine(
    (value) => Object.keys(value).length > 0,
    'Informe ao menos um campo para atualizar',
  )
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return data.endDate >= data.startDate;
      }
      return true;
    },
    {
      message: 'Data de término deve ser igual ou posterior à data de início',
      path: ['endDate'],
    },
  );

export const createPdiSchema = z.object({
  employeeId: z.number().int().positive('Selecione um colaborador válido'),
  cycleId: z.number().int().positive('Selecione um ciclo válido'),
  title: z.string().trim().min(3, 'Título do PDI é obrigatório').max(160),
  careerGoal: z
    .string()
    .trim()
    .min(3, 'Objetivo de carreira é obrigatório')
    .max(1000),
  strengths: z.string().trim().max(1500).default(''),
  improvementAreas: z.string().trim().max(1500).default(''),
  careerAspirations: z.string().trim().max(1500).optional(),
  motivators: z.string().trim().max(1000).optional(),
  energyDrainers: z.string().trim().max(1000).optional(),
  planType: pdiPlanTypeSchema.optional().default('career_pdi'),
  status: pdiStatusSchema.default('draft'),
  actorName: z.string().trim().max(120).optional(),
  actorRole: personaRoleSchema.optional(),
  createdByRole: personaRoleSchema.optional(),
});

export const updatePdiSchema = createPdiSchema
  .omit({ employeeId: true, actorName: true, actorRole: true })
  .partial()
  .refine(
    (value) => Object.keys(value).length > 0,
    'Informe ao menos um campo para atualizar',
  );

export const createObjectiveSchema = z.object({
  title: z.string().trim().min(3, 'Título do objetivo é obrigatório').max(180),
  competency: z.string().trim().min(2, 'Competência é obrigatória').max(120),
  competencyId: z.number().int().positive().nullable().optional().default(null),
  okrId: z.number().int().positive().nullable().optional().default(null),
  category: competencyCategorySchema.default('technical'),
  successIndicator: z
    .string()
    .trim()
    .min(3, 'Indicador de sucesso é obrigatório')
    .max(500),
  priority: priorityLevelSchema.default('medium'),
});

export const updateObjectiveSchema = createObjectiveSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  'Informe ao menos um campo para atualizar',
);

export const createActionSchema = z.object({
  title: z.string().trim().min(3, 'Título da ação é obrigatório').max(180),
  description: z.string().trim().max(1000).default(''),
  model702010: developmentModelSchema.default('70_experience'),
  dueDate: isoDateSchema,
  status: actionStatusSchema.default('not_started'),
  progress: z.number().int().min(0).max(100).default(0),
  evidenceNotes: z.string().trim().max(1000).default(''),
  trainingId: z.number().int().positive().nullable().optional().default(null),
  mentorEmployeeId: z.number().int().positive().nullable().optional().default(null),
  estimatedCost: z.number().min(0, 'Custo estimado não pode ser negativo').optional().default(0),
});

export const updateActionSchema = createActionSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  'Informe ao menos um campo para atualizar',
);

export const createCheckinSchema = z.object({
  checkinDate: isoDateSchema,
  authorName: z.string().trim().min(2, 'Nome do autor é obrigatório').max(120),
  authorRole: checkinAuthorRoleSchema.default('manager'),
  summary: z.string().trim().min(3, 'Resumo do check-in é obrigatório').max(1500),
  achievements: z.string().trim().max(1500).default(''),
  blockers: z.string().trim().max(1500).default(''),
  nextSteps: z.string().trim().max(1500).default(''),
  sentiment: checkinSentimentSchema.default('on_track'),
});

export const workflowTransitionSchema = z.object({
  actorName: z.string().trim().min(2, 'Nome do responsável é obrigatório').max(120),
  actorRole: personaRoleSchema,
  comment: z.string().trim().max(1000).default(''),
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type UpdateEmployeeInput = z.infer<typeof updateEmployeeSchema>;
export type CreateCycleInput = z.infer<typeof createCycleSchema>;
export type UpdateCycleInput = z.infer<typeof updateCycleSchema>;
export type CreatePdiInput = z.infer<typeof createPdiSchema>;
export type UpdatePdiInput = z.infer<typeof updatePdiSchema>;
export type CreateObjectiveInput = z.infer<typeof createObjectiveSchema>;
export type UpdateObjectiveInput = z.infer<typeof updateObjectiveSchema>;
export type CreateActionInput = z.infer<typeof createActionSchema>;
export type UpdateActionInput = z.infer<typeof updateActionSchema>;
export type CreateCheckinInput = z.infer<typeof createCheckinSchema>;
export type WorkflowTransitionInput = z.infer<typeof workflowTransitionSchema>;

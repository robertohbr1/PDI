import { z } from 'zod';
import {
  competencyCategorySchema,
  developmentModelSchema,
  isoDateSchema,
  pdiPlanTypeSchema,
  personaRoleSchema,
  priorityLevelSchema,
} from './schemas.js';

export const backlogSourceTypeSchema = z.enum([
  'feedback_180',
  'competency_gap',
  'self_reflection',
]);
export const backlogStatusSchema = z.enum(['open', 'converted_to_pdi', 'archived']);

export const createBacklogItemSchema = z.object({
  employeeId: z.number().int().positive(),
  sourceType: backlogSourceTypeSchema.default('self_reflection'),
  feedbackId: z.number().int().positive().nullable().optional().default(null),
  competencyId: z.number().int().positive().nullable().optional().default(null),
  title: z.string().trim().min(3, 'Título do tema é obrigatório').max(180),
  notes: z.string().trim().max(1000).optional().default(''),
  priority: priorityLevelSchema.optional().default('medium'),
});

export const updateBacklogItemSchema = z
  .object({
    title: z.string().trim().min(3).max(180).optional(),
    notes: z.string().trim().max(1000).optional(),
    priority: priorityLevelSchema.optional(),
    status: backlogStatusSchema.optional(),
    convertedPdiId: z.number().int().positive().nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo para atualizar');

export const supportCategorySchema = z.enum([
  'time',
  'budget',
  'exposure',
  'mentoring',
  'tools',
  'other',
]);

export const supportStatusSchema = z.enum([
  'requested',
  'agreed',
  'in_progress',
  'fulfilled',
  'declined',
]);

export const wizardActionInputSchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(1200).optional().default(''),
  model702010: developmentModelSchema,
  dueDate: isoDateSchema,
  estimatedCost: z.number().min(0).max(500000).optional().default(0),
  trainingId: z.number().int().positive().nullable().optional().default(null),
  mentorEmployeeId: z.number().int().positive().nullable().optional().default(null),
});

export const wizardObjectiveInputSchema = z.object({
  title: z.string().trim().min(3).max(180),
  competency: z.string().trim().min(2).max(120),
  competencyId: z.number().int().positive().nullable().optional().default(null),
  okrId: z.number().int().positive().nullable().optional().default(null),
  category: competencyCategorySchema.default('technical'),
  successIndicator: z.string().trim().min(5).max(300),
  priority: priorityLevelSchema.default('high'),
  actions: z.array(wizardActionInputSchema).min(1, 'Cada objetivo precisa de ao menos 1 ação').max(8),
});

export const wizardSupportInputSchema = z.object({
  category: supportCategorySchema,
  description: z.string().trim().min(3).max(400),
  dueDate: isoDateSchema.nullable().optional().default(null),
});

export const pdiWizardCreateSchema = z.object({
  employeeId: z.number().int().positive(),
  cycleId: z.number().int().positive(),
  title: z.string().trim().min(3).max(160),
  careerGoal: z.string().trim().min(5).max(1000),
  careerAspirations: z.string().trim().max(1500).optional().default(''),
  motivators: z.string().trim().max(1000).optional().default(''),
  energyDrainers: z.string().trim().max(1000).optional().default(''),
  strengths: z.string().trim().max(1500).optional().default(''),
  improvementAreas: z.string().trim().max(1500).optional().default(''),
  planType: pdiPlanTypeSchema.optional().default('career_pdi'),
  actorName: z.string().trim().min(2).max(120),
  actorRole: personaRoleSchema.optional().default('employee'),
  objectives: z
    .array(wizardObjectiveInputSchema)
    .min(1, 'Defina ao menos 1 objetivo SMART')
    .max(3, 'Recomendado focar em no máximo 3 objetivos por ciclo'),
  supportCommitments: z.array(wizardSupportInputSchema).max(6).optional().default([]),
  backlogItemIds: z.array(z.number().int().positive()).optional().default([]),
  submitAfterCreate: z.boolean().optional().default(false),
});

export const createPdiCommentSchema = z.object({
  objectiveId: z.number().int().positive().nullable().optional().default(null),
  actionId: z.number().int().positive().nullable().optional().default(null),
  parentCommentId: z.number().int().positive().nullable().optional().default(null),
  authorName: z.string().trim().min(2).max(120),
  authorRole: personaRoleSchema,
  commentType: z.enum(['comment', 'suggestion']).default('comment'),
  content: z.string().trim().min(2).max(1500),
  suggestedText: z.string().trim().max(1000).optional().default(''),
});

export const decidePdiCommentSchema = z.object({
  decision: z.enum(['accepted', 'declined', 'resolved']),
  actorName: z.string().trim().min(2).max(120),
});

export const createSupportCommitmentSchema = z.object({
  category: supportCategorySchema,
  description: z.string().trim().min(3).max(500),
  ownerName: z.string().trim().min(2).max(120).optional().default(''),
  dueDate: isoDateSchema.nullable().optional().default(null),
});

export const updateSupportCommitmentSchema = z
  .object({
    status: supportStatusSchema.optional(),
    managerNotes: z.string().trim().max(1000).optional(),
    description: z.string().trim().min(3).max(500).optional(),
    dueDate: isoDateSchema.nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo para atualizar');

export const createChangeRequestSchema = z.object({
  requestedByEmployeeId: z.number().int().positive(),
  requestedByName: z.string().trim().min(2).max(120),
  reason: z.string().trim().min(5, 'Explique o motivo da revisão').max(1000),
  proposedChanges: z.string().trim().min(5, 'Descreva os ajustes propostos').max(1500),
});

export const decideChangeRequestSchema = z.object({
  decision: z.enum(['approved', 'declined']),
  decisionByName: z.string().trim().min(2).max(120),
  decisionNotes: z.string().trim().max(1000).optional().default(''),
});

export const createReflectionEntrySchema = z.object({
  employeeId: z.number().int().positive(),
  cycleId: z.number().int().positive().nullable().optional().default(null),
  pdiActionId: z.number().int().positive().nullable().optional().default(null),
  entryType: z.enum(['learning_reflection', 'brag_achievement']).default('learning_reflection'),
  title: z.string().trim().min(3).max(180),
  whatLearned: z.string().trim().min(5).max(2000),
  howApplied: z.string().trim().max(2000).optional().default(''),
  impactSummary: z.string().trim().max(1500).optional().default(''),
  tags: z.array(z.string().trim().min(1).max(40)).max(8).optional().default([]),
  entryDate: isoDateSchema.optional(),
});

export const updateReflectionEntrySchema = createReflectionEntrySchema
  .omit({ employeeId: true })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo para atualizar');

export const createPulseCheckinSchema = z.object({
  employeeId: z.number().int().positive(),
  pdiId: z.number().int().positive().nullable().optional().default(null),
  weekStart: isoDateSchema,
  moodScore: z.number().int().min(1).max(5),
  confidenceScore: z.number().int().min(1).max(5),
  progressNote: z.string().trim().min(3).max(1000),
  blockers: z.string().trim().max(1000).optional().default(''),
  helpNeeded: z.string().trim().max(800).optional().default(''),
});

export const createOneOnOneSchema = z.object({
  employeeId: z.number().int().positive(),
  managerName: z.string().trim().min(2).max(120),
  pdiId: z.number().int().positive().nullable().optional().default(null),
  scheduledAt: z.string().trim().min(10).max(40),
  durationMinutes: z.number().int().min(15).max(180).default(45),
  summaryNotes: z.string().trim().max(2000).optional().default(''),
  carryRecurringFromPrevious: z.boolean().optional().default(true),
  initialAgendaItems: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(200),
        notes: z.string().trim().max(800).optional().default(''),
        proposedByRole: personaRoleSchema.default('employee'),
        proposedByName: z.string().trim().min(2).max(120),
        recurring: z.boolean().optional().default(false),
      }),
    )
    .max(12)
    .optional()
    .default([]),
});

export const updateOneOnOneSchema = z
  .object({
    scheduledAt: z.string().trim().min(10).max(40).optional(),
    durationMinutes: z.number().int().min(15).max(180).optional(),
    status: z.enum(['scheduled', 'completed', 'cancelled']).optional(),
    summaryNotes: z.string().trim().max(2000).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo para atualizar');

export const createAgendaItemSchema = z.object({
  title: z.string().trim().min(2).max(200),
  notes: z.string().trim().max(800).optional().default(''),
  proposedByRole: personaRoleSchema.default('employee'),
  proposedByName: z.string().trim().min(2).max(120),
  recurring: z.boolean().optional().default(false),
});

export const updateAgendaItemSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    notes: z.string().trim().max(800).optional(),
    recurring: z.boolean().optional(),
    completed: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo para atualizar');

export const convertAgendaItemToActionSchema = z.object({
  objectiveId: z.number().int().positive(),
  dueDate: isoDateSchema,
  model702010: developmentModelSchema.optional().default('70_experience'),
});

export type CreateBacklogItemInput = z.infer<typeof createBacklogItemSchema>;
export type UpdateBacklogItemInput = z.infer<typeof updateBacklogItemSchema>;
export type PdiWizardCreateInput = z.infer<typeof pdiWizardCreateSchema>;
export type CreatePdiCommentInput = z.infer<typeof createPdiCommentSchema>;
export type DecidePdiCommentInput = z.infer<typeof decidePdiCommentSchema>;
export type CreateSupportCommitmentInput = z.infer<typeof createSupportCommitmentSchema>;
export type UpdateSupportCommitmentInput = z.infer<typeof updateSupportCommitmentSchema>;
export type CreateChangeRequestInput = z.infer<typeof createChangeRequestSchema>;
export type DecideChangeRequestInput = z.infer<typeof decideChangeRequestSchema>;
export type CreateReflectionEntryInput = z.infer<typeof createReflectionEntrySchema>;
export type UpdateReflectionEntryInput = z.infer<typeof updateReflectionEntrySchema>;
export type CreatePulseCheckinInput = z.infer<typeof createPulseCheckinSchema>;
export type CreateOneOnOneInput = z.infer<typeof createOneOnOneSchema>;
export type UpdateOneOnOneInput = z.infer<typeof updateOneOnOneSchema>;
export type CreateAgendaItemInput = z.infer<typeof createAgendaItemSchema>;
export type UpdateAgendaItemInput = z.infer<typeof updateAgendaItemSchema>;
export type ConvertAgendaItemToActionInput = z.infer<typeof convertAgendaItemToActionSchema>;

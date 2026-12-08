import { z } from 'zod';
import { isoDateSchema, personaRoleSchema } from './schemas.js';

export const opportunityKindSchema = z.enum([
  'project',
  'shadowing',
  'job_rotation',
  'gig',
  'task_force',
]);
export const opportunityStatusSchema = z.enum(['open', 'in_progress', 'closed']);

export const createOpportunitySchema = z.object({
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().min(10).max(2000),
  kind: opportunityKindSchema,
  department: z.string().trim().min(2).max(100),
  ownerName: z.string().trim().min(2).max(120),
  competencyIds: z.array(z.number().int().positive()).max(8).default([]),
  hoursPerWeek: z.number().int().min(1).max(40).default(4),
  durationWeeks: z.number().int().min(1).max(52).default(8),
  maxParticipants: z.number().int().min(1).max(50).default(2),
  status: opportunityStatusSchema.default('open'),
});

export const updateOpportunitySchema = createOpportunitySchema
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo para atualizar');

export const applyOpportunitySchema = z.object({
  employeeId: z.number().int().positive(),
  motivation: z.string().trim().min(5).max(1200),
});

export const decideApplicationSchema = z.object({
  decision: z.enum(['accepted', 'declined', 'completed']),
  decisionNotes: z.string().trim().max(800).optional().default(''),
});

export const addApplicationToPdiSchema = z.object({
  objectiveId: z.number().int().positive(),
  dueDate: isoDateSchema,
});

export const kudosReactionSchema = z.enum(['applause', 'star', 'heart', 'rocket']);

export const createKudosPostSchema = z.object({
  fromName: z.string().trim().min(2).max(120),
  fromRole: personaRoleSchema,
  toEmployeeId: z.number().int().positive(),
  culturalValue: z.string().trim().min(2).max(80),
  message: z.string().trim().min(5).max(1000),
});

export const toggleKudosReactionSchema = z.object({
  reaction: kudosReactionSchema,
  actorName: z.string().trim().min(2).max(120),
});

export const aiBaseActorSchema = z.object({
  actorName: z.string().trim().min(2).max(120),
  actorRole: personaRoleSchema,
  optIn: z.boolean().default(true),
});

export const aiRefineSmartSchema = aiBaseActorSchema.extend({
  title: z.string().trim().min(3).max(200),
  successIndicator: z.string().trim().max(300).optional().default(''),
  competency: z.string().trim().min(2).max(120),
  careerGoal: z.string().trim().max(500).optional().default(''),
  dueDate: isoDateSchema.optional(),
});

export const aiSummarizeFeedbacksSchema = aiBaseActorSchema.extend({
  employeeId: z.number().int().positive(),
});

export const aiSuggestAgendaSchema = aiBaseActorSchema.extend({
  employeeId: z.number().int().positive(),
  pdiId: z.number().int().positive().nullable().optional().default(null),
});

export const aiRewriteFeedbackSchema = aiBaseActorSchema.extend({
  situation: z.string().trim().min(3).max(1500),
  behavior: z.string().trim().min(3).max(1500),
  impact: z.string().trim().min(3).max(1500),
  feedforward: z.string().trim().max(1500).optional().default(''),
});

export const integrationProviderSchema = z.enum(['slack', 'teams', 'lms_sync', 'smtp_email']);

export const updateIntegrationConfigSchema = z.object({
  enabled: z.boolean().optional(),
  mode: z.enum(['simulated', 'live']).optional(),
  webhookUrl: z.string().trim().max(500).optional(),
  configJson: z.string().trim().max(2000).optional(),
});

export const testIntegrationSchema = z.object({
  title: z.string().trim().min(2).max(140).optional().default('Teste de integração PDI Hub'),
  message: z
    .string()
    .trim()
    .min(3)
    .max(600)
    .optional()
    .default('Notificação de teste disparada pelo PDI Hub.'),
});

export const lmsSyncSchema = z.object({
  completions: z
    .array(
      z.object({
        employeeEmail: z.string().trim().email(),
        trainingTitle: z.string().trim().min(2).max(200),
        completedAt: isoDateSchema,
        certificateUrl: z.string().trim().max(500).optional().default(''),
      }),
    )
    .min(1)
    .max(200),
});

export type CreateOpportunityInput = z.infer<typeof createOpportunitySchema>;
export type UpdateOpportunityInput = z.infer<typeof updateOpportunitySchema>;
export type ApplyOpportunityInput = z.infer<typeof applyOpportunitySchema>;
export type DecideApplicationInput = z.infer<typeof decideApplicationSchema>;
export type AddApplicationToPdiInput = z.infer<typeof addApplicationToPdiSchema>;
export type CreateKudosPostInput = z.infer<typeof createKudosPostSchema>;
export type ToggleKudosReactionInput = z.infer<typeof toggleKudosReactionSchema>;
export type AiRefineSmartInput = z.infer<typeof aiRefineSmartSchema>;
export type AiSummarizeFeedbacksInput = z.infer<typeof aiSummarizeFeedbacksSchema>;
export type AiSuggestAgendaInput = z.infer<typeof aiSuggestAgendaSchema>;
export type AiRewriteFeedbackInput = z.infer<typeof aiRewriteFeedbackSchema>;
export type UpdateIntegrationConfigInput = z.infer<typeof updateIntegrationConfigSchema>;
export type TestIntegrationInput = z.infer<typeof testIntegrationSchema>;
export type LmsSyncInput = z.infer<typeof lmsSyncSchema>;

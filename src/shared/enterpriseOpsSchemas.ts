import { z } from 'zod';
import { isoDateSchema, personaRoleSchema } from './schemas.js';

export const createMentorshipRequestSchema = z
  .object({
    mentorEmployeeId: z.number().int().positive('Selecione um mentor válido'),
    menteeEmployeeId: z.number().int().positive('Selecione um mentorado válido'),
    competencyId: z.number().int().positive().nullable().optional().default(null),
    goal: z
      .string()
      .trim()
      .min(5, 'Descreva o objetivo da mentoria (mínimo 5 caracteres)')
      .max(600),
  })
  .refine((data) => data.mentorEmployeeId !== data.menteeEmployeeId, {
    message: 'Mentor e mentorado não podem ser a mesma pessoa.',
    path: ['menteeEmployeeId'],
  });

export const decideMentorshipRequestSchema = z.object({
  action: z.enum(['accept', 'decline', 'complete']),
  actorName: z.string().trim().min(2).max(120),
  actorRole: personaRoleSchema,
  notes: z.string().trim().max(600).optional().default(''),
});

export const createMentorshipSessionSchema = z.object({
  sessionDate: isoDateSchema,
  durationMinutes: z.number().int().min(15).max(240).optional().default(45),
  topics: z
    .string()
    .trim()
    .min(3, 'Informe os tópicos abordados na sessão')
    .max(800),
  actionItems: z.string().trim().max(800).optional().default(''),
  recordedBy: z.string().trim().min(2).max(120),
});

export const complianceCategorySchema = z.enum([
  'regulatory',
  'security',
  'ethics',
  'technical',
]);

export const createComplianceRequirementSchema = z.object({
  title: z.string().trim().min(3, 'Título do requisito é obrigatório').max(160),
  category: complianceCategorySchema.default('regulatory'),
  department: z.string().trim().min(2).max(100).optional().default('Todos'),
  validityMonths: z.number().int().min(0).max(120).optional().default(12),
  mandatory: z.boolean().optional().default(true),
  description: z.string().trim().max(600).optional().default(''),
  active: z.boolean().optional().default(true),
});

export const updateComplianceRequirementSchema =
  createComplianceRequirementSchema
    .partial()
    .refine(
      (v) => Object.keys(v).length > 0,
      'Informe ao menos um campo para atualizar',
    );

export const upsertEmployeeCertificationSchema = z.object({
  employeeId: z.number().int().positive('Selecione um colaborador válido'),
  requirementId: z.number().int().positive('Selecione um requisito válido'),
  completedAt: isoDateSchema,
  expiresAt: isoDateSchema.nullable().optional().default(null),
  credentialCode: z.string().trim().max(120).optional().default(''),
  notes: z.string().trim().max(600).optional().default(''),
  recordedBy: z.string().trim().min(2).max(120),
});

export const importEmployeesCsvSchema = z.object({
  csvText: z
    .string()
    .trim()
    .min(10, 'Informe o conteúdo CSV com cabeçalho e ao menos uma linha')
    .max(200_000),
  actorName: z.string().trim().min(2).max(120),
  actorRole: personaRoleSchema,
});

export const bulkAssignTemplateSchema = z.object({
  cycleId: z.number().int().positive('Selecione um ciclo válido'),
  department: z.string().trim().max(100).optional(),
  positionId: z.number().int().positive().optional(),
  employeeIds: z.array(z.number().int().positive()).optional(),
  skipIfHasPdiInCycle: z.boolean().optional().default(true),
  startDate: isoDateSchema.optional(),
  actorName: z.string().trim().min(2).max(120),
  actorRole: personaRoleSchema,
});

export type CreateMentorshipRequestInput = z.infer<
  typeof createMentorshipRequestSchema
>;
export type DecideMentorshipRequestInput = z.infer<
  typeof decideMentorshipRequestSchema
>;
export type CreateMentorshipSessionInput = z.infer<
  typeof createMentorshipSessionSchema
>;
export type CreateComplianceRequirementInput = z.infer<
  typeof createComplianceRequirementSchema
>;
export type UpdateComplianceRequirementInput = z.infer<
  typeof updateComplianceRequirementSchema
>;
export type UpsertEmployeeCertificationInput = z.infer<
  typeof upsertEmployeeCertificationSchema
>;
export type ImportEmployeesCsvInput = z.infer<typeof importEmployeesCsvSchema>;
export type BulkAssignTemplateInput = z.infer<typeof bulkAssignTemplateSchema>;

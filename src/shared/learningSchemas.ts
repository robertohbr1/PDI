import { z } from 'zod';

export const trainingModalitySchema = z.enum(['online', 'in_person', 'hybrid']);
export const trainingOriginSchema = z.enum(['internal', 'external']);

export const createTrainingSchema = z.object({
  title: z.string().trim().min(2, 'Título do treinamento é obrigatório').max(180),
  provider: z.string().trim().min(2, 'Provedor é obrigatório').max(120),
  modality: trainingModalitySchema.default('online'),
  origin: trainingOriginSchema.default('internal'),
  workloadHours: z.number().int().min(0).max(2000).default(0),
  cost: z.number().min(0, 'Custo não pode ser negativo').default(0),
  url: z
    .string()
    .trim()
    .max(500)
    .refine(
      (value) => value === '' || /^https?:\/\/.+/i.test(value),
      'URL deve começar com http:// ou https://',
    )
    .default(''),
  competencyId: z.number().int().positive().nullable().optional().default(null),
  description: z.string().trim().max(800).default(''),
  active: z.boolean().default(true),
});

export const updateTrainingSchema = createTrainingSchema.partial().refine(
  (v) => Object.keys(v).length > 0,
  'Informe ao menos um campo para atualizar',
);

export const upsertDepartmentBudgetSchema = z.object({
  department: z.string().trim().min(2, 'Departamento é obrigatório').max(100),
  cycleId: z.number().int().positive('Selecione um ciclo válido'),
  amount: z.number().min(0, 'Orçamento não pode ser negativo'),
});

export const createLinkEvidenceSchema = z.object({
  title: z.string().trim().min(2, 'Título da evidência é obrigatório').max(160),
  url: z
    .string()
    .trim()
    .url('Informe uma URL válida iniciando com http:// ou https://')
    .max(500),
  uploadedBy: z.string().trim().min(2, 'Nome do responsável é obrigatório').max(120),
});

export const createFileEvidenceSchema = z.object({
  title: z.string().trim().min(2, 'Título da evidência é obrigatório').max(160),
  fileName: z.string().trim().min(1, 'Nome do arquivo é obrigatório').max(200),
  mimeType: z.string().trim().max(150).default('application/octet-stream'),
  contentBase64: z.string().min(1, 'Conteúdo do arquivo é obrigatório'),
  uploadedBy: z.string().trim().min(2, 'Nome do responsável é obrigatório').max(120),
});

export const updateEvidenceSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, 'Título da evidência é obrigatório')
      .max(160)
      .optional(),
    url: z
      .string()
      .trim()
      .url('Informe uma URL válida iniciando com http:// ou https://')
      .max(500)
      .optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Informe ao menos um campo para atualizar');

export type CreateTrainingInput = z.infer<typeof createTrainingSchema>;
export type UpdateTrainingInput = z.infer<typeof updateTrainingSchema>;
export type UpsertDepartmentBudgetInput = z.infer<typeof upsertDepartmentBudgetSchema>;
export type CreateLinkEvidenceInput = z.infer<typeof createLinkEvidenceSchema>;
export type CreateFileEvidenceInput = z.infer<typeof createFileEvidenceSchema>;
export type UpdateEvidenceInput = z.infer<typeof updateEvidenceSchema>;

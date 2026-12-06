import type { ZodType, ZodTypeDef } from 'zod';

export function parseBody<TOutput>(
  schema: ZodType<TOutput, ZodTypeDef, unknown>,
  payload: unknown,
): TOutput {
  return schema.parse(payload);
}

export function parseOptionalPositiveInt(value: unknown): number | undefined {
  if (typeof value !== 'string' || value.trim() === '') {
    return undefined;
  }
  const num = Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    return undefined;
  }
  return num;
}

export function parseOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

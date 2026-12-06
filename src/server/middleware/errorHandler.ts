import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: Array<{ path: string; message: string }>,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function parsePositiveIntParam(rawValue: string | undefined, label: string): number {
  if (!rawValue || !/^\d+$/.test(rawValue)) {
    throw new HttpError(400, 'INVALID_ID', `Parâmetro "${label}" deve ser um número inteiro positivo.`);
  }
  const parsed = Number(rawValue);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new HttpError(400, 'INVALID_ID', `Parâmetro "${label}" inválido.`);
  }
  return parsed;
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof HttpError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Dados inválidos na requisição. Verifique os campos informados.',
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (err instanceof Error) {
    if (err.message.includes('UNIQUE constraint failed: employees.email')) {
      res.status(409).json({
        error: {
          code: 'DUPLICATE_EMAIL',
          message: 'Já existe um colaborador cadastrado com este e-mail.',
        },
      });
      return;
    }

    if (err.message.includes('UNIQUE constraint failed')) {
      res.status(409).json({
        error: {
          code: 'DUPLICATE_RECORD',
          message: 'Já existe um registro com este identificador ou nome cadastrado.',
        },
      });
      return;
    }

    if (err.message.includes('FOREIGN KEY constraint failed')) {
      res.status(409).json({
        error: {
          code: 'REFERENTIAL_CONFLICT',
          message:
            'Operação bloqueada: existem registros vinculados (ou referência inválida) para este item.',
        },
      });
      return;
    }

    if (err.message === 'CYCLE_DATE_RANGE_INVALID') {
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Data de término deve ser igual ou posterior à data de início.',
        },
      });
      return;
    }
  }

  console.error(
    JSON.stringify({
      level: 'error',
      event: 'unhandled_api_error',
      method: req.method,
      path: req.path,
      message: err instanceof Error ? err.message : 'Unknown error',
    }),
  );

  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Ocorreu um erro interno ao processar a solicitação.',
    },
  });
}

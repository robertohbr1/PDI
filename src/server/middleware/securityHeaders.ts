import type { NextFunction, Request, Response } from 'express';

/**
 * Aplica cabeçalhos HTTP básicos de segurança defensiva sem alterar CORS ou cookies do protótipo.
 */
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
}

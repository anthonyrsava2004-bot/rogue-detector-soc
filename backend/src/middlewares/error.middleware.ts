import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export function notFoundMiddleware(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: `Ruta no encontrada: ${req.method} ${req.originalUrl}`,
  });
}

export function errorMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: 'Error de validación en los datos recibidos',
      details: err.errors.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  console.error('[API-Error]', err);

  const message = err instanceof Error ? err.message : 'Error interno del servidor';
  res.status(500).json({
    success: false,
    error: message,
  });
}

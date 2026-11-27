import { Request, Response, NextFunction } from 'express';

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  console.error('[Error]', err);

  const isDev = process.env.NODE_ENV !== 'production';

  res.status(500).json({
    success: false,
    error: 'Error interno del servidor',
    message: isDev ? err.message : undefined,
    stack: isDev ? err.stack : undefined
  });
}

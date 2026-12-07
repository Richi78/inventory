export class AppError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
  }
}

/**
 * Detecta errores internos de Prisma / PostgreSQL para evitar exponer
 * nombres de tablas, columnas o restricciones SQL al cliente.
 */
export function isInternalDatabaseError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { name?: unknown; code?: unknown; clientVersion?: unknown };
  if (typeof err.clientVersion === 'string') return true;
  if (typeof err.name === 'string' && err.name.startsWith('Prisma')) return true;
  if (typeof err.code === 'string' && /^P\d{4}$/.test(err.code)) return true;
  return false;
}

/**
 * Devuelve un mensaje seguro para respuestas 4xx de negocio, o delega a `next(error)`
 * si se trata de un error interno de base de datos o sistema.
 */
export function handleControllerError(
  error: unknown,
  res: { status: (code: number) => { json: (body: unknown) => void } },
  next: (err?: unknown) => void,
  fallbackMessage: string,
  defaultStatus = 400
): void {
  if (isInternalDatabaseError(error)) {
    next(error);
    return;
  }

  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      success: false,
      error: error.message
    });
    return;
  }

  if (error instanceof Error) {
    res.status(defaultStatus).json({
      success: false,
      error: error.message || fallbackMessage
    });
    return;
  }

  next(error);
}

import { Request, Response, NextFunction } from 'express';
import { z, ZodSchema, ZodError } from 'zod';

export const uuidV7ParamSchema = z.object({
  id: z.uuidv7('El ID debe ser un UUID v7 válido')
});

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      const issues = (result.error as ZodError).issues.map(i => ({
        field: i.path.join('.'),
        message: i.message
      }));

      res.status(400).json({
        success: false,
        error: 'Error de validación de datos',
        details: issues
      });
      return;
    }

    req.body = result.data;
    next();
  };
}

export function validateParams<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);

    if (!result.success) {
      const issues = (result.error as ZodError).issues.map(i => ({
        field: i.path.join('.'),
        message: i.message
      }));

      res.status(400).json({
        success: false,
        error: 'Parámetro de ruta inválido',
        details: issues
      });
      return;
    }

    req.params = result.data as Record<string, string>;
    next();
  };
}

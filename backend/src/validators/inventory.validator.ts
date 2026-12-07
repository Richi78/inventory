import { z } from 'zod';

export const categoryEnum = z.enum(['Ingrediente', 'Material', 'Limpieza', 'Otros'], {
  message: 'Categoría inválida. Debe ser: Ingrediente, Material, Limpieza u Otros'
});

export const createItemSchema = z.object({
  name: z.string().trim().min(1, 'El nombre del insumo es obligatorio'),
  category: categoryEnum,
  quantity: z.number().min(0, 'La cantidad no puede ser negativa').default(0),
  unit: z.string().trim().min(1, 'La unidad de medida es requerida (ej. g, mL, u., m)'),
  minThreshold: z.number().min(0, 'El umbral mínimo no puede ser negativo').default(0),
  maxThreshold: z.number().min(0, 'El umbral máximo no puede ser negativo').default(0)
});

export const updateItemSchema = z.object({
  name: z.string().trim().min(1, 'El nombre no puede estar vacío').optional(),
  category: categoryEnum.optional(),
  quantity: z.number().min(0, 'La cantidad no puede ser negativa').optional(),
  unit: z.string().trim().min(1, 'La unidad no puede estar vacía').optional(),
  minThreshold: z.number().min(0, 'El umbral mínimo no puede ser negativo').optional(),
  maxThreshold: z.number().min(0, 'El umbral máximo no puede ser negativo').optional()
});

export const stockAdjustmentSchema = z
  .object({
    type: z.enum(['in', 'out', 'set'], {
      message: 'El tipo debe ser "in" (compra/ingreso), "out" (retiro/uso) o "set" (ajuste fijo)'
    }),
    amount: z.number().min(0, 'La cantidad del movimiento no puede ser negativa'),
    reason: z.string().trim().optional()
  })
  .refine(d => d.type === 'set' || d.amount > 0, {
    message: 'La cantidad del movimiento debe ser mayor a 0',
    path: ['amount']
  });

export type CreateItemInput = z.infer<typeof createItemSchema>;
export type UpdateItemInput = z.infer<typeof updateItemSchema>;
export type StockAdjustmentInput = z.infer<typeof stockAdjustmentSchema>;

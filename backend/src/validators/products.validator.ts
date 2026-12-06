import { z } from 'zod';

export const productTypeEnum = z.enum(['base', 'dispatch'], {
  message: 'Tipo de receta inválido. Debe ser "base" o "dispatch"'
});

export const productIngredientSchema = z
  .object({
    itemId: z.uuidv7('El ID del insumo debe ser un UUID v7 válido').optional(),
    storedStockId: z.uuidv7('El ID del producto almacenado debe ser un UUID v7 válido').optional(),
    quantity: z.number().positive('La cantidad del ingrediente debe ser mayor a 0')
  })
  .refine(d => Boolean(d.itemId) !== Boolean(d.storedStockId), {
    message: 'Cada ingrediente debe referenciar un insumo o un producto almacenado'
  });

export const storedStockAdjustmentSchema = z
  .object({
    type: z.enum(['in', 'out', 'set'], {
      message: 'El tipo debe ser "in", "out" o "set"'
    }),
    amount: z.number().min(0, 'La cantidad del movimiento no puede ser negativa'),
    reason: z.string().trim().optional()
  })
  .refine(d => d.type === 'set' || d.amount > 0, {
    message: 'La cantidad del movimiento debe ser mayor a 0',
    path: ['amount']
  });

export const createProductSchema = z.object({
  name: z.string().trim().min(2, 'El nombre del producto debe tener al menos 2 caracteres'),
  type: productTypeEnum.optional().default('base'),
  sellableDirectly: z.boolean().optional().default(true),
  yieldQuantity: z.number().positive('El rendimiento por receta debe ser mayor a 0'),
  yieldUnit: z.string().trim().min(1, 'La unidad de rendimiento es obligatoria (ej. bandejas, unidades)'),
  ingredients: z.array(productIngredientSchema).min(1, 'El producto debe incluir al menos un ingrediente o material')
});

export const updateProductSchema = z.object({
  name: z.string().trim().min(2, 'El nombre del producto debe tener al menos 2 caracteres').optional(),
  type: productTypeEnum.optional(),
  sellableDirectly: z.boolean().optional(),
  yieldQuantity: z.number().positive('El rendimiento por receta debe ser mayor a 0').optional(),
  yieldUnit: z.string().trim().min(1, 'La unidad de rendimiento no puede estar vacía').optional(),
  ingredients: z.array(productIngredientSchema).min(1, 'Debe incluir al menos un ingrediente').optional()
});

export const orderItemLineSchema = z.object({
  productId: z.uuidv7('El ID del producto debe ser un UUID v7 válido'),
  recipesCount: z.number().positive('La cantidad de recetas debe ser mayor a 0'),
  usableYield: z.number().min(0, 'La cantidad aprovechable no puede ser negativa').optional(),
  dispatchNowQuantity: z.number().min(0, 'La cantidad a despachar no puede ser negativa').optional()
});

export const calculateOrderSchema = z.object({
  items: z.array(orderItemLineSchema).min(1, 'Debe incluir al menos un producto a producir')
});

export const createProductionOrderSchema = z.object({
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener formato YYYY-MM-DD'),
  notes: z.string().trim().optional(),
  outcome: z.string().trim().min(1, 'Debe indicar el resultado del horneado').optional().default('Horneado correcto'),
  tags: z.array(z.string().trim().min(1)).optional().default([]),
  force: z.boolean().optional().default(false),
  items: z.array(orderItemLineSchema).min(1, 'Debe incluir al menos un producto en la orden')
});

export const dispatchItemLineSchema = z.object({
  productId: z.uuidv7('El ID del producto debe ser un UUID v7 válido'),
  quantity: z.number().positive('La cantidad a despachar debe ser mayor a 0')
});

export const calculateDispatchSchema = z.object({
  items: z.array(dispatchItemLineSchema).min(1, 'Debe incluir al menos un producto a despachar')
});

export const createDispatchOrderSchema = z.object({
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener formato YYYY-MM-DD'),
  reference: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  force: z.boolean().optional().default(false),
  items: z.array(dispatchItemLineSchema).min(1, 'Debe incluir al menos un producto a despachar')
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type CalculateOrderInput = z.infer<typeof calculateOrderSchema>;
export type CreateProductionOrderInput = z.infer<typeof createProductionOrderSchema>;
export type CalculateDispatchInput = z.infer<typeof calculateDispatchSchema>;
export type CreateDispatchOrderInput = z.infer<typeof createDispatchOrderSchema>;
export type StoredStockAdjustmentInput = z.infer<typeof storedStockAdjustmentSchema>;

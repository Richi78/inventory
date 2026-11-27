import { z } from 'zod';

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'El correo electrónico es obligatorio')
    .email('Formato de correo no válido'),
  password: z
    .string()
    .min(6, 'La contraseña debe tener al menos 6 caracteres')
});

export const itemFormSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'El nombre debe tener al menos 2 caracteres'),
  category: z.enum(['Ingrediente', 'Material', 'Limpieza', 'Otros'], {
    message: 'Selecciona una categoría válida'
  }),
  quantity: z
    .number({ message: 'Ingresa un número válido' })
    .min(0, 'La cantidad no puede ser menor a 0'),
  unit: z
    .string()
    .trim()
    .min(1, 'La unidad de medida es obligatoria (ej: g, mL, u., m)'),
  minThreshold: z
    .number({ message: 'Ingresa un número válido' })
    .min(0, 'El umbral mínimo debe ser mayor o igual a 0'),
  maxThreshold: z
    .number({ message: 'Ingresa un número válido' })
    .min(0, 'El umbral máximo debe ser mayor o igual a 0')
}).refine(data => data.maxThreshold >= data.minThreshold, {
  message: 'El umbral abastecido (alto) debe ser mayor o igual al umbral urgente (bajo)',
  path: ['maxThreshold']
});

export const stockAdjustmentFormSchema = z.object({
  amount: z
    .number({ message: 'Ingresa una cantidad válida' })
    .positive('La cantidad debe ser mayor a 0'),
  reason: z
    .string()
    .trim()
    .optional()
});

export const productIngredientSchema = z.object({
  itemId: z.string().trim().min(1, 'Selecciona un insumo'),
  quantity: z.number({ message: 'Ingresa una cantidad válida' }).positive('La cantidad debe ser mayor a 0')
});

export const productFormSchema = z.object({
  name: z.string().trim().min(2, 'El nombre del producto debe tener al menos 2 caracteres'),
  yieldQuantity: z.number({ message: 'Ingresa un número válido' }).positive('El rendimiento debe ser mayor a 0'),
  yieldUnit: z.string().trim().min(1, 'La unidad de rendimiento es obligatoria (ej. bandejas de 4 unidades)'),
  ingredients: z.array(productIngredientSchema).min(1, 'Debes agregar al menos un insumo en la receta')
});

export const orderItemLineSchema = z.object({
  productId: z.string().trim().min(1, 'Selecciona un producto'),
  recipesCount: z.number({ message: 'Ingresa un número válido' }).positive('Las recetas deben ser mayor a 0')
});

export const productionOrderFormSchema = z.object({
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)'),
  notes: z.string().trim().optional(),
  force: z.boolean().default(false),
  items: z.array(orderItemLineSchema).min(1, 'Debes agregar al menos un producto a la orden')
});

export const createRoleSchema = z.object({
  name: z.string().trim().min(2, 'El nombre del rol debe tener al menos 2 caracteres'),
  description: z.string().trim().optional(),
  permissions: z.array(z.string()).min(1, 'Debes seleccionar al menos un permiso para el rol')
});

export const updateRoleSchema = z.object({
  name: z.string().trim().min(2, 'El nombre del rol debe tener al menos 2 caracteres').optional(),
  description: z.string().trim().optional(),
  permissions: z.array(z.string()).min(1, 'Debes seleccionar al menos un permiso para el rol').optional()
});

export const createUserSchema = z.object({
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres'),
  email: z.string().trim().email('El correo electrónico no tiene un formato válido'),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
  role: z.enum(['admin', 'user'], { message: 'El rol debe ser Administrador u Operador' }).optional(),
  roleId: z.string().min(1, 'Debes seleccionar un rol para el usuario'),
  permissions: z.array(z.string()).default([])
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres'),
  email: z.string().trim().email('El correo electrónico no tiene un formato válido'),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres').optional().or(z.literal('')),
  role: z.enum(['admin', 'user'], { message: 'El rol debe ser Administrador u Operador' }).optional(),
  roleId: z.string().min(1, 'Debes seleccionar un rol para el usuario').optional(),
  permissions: z.array(z.string()).default([])
});

export type LoginFormData = z.infer<typeof loginSchema>;
export type ItemFormData = z.infer<typeof itemFormSchema>;
export type StockAdjustmentFormData = z.infer<typeof stockAdjustmentFormSchema>;
export type ProductFormValues = z.infer<typeof productFormSchema>;
export type ProductionOrderFormValues = z.infer<typeof productionOrderFormSchema>;
export type CreateUserFormValues = z.infer<typeof createUserSchema>;
export type UpdateUserFormValues = z.infer<typeof updateUserSchema>;
export type CreateRoleFormValues = z.infer<typeof createRoleSchema>;
export type UpdateRoleFormValues = z.infer<typeof updateRoleSchema>;

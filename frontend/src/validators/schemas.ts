import { z } from 'zod';

export const strongPasswordSchema = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .regex(/[A-Z]/, 'Debe contener al menos una letra mayúscula (A-Z)')
  .regex(/\d/, 'Debe contener al menos un número (0-9)')
  .regex(/[^a-zA-Z0-9]/, 'Debe contener al menos un carácter especial (@, $, !, %, *, ?, &, etc.)');

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Ingresa tu correo electrónico o nombre de usuario'),
  password: z
    .string()
    .min(1, 'Ingresa tu contraseña')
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

export const productIngredientSchema = z
  .object({
    itemId: z.uuidv7('Selecciona un insumo válido (UUID v7)').optional(),
    storedStockId: z.uuidv7('Selecciona un producto almacenado válido (UUID v7)').optional(),
    quantity: z.number({ message: 'Ingresa una cantidad válida' }).positive('La cantidad debe ser mayor a 0')
  })
  .refine((data) => Boolean(data.itemId) !== Boolean(data.storedStockId), {
    message: 'Cada ingrediente debe corresponder exactamente a un insumo o a un stock almacenado'
  });

export const productFormSchema = z.object({
  name: z.string().trim().min(2, 'El nombre del producto debe tener al menos 2 caracteres'),
  type: z.enum(['base', 'dispatch']).default('base'),
  sellableDirectly: z.boolean().default(true),
  yieldQuantity: z.number({ message: 'Ingresa un número válido' }).positive('El rendimiento debe ser mayor a 0'),
  yieldUnit: z.string().trim().min(1, 'La unidad de rendimiento es obligatoria (ej. bandejas de 4 unidades)'),
  ingredients: z.array(productIngredientSchema).min(1, 'Debes agregar al menos un insumo en la receta')
});

export const orderItemLineSchema = z.object({
  productId: z.uuidv7('Selecciona un producto válido (UUID v7)'),
  recipesCount: z.number({ message: 'Ingresa un número válido' }).positive('Las recetas deben ser mayor a 0'),
  usableYield: z.number({ message: 'Ingresa un número válido' }).min(0, 'No puede ser negativo').optional(),
  dispatchNowQuantity: z.number({ message: 'Ingresa un número válido' }).min(0, 'No puede ser negativo').optional()
});

export const dispatchItemLineSchema = z.object({
  productId: z.uuidv7('Selecciona un producto válido (UUID v7)'),
  quantity: z.number({ message: 'Ingresa una cantidad válida' }).positive('La cantidad debe ser mayor a 0')
});

export const dispatchOrderFormSchema = z.object({
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)'),
  reference: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  force: z.boolean().default(false),
  items: z.array(dispatchItemLineSchema).min(1, 'Debes agregar al menos un producto a despachar')
});

export const productionOrderFormSchema = z.object({
  date: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha inválida (YYYY-MM-DD)'),
  notes: z.string().trim().optional(),
  outcome: z.string().trim().min(1).default('Horneado correcto'),
  tags: z.array(z.string().trim().min(1)).default([]),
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
  username: z
    .string()
    .trim()
    .min(3, 'El nombre de usuario es obligatorio (mínimo 3 caracteres)')
    .max(30, 'El nombre de usuario no puede exceder 30 caracteres')
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Solo letras, números, puntos, guiones y guiones bajos'),
  password: z.string().optional().or(z.literal('')),
  role: z.enum(['admin', 'user'], { message: 'El rol debe ser Administrador u Operador' }).optional(),
  roleIds: z.array(z.uuidv7('Rol inválido (UUID v7)')).min(1, 'Debes seleccionar al menos un rol para el usuario'),
  permissions: z.array(z.string()).default([])
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres'),
  email: z.string().trim().email('El correo electrónico no tiene un formato válido'),
  username: z
    .string()
    .trim()
    .min(3, 'El nombre de usuario debe tener al menos 3 caracteres')
    .max(30, 'El nombre de usuario no puede exceder 30 caracteres')
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Solo letras, números, puntos, guiones y guiones bajos')
    .optional(),
  password: strongPasswordSchema.optional().or(z.literal('')),
  mustChangePassword: z.boolean().optional(),
  role: z.enum(['admin', 'user'], { message: 'El rol debe ser Administrador u Operador' }).optional(),
  roleIds: z.array(z.uuidv7('Rol inválido (UUID v7)')).min(1, 'Debes seleccionar al menos un rol para el usuario').optional(),
  permissions: z.array(z.string()).default([])
});

export const changePasswordSchema = z.object({
  newPassword: strongPasswordSchema,
  confirmPassword: z.string().min(1, 'Debes confirmar la nueva contraseña')
}).refine(data => data.newPassword === data.confirmPassword, {
  message: 'Las contraseñas no coinciden',
  path: ['confirmPassword']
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
export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

import { z } from 'zod';

export const strongPasswordSchema = z
  .string()
  .min(8, 'La contraseña debe tener al menos 8 caracteres')
  .regex(/[A-Z]/, 'La contraseña debe contener al menos una letra mayúscula')
  .regex(/\d/, 'La contraseña debe contener al menos un dígito o número')
  .regex(/[^a-zA-Z0-9]/, 'La contraseña debe contener al menos un carácter especial (@, $, !, %, *, ?, &, etc.)');

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Ingresa tu correo electrónico o nombre de usuario').optional(),
  email: z.string().trim().min(1, 'Ingresa tu correo electrónico o nombre de usuario').optional(),
  username: z.string().trim().min(1, 'Ingresa tu correo electrónico o nombre de usuario').optional(),
  password: z.string().min(1, 'Ingresa tu contraseña')
}).refine((data) => !!(data.identifier || data.email || data.username), {
  message: 'Ingresa tu correo electrónico o nombre de usuario',
  path: ['identifier']
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres'),
  email: z.string().trim().email('El correo electrónico no tiene un formato válido'),
  username: z
    .string()
    .trim()
    .min(3, 'El nombre de usuario debe tener al menos 3 caracteres')
    .max(30, 'El nombre de usuario no puede exceder 30 caracteres')
    .regex(/^[a-zA-Z0-9_.-]+$/, 'El nombre de usuario solo puede contener letras, números, puntos, guiones y guiones bajos'),
  password: z.string().min(3, 'La contraseña debe tener al menos 3 caracteres').optional().or(z.literal('')),
  role: z.enum(['admin', 'user'], {
    message: 'El tipo de rol debe ser "admin" o "user"'
  }).optional().default('user'),
  roleIds: z.array(z.uuidv7('Cada rol debe ser un UUID v7 válido')).optional(),
  roleId: z.uuidv7('El ID de rol debe ser un UUID v7 válido').optional(),
  permissions: z.array(z.string()).optional()
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').optional(),
  email: z.string().trim().email('El correo electrónico no tiene un formato válido').optional(),
  username: z
    .string()
    .trim()
    .min(3, 'El nombre de usuario debe tener al menos 3 caracteres')
    .max(30, 'El nombre de usuario no puede exceder 30 caracteres')
    .regex(/^[a-zA-Z0-9_.-]+$/, 'El nombre de usuario solo puede contener letras, números, puntos, guiones y guiones bajos')
    .optional(),
  password: strongPasswordSchema.optional().or(z.literal('')),
  mustChangePassword: z.boolean().optional(),
  role: z.enum(['admin', 'user']).optional(),
  roleIds: z.array(z.uuidv7('Cada rol debe ser un UUID v7 válido')).optional(),
  roleId: z.uuidv7('El ID de rol debe ser un UUID v7 válido').optional(),
  permissions: z.array(z.string()).optional()
});

export const changePasswordSchema = z.object({
  newPassword: strongPasswordSchema,
  confirmPassword: z.string().min(1, 'Debes confirmar la nueva contraseña')
}).refine(data => data.newPassword === data.confirmPassword, {
  message: 'Las contraseñas no coinciden',
  path: ['confirmPassword']
});

export const createRoleSchema = z.object({
  name: z.string().trim().min(2, 'El nombre del rol debe tener al menos 2 caracteres'),
  description: z.string().trim().optional(),
  permissions: z.array(z.string()).min(1, 'Debes asignar al menos un permiso al rol')
});

export const updateRoleSchema = z.object({
  name: z.string().trim().min(2, 'El nombre del rol debe tener al menos 2 caracteres').optional(),
  description: z.string().trim().optional(),
  permissions: z.array(z.string()).min(1, 'Debes asignar al menos un permiso al rol').optional()
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRoleInput = z.infer<typeof updateRoleSchema>;

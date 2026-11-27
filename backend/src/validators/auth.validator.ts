import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('El correo electrónico no tiene un formato válido'),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres')
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres'),
  email: z.string().trim().email('El correo electrónico no tiene un formato válido'),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
  role: z.enum(['admin', 'user'], {
    message: 'El tipo de rol debe ser "admin" o "user"'
  }).optional().default('user'),
  roleId: z.string().optional(),
  permissions: z.array(z.string()).optional()
});

export const updateUserSchema = z.object({
  name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').optional(),
  email: z.string().trim().email('El correo electrónico no tiene un formato válido').optional(),
  password: z
    .string()
    .min(6, 'La contraseña debe tener al menos 6 caracteres')
    .optional()
    .or(z.literal('')),
  role: z.enum(['admin', 'user']).optional(),
  roleId: z.string().optional(),
  permissions: z.array(z.string()).optional()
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

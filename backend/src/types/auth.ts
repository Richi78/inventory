export type UserRole = 'admin' | 'user';

export const APP_PERMISSIONS = [
  { id: 'inventory:view', label: 'Ver inventario actual', module: 'Inventario' },
  { id: 'inventory:adjust', label: 'Registrar compras y retiros de stock', module: 'Inventario' },
  { id: 'inventory:manage', label: 'Crear, editar y eliminar insumos', module: 'Inventario' },
  { id: 'products:view', label: 'Ver productos y recetas', module: 'Productos' },
  { id: 'products:manage', label: 'Crear, editar y eliminar recetas', module: 'Productos' },
  { id: 'orders:view', label: 'Ver orden del día y cálculo de necesidades', module: 'Orden del día' },
  { id: 'orders:create', label: 'Registrar producción y descontar stock', module: 'Orden del día' },
  { id: 'orders:undo', label: 'Anular órdenes y devolver insumos al stock', module: 'Orden del día' },
  { id: 'dispatch:view', label: 'Ver historial de despachos y cálculo de stock almacenado', module: 'Despachos' },
  { id: 'dispatch:create', label: 'Registrar despachos y descontar stock almacenado e insumos', module: 'Despachos' },
  { id: 'dispatch:undo', label: 'Anular despachos y devolver stock almacenado e insumos', module: 'Despachos' },
  { id: 'production:view', label: 'Ver resumen de producción y merma entre fechas', module: 'Producción' },
  { id: 'admin:access', label: 'Acceso al panel de administración de usuarios y roles', module: 'Administración' }
] as const;

export type PermissionId = typeof APP_PERMISSIONS[number]['id'];

export const DEFAULT_USER_PERMISSIONS: PermissionId[] = [
  'inventory:view',
  'inventory:adjust',
  'products:view',
  'orders:view',
  'orders:create'
];

export const ALL_ADMIN_PERMISSIONS: PermissionId[] = APP_PERMISSIONS.map(p => p.id);

export interface RoleDTO {
  id: string;
  name: string;
  description?: string | null;
  permissions: string[];
  isSystem: boolean;
  userCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRoleDTO {
  name: string;
  description?: string;
  permissions: string[];
}

export interface UpdateRoleDTO {
  name?: string;
  description?: string;
  permissions?: string[];
}

export interface User {
  id: string;
  name: string;
  email: string;
  username: string;
  passwordHash: string;
  mustChangePassword: boolean;
  tokenVersion?: number;
  role: UserRole;
  roleIds: string[];
  roleNames: string[];
  permissions: string[];
  createdAt: string;
  updatedAt: string;
}

export interface UserPayload {
  id: string;
  email: string;
  username: string;
  name: string;
  mustChangePassword: boolean;
  role: UserRole;
  roleIds: string[];
  roleNames: string[];
  permissions: string[];
}

export interface LoginDTO {
  email?: string;
  username?: string;
  identifier?: string;
  password: string;
}

export interface RegisterDTO {
  name: string;
  email: string;
  username: string;
  password?: string;
  mustChangePassword?: boolean;
  role?: UserRole;
  roleIds?: string[];
  roleId?: string; // Compatibilidad hacia atrás
  permissions?: string[];
}

export interface UpdateUserDTO {
  name?: string;
  email?: string;
  username?: string;
  password?: string;
  mustChangePassword?: boolean;
  role?: UserRole;
  roleIds?: string[];
  roleId?: string;
  permissions?: string[];
}

export interface ChangePasswordDTO {
  newPassword: string;
  confirmPassword: string;
}

// Extender el Request de Express para incluir el usuario autenticado
declare global {
  namespace Express {
    interface Request {
      user?: UserPayload;
    }
  }
}

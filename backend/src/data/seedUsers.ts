import bcrypt from 'bcryptjs';
import { User, RoleDTO, ALL_ADMIN_PERMISSIONS, DEFAULT_USER_PERMISSIONS } from '../types/auth.js';

const now = new Date().toISOString();

export const seedRoles: RoleDTO[] = [
  {
    id: 'role-admin',
    name: 'Administrador',
    description: 'Acceso total y sin restricciones a todos los módulos, recetas y administración de roles y usuarios',
    permissions: [...ALL_ADMIN_PERMISSIONS],
    isSystem: true,
    createdAt: now,
    updatedAt: now
  },
  {
    id: 'role-operator',
    name: 'Operador de Taller',
    description: 'Operación diaria: visualización de insumos, registro de compras y consumos, y órdenes de producción',
    permissions: [...DEFAULT_USER_PERMISSIONS],
    isSystem: true,
    createdAt: now,
    updatedAt: now
  },
  {
    id: 'role-baker',
    name: 'Pastelero / Chef',
    description: 'Creación y gestión de recetas y productos, y registro de órdenes de producción',
    permissions: ['products:view', 'products:manage', 'orders:view', 'orders:create'],
    isSystem: false,
    createdAt: now,
    updatedAt: now
  },
  {
    id: 'role-purchaser',
    name: 'Encargado de Compras',
    description: 'Control de abastecimiento: consulta de stock, registro de compras y gestión de nuevos insumos',
    permissions: ['inventory:view', 'inventory:adjust', 'inventory:manage'],
    isSystem: false,
    createdAt: now,
    updatedAt: now
  }
];

// Usuarios por defecto para pruebas:
// Admin: 'admin@celiciosa.com'  / Contraseña: 'Password123!'
// User:  'usuario@celiciosa.com' / Contraseña: 'User123!'
export const seedUsers: User[] = [
  {
    id: 'user-admin-1',
    name: 'Administrador del Taller',
    email: 'admin@celiciosa.com',
    username: 'admin',
    passwordHash: bcrypt.hashSync('Password123!', 10),
    mustChangePassword: false,
    role: 'admin',
    roleIds: ['role-admin'],
    roleNames: ['Administrador'],
    permissions: [...ALL_ADMIN_PERMISSIONS],
    createdAt: now,
    updatedAt: now
  },
  // {
  //   id: 'user-staff-1',
  //   name: '',
  //   email: 'usuario@celiciosa.com',
  //   username: 'operador',
  //   passwordHash: bcrypt.hashSync('User123!', 10),
  //   mustChangePassword: false,
  //   role: 'user',
  //   roleIds: ['role-operator'],
  //   roleNames: ['Operador de Taller'],
  //   permissions: [...DEFAULT_USER_PERMISSIONS],
  //   createdAt: now,
  //   updatedAt: now
  // }
];

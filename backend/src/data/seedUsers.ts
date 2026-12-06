import bcrypt from 'bcryptjs';
import { User, RoleDTO, ALL_ADMIN_PERMISSIONS, DEFAULT_USER_PERMISSIONS } from '../types/auth.js';

const now = new Date().toISOString();

export const SEED_ROLE_IDS = {
  admin: '01950000-0000-7000-8000-000000000101',
  operator: '01950000-0000-7000-8000-000000000102',
  baker: '01950000-0000-7000-8000-000000000103',
  purchaser: '01950000-0000-7000-8000-000000000104',
  dispatcher: '01950000-0000-7000-8000-000000000105'
} as const;

export const seedRoles: RoleDTO[] = [
  {
    id: SEED_ROLE_IDS.admin,
    name: 'Administrador',
    description: 'Acceso total y sin restricciones a todos los módulos, recetas y administración de roles y usuarios',
    permissions: [...ALL_ADMIN_PERMISSIONS],
    isSystem: true,
    createdAt: now,
    updatedAt: now
  },
  {
    id: SEED_ROLE_IDS.operator,
    name: 'Operador de Taller',
    description: 'Operación diaria: visualización de insumos, registro de compras y consumos, y órdenes de producción',
    permissions: [...DEFAULT_USER_PERMISSIONS],
    isSystem: true,
    createdAt: now,
    updatedAt: now
  },
  {
    id: SEED_ROLE_IDS.baker,
    name: 'Pastelero / Chef',
    description: 'Creación y gestión de recetas y productos, y registro de órdenes de producción',
    permissions: ['products:view', 'products:manage', 'orders:view', 'orders:create'],
    isSystem: false,
    createdAt: now,
    updatedAt: now
  },
  {
    id: SEED_ROLE_IDS.purchaser,
    name: 'Encargado de Compras',
    description: 'Control de abastecimiento: consulta de stock, registro de compras y gestión de nuevos insumos',
    permissions: ['inventory:view', 'inventory:adjust', 'inventory:manage'],
    isSystem: false,
    createdAt: now,
    updatedAt: now
  },
  {
    id: SEED_ROLE_IDS.dispatcher,
    name: 'Encargado de Despachos',
    description: 'Registro y control de salidas y pedidos desde Stock Almacenado e insumos de armado',
    permissions: ['inventory:view', 'products:view', 'dispatch:view', 'dispatch:create'],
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
    id: '01950000-0000-7000-8000-000000000201',
    name: 'Administrador del Taller',
    email: 'admin@celiciosa.com',
    username: 'admin',
    passwordHash: bcrypt.hashSync('Password123!', 10),
    mustChangePassword: false,
    role: 'admin',
    roleIds: [SEED_ROLE_IDS.admin],
    roleNames: ['Administrador'],
    permissions: [...ALL_ADMIN_PERMISSIONS],
    createdAt: now,
    updatedAt: now
  },
  // {
  //   id: '01950000-0000-7000-8000-000000000202',
  //   name: '',
  //   email: 'usuario@celiciosa.com',
  //   username: 'operador',
  //   passwordHash: bcrypt.hashSync('User123!', 10),
  //   mustChangePassword: false,
  //   role: 'user',
  //   roleIds: [SEED_ROLE_IDS.operator],
  //   roleNames: ['Operador de Taller'],
  //   permissions: [...DEFAULT_USER_PERMISSIONS],
  //   createdAt: now,
  //   updatedAt: now
  // }
];

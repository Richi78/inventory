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

// Usuarios iniciales del taller (con hashes exportados de Supabase)
export const seedUsers: User[] = [
  {
    id: '01950000-0000-7000-8000-000000000201',
    name: 'Administrador del Taller',
    email: 'admin@celiciosa.com',
    username: 'alexriv',
    passwordHash: '$2b$10$n3yekSiIazripsn.RtdgkeVz.cyoD/GhP3phHZyykrOMqS9urdbY.',
    mustChangePassword: false,
    role: 'admin',
    roleIds: [SEED_ROLE_IDS.admin],
    roleNames: ['Administrador'],
    permissions: [...ALL_ADMIN_PERMISSIONS],
    createdAt: now,
    updatedAt: now
  },
  {
    id: '01950000-0000-7000-8000-000000000202',
    name: 'Evelyn Rivera',
    email: 'celiciosaglutenfree@gmail.com',
    username: 'eve',
    passwordHash: '$2b$10$OSXf/wxCxOBG3sVAb8XPHeJO/5ln/EuyLU6oHwxIVgBWX/I9UjrWa',
    mustChangePassword: true,
    role: 'user',
    roleIds: [SEED_ROLE_IDS.operator],
    roleNames: ['Operador de Taller'],
    permissions: [...DEFAULT_USER_PERMISSIONS],
    createdAt: now,
    updatedAt: now
  },
  {
    id: '01950000-0000-7000-8000-000000000203',
    name: 'Noelia Delgado',
    email: 'celiciosaglutenfreenoe@gmail.com',
    username: 'noe',
    passwordHash: '$2b$10$ubvlLmfBw/MYftvujaP2W.nYIiv9JukEyKQu9CRWLqtSmu6ZKKvPS',
    mustChangePassword: false,
    role: 'user',
    roleIds: [SEED_ROLE_IDS.operator],
    roleNames: ['Operador de Taller'],
    permissions: [...DEFAULT_USER_PERMISSIONS],
    createdAt: now,
    updatedAt: now
  },
  {
    id: '01950000-0000-7000-8000-000000000204',
    name: 'Monica Olmos',
    email: 'celiciosaglutenfreemoni@gmail.com',
    username: 'moni',
    passwordHash: '$2b$10$tc/MvNEJIyj4rMSkFH.PwOboudmB7TwIVGRT6zATPhZpnSHYXsi4.',
    mustChangePassword: false,
    role: 'user',
    roleIds: [SEED_ROLE_IDS.operator],
    roleNames: ['Operador de Taller'],
    permissions: [...DEFAULT_USER_PERMISSIONS],
    createdAt: now,
    updatedAt: now
  },
  {
    id: '01950000-0000-7000-8000-000000000205',
    name: 'Antonio Rivera',
    email: 'celiciosaglutenfreepavel@gmail.com',
    username: 'pavel',
    passwordHash: '$2b$10$/oXitJhvRiGtEaWYvMrd9OTDxw.Ff0A7pXe5K9ZRzEH2XXjUcgCWm',
    mustChangePassword: false,
    role: 'user',
    roleIds: [SEED_ROLE_IDS.operator],
    roleNames: ['Operador de Taller'],
    permissions: [...DEFAULT_USER_PERMISSIONS],
    createdAt: now,
    updatedAt: now
  },
  // Usuario admin de pruebas (contraseña: Password123!)
  {
    id: '01950000-0000-7000-8000-000000000206',
    name: 'Admin Pruebas',
    email: 'admin.test@celiciosa.com',
    username: 'admin',
    passwordHash: '$2b$10$.k6Oq4r0Cw62rfApZcGQPuZyoRO5/I1lnAqtjgzq1ieApbX3xZnna',
    mustChangePassword: false,
    role: 'admin',
    roleIds: [SEED_ROLE_IDS.admin],
    roleNames: ['Administrador'],
    permissions: [...ALL_ADMIN_PERMISSIONS],
    createdAt: now,
    updatedAt: now
  }
];

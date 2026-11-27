import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {
  User,
  UserRole,
  UserPayload,
  RoleDTO,
  CreateRoleDTO,
  UpdateRoleDTO,
  LoginDTO,
  RegisterDTO,
  UpdateUserDTO,
  ALL_ADMIN_PERMISSIONS,
  DEFAULT_USER_PERMISSIONS
} from '../types/auth.js';
import { seedRoles, seedUsers } from '../data/seedUsers.js';
import { getPrisma } from '../db/index.js';

const JWT_SECRET = process.env.JWT_SECRET || 'super-secreto-celiciosa-jwt-key-2026';
const JWT_EXPIRES_IN = '8h';

class AuthService {
  private memoryUsers: Map<string, User> = new Map();
  private memoryRoles: Map<string, RoleDTO> = new Map();

  constructor() {
    for (const r of seedRoles) {
      this.memoryRoles.set(r.id, { ...r });
    }
    for (const u of seedUsers) {
      this.memoryUsers.set(u.id, { ...u });
    }
  }

  public generateToken(user: UserPayload): string {
    return jwt.sign(
      {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        roleId: user.roleId,
        roleName: user.roleName,
        permissions: user.permissions
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );
  }

  public verifyToken(token: string): UserPayload {
    return jwt.verify(token, JWT_SECRET) as UserPayload;
  }

  // ==========================================
  // GESTIÓN DE ROLES (RBAC)
  // ==========================================
  public async getAllRoles(): Promise<RoleDTO[]> {
    const prisma = getPrisma();

    if (prisma) {
      const roles = await prisma.role.findMany({
        orderBy: { createdAt: 'asc' },
        include: {
          _count: {
            select: { users: true }
          }
        }
      });

      return roles.map(r => ({
        id: r.id,
        name: r.name,
        description: r.description,
        permissions: r.permissions,
        isSystem: r.isSystem,
        userCount: r._count.users,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString()
      }));
    }

    // Fallback en memoria
    return Array.from(this.memoryRoles.values()).map(r => {
      const userCount = Array.from(this.memoryUsers.values()).filter(u => u.roleId === r.id).length;
      return {
        ...r,
        userCount
      };
    });
  }

  public async getRoleById(id: string): Promise<RoleDTO | undefined> {
    const prisma = getPrisma();

    if (prisma) {
      const r = await prisma.role.findUnique({
        where: { id },
        include: { _count: { select: { users: true } } }
      });
      if (!r) return undefined;
      return {
        id: r.id,
        name: r.name,
        description: r.description,
        permissions: r.permissions,
        isSystem: r.isSystem,
        userCount: r._count.users,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString()
      };
    }

    const r = this.memoryRoles.get(id);
    if (!r) return undefined;
    const userCount = Array.from(this.memoryUsers.values()).filter(u => u.roleId === r.id).length;
    return { ...r, userCount };
  }

  public async createRole(dto: CreateRoleDTO): Promise<RoleDTO> {
    const name = dto.name.trim();
    const permissions = dto.permissions && dto.permissions.length > 0 ? dto.permissions : [...DEFAULT_USER_PERMISSIONS];
    const prisma = getPrisma();

    if (prisma) {
      const existing = await prisma.role.findUnique({ where: { name } });
      if (existing) {
        throw new Error(`Ya existe un rol con el nombre '${name}'`);
      }

      const created = await prisma.role.create({
        data: {
          name,
          description: dto.description?.trim() || null,
          permissions,
          isSystem: false
        }
      });

      return {
        id: created.id,
        name: created.name,
        description: created.description,
        permissions: created.permissions,
        isSystem: created.isSystem,
        userCount: 0,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString()
      };
    }

    // Fallback memoria
    for (const r of this.memoryRoles.values()) {
      if (r.name.toLowerCase() === name.toLowerCase()) {
        throw new Error(`Ya existe un rol con el nombre '${name}'`);
      }
    }

    const id = `role-${Date.now()}`;
    const now = new Date().toISOString();
    const newRole: RoleDTO = {
      id,
      name,
      description: dto.description?.trim() || null,
      permissions,
      isSystem: false,
      userCount: 0,
      createdAt: now,
      updatedAt: now
    };

    this.memoryRoles.set(id, newRole);
    return newRole;
  }

  public async updateRole(id: string, dto: UpdateRoleDTO): Promise<RoleDTO> {
    const prisma = getPrisma();

    if (prisma) {
      const existing = await prisma.role.findUnique({ where: { id } });
      if (!existing) {
        throw new Error('Rol no encontrado');
      }

      // Si es rol de sistema (ej. Administrador), no se le permite cambiar el nombre crítico
      if (existing.isSystem && existing.name === 'Administrador' && dto.name && dto.name !== 'Administrador') {
        throw new Error("No se puede cambiar el nombre del rol de sistema 'Administrador'");
      }

      if (dto.name && dto.name !== existing.name) {
        const nameConflict = await prisma.role.findUnique({ where: { name: dto.name.trim() } });
        if (nameConflict && nameConflict.id !== id) {
          throw new Error(`Ya existe otro rol con el nombre '${dto.name}'`);
        }
      }

      const updated = await prisma.role.update({
        where: { id },
        data: {
          name: dto.name ? dto.name.trim() : undefined,
          description: dto.description !== undefined ? dto.description.trim() : undefined,
          permissions: dto.permissions !== undefined ? dto.permissions : undefined
        },
        include: { _count: { select: { users: true } } }
      });

      return {
        id: updated.id,
        name: updated.name,
        description: updated.description,
        permissions: updated.permissions,
        isSystem: updated.isSystem,
        userCount: updated._count.users,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString()
      };
    }

    // Fallback memoria
    const r = this.memoryRoles.get(id);
    if (!r) throw new Error('Rol no encontrado');

    const updatedRole: RoleDTO = {
      ...r,
      name: dto.name ? dto.name.trim() : r.name,
      description: dto.description !== undefined ? dto.description.trim() : r.description,
      permissions: dto.permissions !== undefined ? dto.permissions : r.permissions,
      updatedAt: new Date().toISOString()
    };

    this.memoryRoles.set(id, updatedRole);
    return updatedRole;
  }

  public async deleteRole(id: string): Promise<void> {
    const prisma = getPrisma();

    if (prisma) {
      const existing = await prisma.role.findUnique({
        where: { id },
        include: { _count: { select: { users: true } } }
      });

      if (!existing) {
        throw new Error('Rol no encontrado');
      }

      if (existing.isSystem) {
        throw new Error(`El rol '${existing.name}' es un rol protegido del sistema y no puede eliminarse.`);
      }

      if (existing._count.users > 0) {
        throw new Error(
          `No se puede eliminar el rol '${existing.name}' porque actualmente tiene ${existing._count.users} usuario(s) asignado(s). Reasigna los usuarios a otro rol primero.`
        );
      }

      await prisma.role.delete({ where: { id } });
      return;
    }

    // Fallback memoria
    const r = this.memoryRoles.get(id);
    if (!r) throw new Error('Rol no encontrado');
    if (r.isSystem) {
      throw new Error(`El rol '${r.name}' es protegido del sistema y no puede eliminarse.`);
    }
    const userCount = Array.from(this.memoryUsers.values()).filter(u => u.roleId === id).length;
    if (userCount > 0) {
      throw new Error(`No se puede eliminar el rol '${r.name}' porque tiene ${userCount} usuario(s) asignado(s).`);
    }

    this.memoryRoles.delete(id);
  }

  // ==========================================
  // GESTIÓN DE USUARIOS
  // ==========================================
  public async register(dto: RegisterDTO): Promise<{ user: UserPayload; token: string }> {
    const email = dto.email.toLowerCase().trim();
    const passwordHash = await bcrypt.hash(dto.password, 10);
    const prisma = getPrisma();

    if (prisma) {
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        throw new Error('El correo electrónico ya se encuentra registrado');
      }

      // Resolver Rol asignado
      let roleRecord: any = null;
      if (dto.roleId) {
        roleRecord = await prisma.role.findUnique({ where: { id: dto.roleId } });
      } else if (dto.role === 'admin') {
        roleRecord = await prisma.role.findUnique({ where: { name: 'Administrador' } });
      } else {
        roleRecord = await prisma.role.findUnique({ where: { name: 'Operador de Taller' } });
      }

      const roleType: UserRole =
        roleRecord?.name === 'Administrador' || dto.role === 'admin' ? 'admin' : 'user';

      const permissions =
        roleType === 'admin'
          ? [...ALL_ADMIN_PERMISSIONS]
          : (roleRecord?.permissions || dto.permissions || [...DEFAULT_USER_PERMISSIONS]);

      const created = await prisma.user.create({
        data: {
          name: dto.name.trim(),
          email,
          passwordHash,
          role: roleType,
          roleId: roleRecord?.id || null,
          permissions
        },
        include: {
          roleRef: true
        }
      });

      const userPayload: UserPayload = {
        id: created.id,
        email: created.email,
        name: created.name,
        role: created.role as UserRole,
        roleId: created.roleId,
        roleName: created.roleRef?.name || (created.role === 'admin' ? 'Administrador' : 'Operador'),
        permissions: roleType === 'admin' ? [...ALL_ADMIN_PERMISSIONS] : (created.roleRef?.permissions || created.permissions)
      };

      const token = this.generateToken(userPayload);
      return { user: userPayload, token };
    }

    // Fallback memoria
    for (const u of this.memoryUsers.values()) {
      if (u.email.toLowerCase() === email) {
        throw new Error('El correo electrónico ya se encuentra registrado');
      }
    }

    const id = `user-${Date.now()}`;
    const now = new Date().toISOString();
    const roleId = dto.roleId || (dto.role === 'admin' ? 'role-admin' : 'role-operator');
    const roleRecord = this.memoryRoles.get(roleId);
    const roleType: UserRole = roleRecord?.name === 'Administrador' || dto.role === 'admin' ? 'admin' : 'user';
    const permissions = roleType === 'admin' ? [...ALL_ADMIN_PERMISSIONS] : (roleRecord?.permissions || [...DEFAULT_USER_PERMISSIONS]);

    const newUser: User = {
      id,
      name: dto.name.trim(),
      email,
      passwordHash,
      role: roleType,
      roleId,
      roleName: roleRecord?.name,
      permissions,
      createdAt: now,
      updatedAt: now
    };

    this.memoryUsers.set(id, newUser);

    const userPayload: UserPayload = {
      id: newUser.id,
      email: newUser.email,
      name: newUser.name,
      role: newUser.role,
      roleId: newUser.roleId,
      roleName: newUser.roleName,
      permissions: newUser.permissions
    };

    const token = this.generateToken(userPayload);
    return { user: userPayload, token };
  }

  public async login(dto: LoginDTO): Promise<{ user: UserPayload; token: string }> {
    const email = dto.email.toLowerCase().trim();
    const prisma = getPrisma();

    if (prisma) {
      const user = await prisma.user.findUnique({
        where: { email },
        include: { roleRef: true }
      });

      if (!user) {
        throw new Error('Credenciales inválidas (usuario no encontrado)');
      }

      const isValid = await bcrypt.compare(dto.password, user.passwordHash);
      if (!isValid) {
        throw new Error('Credenciales inválidas (contraseña incorrecta)');
      }

      const isAdmin = user.role === 'admin' || user.roleRef?.name === 'Administrador';
      const effectivePermissions = isAdmin
        ? [...ALL_ADMIN_PERMISSIONS]
        : (user.roleRef?.permissions || user.permissions || [...DEFAULT_USER_PERMISSIONS]);

      const userPayload: UserPayload = {
        id: user.id,
        email: user.email,
        name: user.name,
        role: isAdmin ? 'admin' : 'user',
        roleId: user.roleId,
        roleName: user.roleRef?.name || (isAdmin ? 'Administrador' : 'Operador'),
        permissions: effectivePermissions
      };

      const token = this.generateToken(userPayload);
      return { user: userPayload, token };
    }

    // Fallback memoria
    const user = Array.from(this.memoryUsers.values()).find(
      u => u.email.toLowerCase() === email
    );

    if (!user) {
      throw new Error('Credenciales inválidas (usuario no encontrado)');
    }

    const isValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isValid) {
      throw new Error('Credenciales inválidas (contraseña incorrecta)');
    }

    const roleRecord = user.roleId ? this.memoryRoles.get(user.roleId) : undefined;
    const isAdmin = user.role === 'admin' || roleRecord?.name === 'Administrador';
    const effectivePermissions = isAdmin
      ? [...ALL_ADMIN_PERMISSIONS]
      : (roleRecord?.permissions || user.permissions || [...DEFAULT_USER_PERMISSIONS]);

    const userPayload: UserPayload = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: isAdmin ? 'admin' : 'user',
      roleId: user.roleId,
      roleName: roleRecord?.name || user.roleName || (isAdmin ? 'Administrador' : 'Operador'),
      permissions: effectivePermissions
    };

    const token = this.generateToken(userPayload);
    return { user: userPayload, token };
  }

  public async findById(id: string): Promise<UserPayload | undefined> {
    const prisma = getPrisma();

    if (prisma) {
      const user = await prisma.user.findUnique({
        where: { id },
        include: { roleRef: true }
      });

      if (!user) return undefined;
      const isAdmin = user.role === 'admin' || user.roleRef?.name === 'Administrador';
      return {
        id: user.id,
        email: user.email,
        name: user.name,
        role: isAdmin ? 'admin' : 'user',
        roleId: user.roleId,
        roleName: user.roleRef?.name || (isAdmin ? 'Administrador' : 'Operador'),
        permissions: isAdmin ? [...ALL_ADMIN_PERMISSIONS] : (user.roleRef?.permissions || user.permissions || [])
      };
    }

    const user = this.memoryUsers.get(id);
    if (!user) return undefined;
    const roleRecord = user.roleId ? this.memoryRoles.get(user.roleId) : undefined;
    const isAdmin = user.role === 'admin' || roleRecord?.name === 'Administrador';

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: isAdmin ? 'admin' : 'user',
      roleId: user.roleId,
      roleName: roleRecord?.name || user.roleName || (isAdmin ? 'Administrador' : 'Operador'),
      permissions: isAdmin ? [...ALL_ADMIN_PERMISSIONS] : (roleRecord?.permissions || user.permissions || [])
    };
  }

  public async getAll(): Promise<Array<UserPayload & { createdAt: string; updatedAt: string }>> {
    const prisma = getPrisma();

    if (prisma) {
      const users = await prisma.user.findMany({
        orderBy: { createdAt: 'asc' },
        include: {
          roleRef: true
        }
      });
      return users.map(u => {
        const isAdmin = u.role === 'admin' || u.roleRef?.name === 'Administrador';
        return {
          id: u.id,
          email: u.email,
          name: u.name,
          role: isAdmin ? 'admin' : 'user',
          roleId: u.roleId,
          roleName: u.roleRef?.name || (isAdmin ? 'Administrador' : 'Operador'),
          permissions: isAdmin ? [...ALL_ADMIN_PERMISSIONS] : (u.roleRef?.permissions || u.permissions || [...DEFAULT_USER_PERMISSIONS]),
          createdAt: u.createdAt.toISOString(),
          updatedAt: u.updatedAt.toISOString()
        };
      });
    }

    return Array.from(this.memoryUsers.values()).map(u => {
      const roleRecord = u.roleId ? this.memoryRoles.get(u.roleId) : undefined;
      const isAdmin = u.role === 'admin' || roleRecord?.name === 'Administrador';
      return {
        id: u.id,
        email: u.email,
        name: u.name,
        role: isAdmin ? 'admin' : 'user',
        roleId: u.roleId,
        roleName: roleRecord?.name || u.roleName || (isAdmin ? 'Administrador' : 'Operador'),
        permissions: isAdmin ? [...ALL_ADMIN_PERMISSIONS] : (roleRecord?.permissions || u.permissions || [...DEFAULT_USER_PERMISSIONS]),
        createdAt: u.createdAt,
        updatedAt: u.updatedAt
      };
    });
  }

  public async update(
    id: string,
    dto: UpdateUserDTO,
    currentUserId: string
  ): Promise<UserPayload> {
    const prisma = getPrisma();

    if (prisma) {
      const existingUser = await prisma.user.findUnique({
        where: { id },
        include: { roleRef: true }
      });
      if (!existingUser) throw new Error('Usuario no encontrado');

      // Resolver nuevo rol si fue indicado
      let targetRoleRecord: any = null;
      if (dto.roleId) {
        targetRoleRecord = await prisma.role.findUnique({ where: { id: dto.roleId } });
      }

      // Validar si el admin intenta quitarse el rol de admin a sí mismo
      if (id === currentUserId) {
        if (dto.role && dto.role !== 'admin') {
          throw new Error('No puedes quitarte el rol de administrador a ti mismo.');
        }
        if (targetRoleRecord && targetRoleRecord.name !== 'Administrador') {
          throw new Error('No puedes cambiar tu propia cuenta a un rol que no sea Administrador.');
        }
      }

      const dataToUpdate: any = {};
      if (dto.name) dataToUpdate.name = dto.name.trim();
      if (dto.email) {
        const newEmail = dto.email.toLowerCase().trim();
        const conflict = await prisma.user.findUnique({ where: { email: newEmail } });
        if (conflict && conflict.id !== id) {
          throw new Error('El correo electrónico ya está en uso por otro usuario');
        }
        dataToUpdate.email = newEmail;
      }
      if (dto.password && dto.password.trim().length >= 6) {
        dataToUpdate.passwordHash = await bcrypt.hash(dto.password, 10);
      }

      if (targetRoleRecord) {
        dataToUpdate.roleId = targetRoleRecord.id;
        dataToUpdate.role = targetRoleRecord.name === 'Administrador' ? 'admin' : 'user';
        dataToUpdate.permissions = targetRoleRecord.permissions;
      } else if (dto.role) {
        dataToUpdate.role = dto.role;
      }

      const updated = await prisma.user.update({
        where: { id },
        data: dataToUpdate,
        include: { roleRef: true }
      });

      const isAdmin = updated.role === 'admin' || updated.roleRef?.name === 'Administrador';
      return {
        id: updated.id,
        email: updated.email,
        name: updated.name,
        role: isAdmin ? 'admin' : 'user',
        roleId: updated.roleId,
        roleName: updated.roleRef?.name || (isAdmin ? 'Administrador' : 'Operador'),
        permissions: isAdmin ? [...ALL_ADMIN_PERMISSIONS] : (updated.roleRef?.permissions || updated.permissions)
      };
    }

    // Fallback memoria
    const user = this.memoryUsers.get(id);
    if (!user) throw new Error('Usuario no encontrado');

    let targetRoleRecord = dto.roleId ? this.memoryRoles.get(dto.roleId) : undefined;
    if (id === currentUserId && targetRoleRecord && targetRoleRecord.name !== 'Administrador') {
      throw new Error('No puedes cambiar tu propia cuenta a un rol que no sea Administrador.');
    }

    const updatedUser: User = {
      ...user,
      name: dto.name ? dto.name.trim() : user.name,
      email: dto.email ? dto.email.toLowerCase().trim() : user.email,
      role: targetRoleRecord ? (targetRoleRecord.name === 'Administrador' ? 'admin' : 'user') : (dto.role || user.role),
      roleId: targetRoleRecord ? targetRoleRecord.id : user.roleId,
      roleName: targetRoleRecord ? targetRoleRecord.name : user.roleName,
      permissions: targetRoleRecord ? targetRoleRecord.permissions : user.permissions,
      passwordHash: dto.password && dto.password.trim().length >= 6 ? await bcrypt.hash(dto.password, 10) : user.passwordHash,
      updatedAt: new Date().toISOString()
    };

    this.memoryUsers.set(id, updatedUser);

    const isAdmin = updatedUser.role === 'admin';
    return {
      id: updatedUser.id,
      email: updatedUser.email,
      name: updatedUser.name,
      role: isAdmin ? 'admin' : 'user',
      roleId: updatedUser.roleId,
      roleName: updatedUser.roleName,
      permissions: isAdmin ? [...ALL_ADMIN_PERMISSIONS] : updatedUser.permissions
    };
  }

  public async delete(id: string, currentUserId: string): Promise<void> {
    if (id === currentUserId) {
      throw new Error('No puedes eliminar tu propia cuenta de usuario conectada.');
    }

    const prisma = getPrisma();

    if (prisma) {
      const user = await prisma.user.findUnique({ where: { id } });
      if (!user) throw new Error('Usuario no encontrado');

      await prisma.user.delete({ where: { id } });
      return;
    }

    if (!this.memoryUsers.has(id)) throw new Error('Usuario no encontrado');
    this.memoryUsers.delete(id);
  }
}

export const authService = new AuthService();

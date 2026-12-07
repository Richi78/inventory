import { Prisma } from '@prisma/client';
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
import { seedRoles, seedUsers, SEED_ROLE_IDS } from '../data/seedUsers.js';
import { getPrisma } from '../db/index.js';

function resolveJwtSecret(): string {
  const envSecret = process.env.JWT_SECRET?.trim();
  if (envSecret) return envSecret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET es obligatorio en producción');
  }
  return 'super-secreto-celiciosa-jwt-key-2026';
}

const JWT_SECRET = resolveJwtSecret();
const JWT_EXPIRES_IN = '8h';

class AuthService {
  private memoryUsers: Map<string, User> = new Map();
  private memoryRoles: Map<string, RoleDTO> = new Map();

  constructor() {
    for (const r of seedRoles) {
      this.memoryRoles.set(r.id, { ...r });
    }
    for (const u of seedUsers) {
      this.memoryUsers.set(u.id, { ...u, tokenVersion: u.tokenVersion ?? 0 });
    }
  }

  public generateToken(user: { id: string; tokenVersion?: number }): string {
    return jwt.sign(
      {
        id: user.id,
        tv: user.tokenVersion ?? 0
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );
  }

  public verifyToken(token: string): { id: string; tv?: number } {
    return jwt.verify(token, JWT_SECRET) as { id: string; tv?: number };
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

    // Fallback memoria
    return Array.from(this.memoryRoles.values()).map(r => {
      const userCount = Array.from(this.memoryUsers.values()).filter(u => u.roleIds.includes(r.id)).length;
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
    const userCount = Array.from(this.memoryUsers.values()).filter(u => u.roleIds.includes(r.id)).length;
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
        include: {
          _count: { select: { users: true } },
          users: { include: { roles: true } }
        }
      });

      // Sincronizar caché de permisos acumulados en cada usuario afectado por este rol en un solo UPDATE masivo
      if (dto.permissions !== undefined && updated.users.length > 0) {
        const values = updated.users.map(u => {
          const isUserAdmin = u.role === 'admin' || u.roles.some(r => r.name === 'Administrador');
          const accumulatedPermissions = isUserAdmin
            ? [...ALL_ADMIN_PERMISSIONS]
            : Array.from(new Set(u.roles.flatMap(r => r.permissions || [])));
          return Prisma.sql`(${u.id}::text, ${accumulatedPermissions}::text[])`;
        });

        await prisma.$executeRaw(
          Prisma.sql`UPDATE users AS u SET permissions = v.permissions, updated_at = NOW() FROM (VALUES ${Prisma.join(values)}) AS v(id, permissions) WHERE u.id = v.id`
        );
      }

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
          `No se puede eliminar el rol '${existing.name}' porque actualmente tiene ${existing._count.users} usuario(s) asignado(s). Remueve este rol de los usuarios antes de eliminarlo.`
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
    const userCount = Array.from(this.memoryUsers.values()).filter(u => u.roleIds.includes(id)).length;
    if (userCount > 0) {
      throw new Error(`No se puede eliminar el rol '${r.name}' porque tiene ${userCount} usuario(s) asignado(s).`);
    }

    this.memoryRoles.delete(id);
  }

  // ==========================================
  // GESTIÓN DE USUARIOS
  // ==========================================
  private extractRoleIds(dto: { roleIds?: string[]; roleId?: string; role?: UserRole }): string[] {
    if (dto.roleIds && dto.roleIds.length > 0) {
      return dto.roleIds;
    }
    if (dto.roleId) {
      return [dto.roleId];
    }
    if (dto.role === 'admin') {
      return [SEED_ROLE_IDS.admin];
    }
    return [SEED_ROLE_IDS.operator];
  }

  public async register(dto: RegisterDTO): Promise<{ user: UserPayload; token: string }> {
    const email = dto.email.toLowerCase().trim();
    const username = dto.username.trim().toLowerCase();
    const rawPassword = dto.password && dto.password.trim() ? dto.password.trim() : username;
    const passwordHash = await bcrypt.hash(rawPassword, 10);
    const mustChangePassword = dto.mustChangePassword !== undefined ? dto.mustChangePassword : true;
    const prisma = getPrisma();

    const targetRoleIds = this.extractRoleIds(dto);

    if (prisma) {
      const existingEmail = await prisma.user.findUnique({ where: { email } });
      if (existingEmail) {
        throw new Error('El correo electrónico ya se encuentra registrado');
      }

      const existingUsername = await prisma.user.findUnique({ where: { username } });
      if (existingUsername) {
        throw new Error(`El nombre de usuario '${username}' ya se encuentra registrado`);
      }

      // Buscar todos los roles asignados
      let roleRecords = await prisma.role.findMany({
        where: { id: { in: targetRoleIds } }
      });

      // Si no encontró por ID, intentar buscar por nombre
      if (roleRecords.length === 0) {
        const defaultRole = await prisma.role.findUnique({ where: { name: 'Operador de Taller' } });
        if (defaultRole) roleRecords = [defaultRole];
      }

      const isUserAdmin =
        dto.role === 'admin' || roleRecords.some(r => r.name === 'Administrador' || r.isSystem && r.name.toLowerCase().includes('admin'));

      // Permisos acumulados de TODOS los roles asignados (Unión)
      const accumulatedPermissions = isUserAdmin
        ? [...ALL_ADMIN_PERMISSIONS]
        : Array.from(new Set(roleRecords.flatMap(r => r.permissions || [])));

      const created = await prisma.user.create({
        data: {
          name: dto.name.trim(),
          email,
          username,
          passwordHash,
          mustChangePassword,
          role: isUserAdmin ? 'admin' : 'user',
          permissions: accumulatedPermissions,
          roles: {
            connect: roleRecords.map(r => ({ id: r.id }))
          }
        },
        include: {
          roles: true
        }
      });

      const userPayload: UserPayload = {
        id: created.id,
        email: created.email,
        username: created.username,
        name: created.name,
        mustChangePassword: created.mustChangePassword,
        role: created.role as UserRole,
        roleIds: created.roles.map(r => r.id),
        roleNames: created.roles.map(r => r.name),
        permissions: accumulatedPermissions
      };

      const token = this.generateToken({ id: created.id, tokenVersion: created.tokenVersion });
      return { user: userPayload, token };
    }

    // Fallback memoria
    for (const u of this.memoryUsers.values()) {
      if (u.email.toLowerCase() === email) {
        throw new Error('El correo electrónico ya se encuentra registrado');
      }
      if (u.username.toLowerCase() === username) {
        throw new Error(`El nombre de usuario '${username}' ya se encuentra registrado`);
      }
    }

    const id = `user-${Date.now()}`;
    const now = new Date().toISOString();
    const matchedRoles = targetRoleIds.map(rid => this.memoryRoles.get(rid)).filter(Boolean) as RoleDTO[];
    const isUserAdmin = dto.role === 'admin' || matchedRoles.some(r => r.name === 'Administrador');
    const accumulatedPermissions = isUserAdmin
      ? [...ALL_ADMIN_PERMISSIONS]
      : Array.from(new Set(matchedRoles.flatMap(r => r.permissions)));

    const newUser: User = {
      id,
      name: dto.name.trim(),
      email,
      username,
      passwordHash,
      mustChangePassword,
      tokenVersion: 0,
      role: isUserAdmin ? 'admin' : 'user',
      roleIds: matchedRoles.map(r => r.id),
      roleNames: matchedRoles.map(r => r.name),
      permissions: accumulatedPermissions,
      createdAt: now,
      updatedAt: now
    };

    this.memoryUsers.set(id, newUser);

    const userPayload: UserPayload = {
      id: newUser.id,
      email: newUser.email,
      username: newUser.username,
      name: newUser.name,
      mustChangePassword: newUser.mustChangePassword,
      role: newUser.role,
      roleIds: newUser.roleIds,
      roleNames: newUser.roleNames,
      permissions: newUser.permissions
    };

    const token = this.generateToken({ id: newUser.id, tokenVersion: newUser.tokenVersion });
    return { user: userPayload, token };
  }

  public async login(dto: LoginDTO): Promise<{ user: UserPayload; token: string }> {
    const identifier = (dto.identifier || dto.email || dto.username || '').toLowerCase().trim();
    const prisma = getPrisma();

    if (prisma) {
      const user = await prisma.user.findFirst({
        where: {
          OR: [
            { email: identifier },
            { username: identifier }
          ]
        },
        include: { roles: true }
      });

      if (!user) {
        throw new Error('Credenciales inválidas (usuario no encontrado)');
      }

      const isValid = await bcrypt.compare(dto.password, user.passwordHash);
      if (!isValid) {
        throw new Error('Credenciales inválidas (contraseña incorrecta)');
      }

      const isUserAdmin =
        user.role === 'admin' || user.roles.some(r => r.name === 'Administrador');

      // Permisos acumulados de todos sus roles asignados
      const accumulatedPermissions = isUserAdmin
        ? [...ALL_ADMIN_PERMISSIONS]
        : Array.from(new Set(user.roles.flatMap(r => r.permissions || [])));

      const userPayload: UserPayload = {
        id: user.id,
        email: user.email,
        username: user.username,
        name: user.name,
        mustChangePassword: Boolean(user.mustChangePassword),
        role: isUserAdmin ? 'admin' : 'user',
        roleIds: user.roles.map(r => r.id),
        roleNames: user.roles.map(r => r.name),
        permissions: accumulatedPermissions
      };

      const token = this.generateToken({ id: user.id, tokenVersion: user.tokenVersion });
      return { user: userPayload, token };
    }

    // Fallback memoria
    const user = Array.from(this.memoryUsers.values()).find(
      u => u.email.toLowerCase() === identifier || (u.username && u.username.toLowerCase() === identifier)
    );

    if (!user) {
      throw new Error('Credenciales inválidas (usuario no encontrado)');
    }

    const isValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isValid) {
      throw new Error('Credenciales inválidas (contraseña incorrecta)');
    }

    const matchedRoles = user.roleIds.map(rid => this.memoryRoles.get(rid)).filter(Boolean) as RoleDTO[];
    const isUserAdmin = user.role === 'admin' || matchedRoles.some(r => r.name === 'Administrador');
    const accumulatedPermissions = isUserAdmin
      ? [...ALL_ADMIN_PERMISSIONS]
      : Array.from(new Set(matchedRoles.flatMap(r => r.permissions)));

    const userPayload: UserPayload = {
      id: user.id,
      email: user.email,
      username: user.username,
      name: user.name,
      mustChangePassword: Boolean(user.mustChangePassword),
      role: isUserAdmin ? 'admin' : 'user',
      roleIds: matchedRoles.map(r => r.id),
      roleNames: matchedRoles.map(r => r.name),
      permissions: accumulatedPermissions
    };

    const token = this.generateToken({ id: user.id, tokenVersion: user.tokenVersion });
    return { user: userPayload, token };
  }

  public async findById(id: string): Promise<UserPayload | undefined> {
    const session = await this.getAuthSessionUser(id);
    return session?.user;
  }

  public async getAuthSessionUser(
    id: string
  ): Promise<{ user: UserPayload; tokenVersion: number } | undefined> {
    const prisma = getPrisma();

    if (prisma) {
      const user = await prisma.user.findUnique({
        where: { id },
        include: { roles: true }
      });

      if (!user) return undefined;
      const isUserAdmin = user.role === 'admin' || user.roles.some(r => r.name === 'Administrador');
      const accumulatedPermissions = isUserAdmin
        ? [...ALL_ADMIN_PERMISSIONS]
        : Array.from(new Set(user.roles.flatMap(r => r.permissions || [])));

      return {
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
          name: user.name,
          mustChangePassword: Boolean(user.mustChangePassword),
          role: isUserAdmin ? 'admin' : 'user',
          roleIds: user.roles.map(r => r.id),
          roleNames: user.roles.map(r => r.name),
          permissions: accumulatedPermissions
        },
        tokenVersion: user.tokenVersion ?? 0
      };
    }

    const user = this.memoryUsers.get(id);
    if (!user) return undefined;
    const matchedRoles = user.roleIds.map(rid => this.memoryRoles.get(rid)).filter(Boolean) as RoleDTO[];
    const isUserAdmin = user.role === 'admin' || matchedRoles.some(r => r.name === 'Administrador');
    const accumulatedPermissions = isUserAdmin
      ? [...ALL_ADMIN_PERMISSIONS]
      : Array.from(new Set(matchedRoles.flatMap(r => r.permissions)));

    return {
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        name: user.name,
        mustChangePassword: Boolean(user.mustChangePassword),
        role: isUserAdmin ? 'admin' : 'user',
        roleIds: matchedRoles.map(r => r.id),
        roleNames: matchedRoles.map(r => r.name),
        permissions: accumulatedPermissions
      },
      tokenVersion: user.tokenVersion ?? 0
    };
  }

  public async revokeUserSessions(id: string): Promise<void> {
    const prisma = getPrisma();
    if (prisma) {
      await prisma.user.updateMany({
        where: { id },
        data: { tokenVersion: { increment: 1 } }
      });
      return;
    }

    const user = this.memoryUsers.get(id);
    if (user) {
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
      user.updatedAt = new Date().toISOString();
      this.memoryUsers.set(id, user);
    }
  }

  public async getAll(): Promise<Array<UserPayload & { createdAt: string; updatedAt: string }>> {
    const prisma = getPrisma();

    if (prisma) {
      const users = await prisma.user.findMany({
        orderBy: { createdAt: 'asc' },
        include: {
          roles: true
        }
      });
      return users.map(u => {
        const isUserAdmin = u.role === 'admin' || u.roles.some(r => r.name === 'Administrador');
        const accumulatedPermissions = isUserAdmin
          ? [...ALL_ADMIN_PERMISSIONS]
          : Array.from(new Set(u.roles.flatMap(r => r.permissions || [])));

        return {
          id: u.id,
          email: u.email,
          username: u.username,
          name: u.name,
          mustChangePassword: Boolean(u.mustChangePassword),
          role: isUserAdmin ? 'admin' : 'user',
          roleIds: u.roles.map(r => r.id),
          roleNames: u.roles.map(r => r.name),
          permissions: accumulatedPermissions,
          createdAt: u.createdAt.toISOString(),
          updatedAt: u.updatedAt.toISOString()
        };
      });
    }

    return Array.from(this.memoryUsers.values()).map(u => {
      const matchedRoles = u.roleIds.map(rid => this.memoryRoles.get(rid)).filter(Boolean) as RoleDTO[];
      const isUserAdmin = u.role === 'admin' || matchedRoles.some(r => r.name === 'Administrador');
      const accumulatedPermissions = isUserAdmin
        ? [...ALL_ADMIN_PERMISSIONS]
        : Array.from(new Set(matchedRoles.flatMap(r => r.permissions)));

      return {
        id: u.id,
        email: u.email,
        username: u.username,
        name: u.name,
        mustChangePassword: Boolean(u.mustChangePassword),
        role: isUserAdmin ? 'admin' : 'user',
        roleIds: matchedRoles.map(r => r.id),
        roleNames: matchedRoles.map(r => r.name),
        permissions: accumulatedPermissions,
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
        include: { roles: true }
      });
      if (!existingUser) throw new Error('Usuario no encontrado');

      let targetRoleRecords: any[] = existingUser.roles;

      if (dto.roleIds && dto.roleIds.length > 0) {
        targetRoleRecords = await prisma.role.findMany({
          where: { id: { in: dto.roleIds } }
        });
      } else if (dto.roleId) {
        targetRoleRecords = await prisma.role.findMany({
          where: { id: dto.roleId }
        });
      }

      const hasRoleInput = Boolean((dto.roleIds && dto.roleIds.length > 0) || dto.roleId);
      const isUserAdmin =
        (dto.role !== undefined
          ? dto.role === 'admin'
          : !hasRoleInput && existingUser.role === 'admin') ||
        targetRoleRecords.some(r => r.name === 'Administrador');

      // Validar si el usuario actual intenta removerse a sí mismo el rol de administrador
      if (id === currentUserId && !isUserAdmin) {
        throw new Error('No puedes remover el rol de Administrador de tu propia cuenta conectada.');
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
      if (dto.username !== undefined) {
        const newUsername = dto.username && dto.username.trim() ? dto.username.trim().toLowerCase() : null;
        if (newUsername) {
          const conflict = await prisma.user.findUnique({ where: { username: newUsername } });
          if (conflict && conflict.id !== id) {
            throw new Error(`El nombre de usuario '${newUsername}' ya está en uso por otro usuario.`);
          }
          dataToUpdate.username = newUsername;
        }
      }
      if (dto.mustChangePassword !== undefined) {
        dataToUpdate.mustChangePassword = dto.mustChangePassword;
      }
      if (dto.password && dto.password.trim().length >= 3) {
        dataToUpdate.passwordHash = await bcrypt.hash(dto.password, 10);
        dataToUpdate.tokenVersion = { increment: 1 };
      }

      if (dto.roleIds || dto.roleId) {
        dataToUpdate.roles = {
          set: targetRoleRecords.map(r => ({ id: r.id }))
        };
      }

      dataToUpdate.role = isUserAdmin ? 'admin' : 'user';

      const accumulatedPermissions = isUserAdmin
        ? [...ALL_ADMIN_PERMISSIONS]
        : Array.from(new Set(targetRoleRecords.flatMap(r => r.permissions || [])));

      dataToUpdate.permissions = accumulatedPermissions;

      const updated = await prisma.user.update({
        where: { id },
        data: dataToUpdate,
        include: { roles: true }
      });

      return {
        id: updated.id,
        email: updated.email,
        username: updated.username,
        name: updated.name,
        mustChangePassword: Boolean(updated.mustChangePassword),
        role: updated.role as UserRole,
        roleIds: updated.roles.map(r => r.id),
        roleNames: updated.roles.map(r => r.name),
        permissions: accumulatedPermissions
      };
    }

    // Fallback memoria
    const user = this.memoryUsers.get(id);
    if (!user) throw new Error('Usuario no encontrado');

    const targetRoleIds = dto.roleIds || (dto.roleId ? [dto.roleId] : user.roleIds);
    const matchedRoles = targetRoleIds.map(rid => this.memoryRoles.get(rid)).filter(Boolean) as RoleDTO[];
    const isUserAdmin = (dto.role ? dto.role === 'admin' : false) || matchedRoles.some(r => r.name === 'Administrador');

    if (id === currentUserId && !isUserAdmin) {
      throw new Error('No puedes remover el rol de Administrador de tu propia cuenta.');
    }

    let finalUsername = user.username;
    if (dto.username !== undefined) {
      const uCandidate = dto.username && dto.username.trim() ? dto.username.trim().toLowerCase() : null;
      if (uCandidate) {
        for (const [uid, u] of this.memoryUsers.entries()) {
          if (uid !== id && u.username && u.username.toLowerCase() === uCandidate) {
            throw new Error(`El nombre de usuario '${uCandidate}' ya está en uso.`);
          }
        }
        finalUsername = uCandidate;
      }
    }

    const accumulatedPermissions = isUserAdmin
      ? [...ALL_ADMIN_PERMISSIONS]
      : Array.from(new Set(matchedRoles.flatMap(r => r.permissions)));

    const updatedUser: User = {
      ...user,
      name: dto.name ? dto.name.trim() : user.name,
      email: dto.email ? dto.email.toLowerCase().trim() : user.email,
      username: finalUsername,
      role: isUserAdmin ? 'admin' : 'user',
      roleIds: matchedRoles.map(r => r.id),
      roleNames: matchedRoles.map(r => r.name),
      permissions: accumulatedPermissions,
      mustChangePassword: dto.mustChangePassword !== undefined ? dto.mustChangePassword : user.mustChangePassword,
      passwordHash: dto.password && dto.password.trim().length >= 3 ? await bcrypt.hash(dto.password, 10) : user.passwordHash,
      tokenVersion: dto.password && dto.password.trim().length >= 3 ? (user.tokenVersion ?? 0) + 1 : user.tokenVersion,
      updatedAt: new Date().toISOString()
    };

    this.memoryUsers.set(id, updatedUser);

    return {
      id: updatedUser.id,
      email: updatedUser.email,
      username: updatedUser.username,
      name: updatedUser.name,
      mustChangePassword: Boolean(updatedUser.mustChangePassword),
      role: updatedUser.role,
      roleIds: updatedUser.roleIds,
      roleNames: updatedUser.roleNames,
      permissions: updatedUser.permissions
    };
  }

  public async resetPassword(id: string): Promise<UserPayload> {
    const prisma = getPrisma();
    if (prisma) {
      const user = await prisma.user.findUnique({
        where: { id },
        include: { roles: true }
      });
      if (!user) throw new Error('Usuario no encontrado');

      const newPasswordHash = await bcrypt.hash(user.username, 10);
      const updated = await prisma.user.update({
        where: { id },
        data: {
          passwordHash: newPasswordHash,
          mustChangePassword: true,
          tokenVersion: { increment: 1 }
        },
        include: { roles: true }
      });

      const isUserAdmin = updated.role === 'admin' || updated.roles.some(r => r.name === 'Administrador');
      const accumulatedPermissions = isUserAdmin
        ? [...ALL_ADMIN_PERMISSIONS]
        : Array.from(new Set(updated.roles.flatMap(r => r.permissions || [])));

      return {
        id: updated.id,
        email: updated.email,
        username: updated.username,
        name: updated.name,
        mustChangePassword: true,
        role: updated.role as UserRole,
        roleIds: updated.roles.map(r => r.id),
        roleNames: updated.roles.map(r => r.name),
        permissions: accumulatedPermissions
      };
    }

    const user = this.memoryUsers.get(id);
    if (!user) throw new Error('Usuario no encontrado');

    user.passwordHash = await bcrypt.hash(user.username, 10);
    user.mustChangePassword = true;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    user.updatedAt = new Date().toISOString();
    this.memoryUsers.set(id, user);

    const matchedRoles = user.roleIds.map(rid => this.memoryRoles.get(rid)).filter(Boolean) as RoleDTO[];
    const isUserAdmin = user.role === 'admin' || matchedRoles.some(r => r.name === 'Administrador');
    const accumulatedPermissions = isUserAdmin
      ? [...ALL_ADMIN_PERMISSIONS]
      : Array.from(new Set(matchedRoles.flatMap(r => r.permissions)));

    return {
      id: user.id,
      email: user.email,
      username: user.username,
      name: user.name,
      mustChangePassword: true,
      role: user.role,
      roleIds: user.roleIds,
      roleNames: user.roleNames,
      permissions: user.permissions
    };
  }

  public async changePassword(
    userId: string,
    newPassword: string
  ): Promise<{ user: UserPayload; token: string }> {
    const prisma = getPrisma();
    if (prisma) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: { roles: true }
      });
      if (!user) throw new Error('Usuario no encontrado');

      if (newPassword.toLowerCase() === user.username.toLowerCase()) {
        throw new Error('La nueva contraseña no puede ser idéntica a tu nombre de usuario');
      }

      if (
        newPassword.length < 8 ||
        !/[A-Z]/.test(newPassword) ||
        !/\d/.test(newPassword) ||
        !/[^a-zA-Z0-9]/.test(newPassword)
      ) {
        throw new Error('La contraseña debe tener al menos 8 caracteres, incluir una mayúscula, un dígito y un carácter especial');
      }

      const passwordHash = await bcrypt.hash(newPassword, 10);
      const updated = await prisma.user.update({
        where: { id: userId },
        data: {
          passwordHash,
          mustChangePassword: false,
          tokenVersion: { increment: 1 }
        },
        include: { roles: true }
      });

      const isUserAdmin = updated.role === 'admin' || updated.roles.some(r => r.name === 'Administrador');
      const accumulatedPermissions = isUserAdmin
        ? [...ALL_ADMIN_PERMISSIONS]
        : Array.from(new Set(updated.roles.flatMap(r => r.permissions || [])));

      const userPayload: UserPayload = {
        id: updated.id,
        email: updated.email,
        username: updated.username,
        name: updated.name,
        mustChangePassword: false,
        role: updated.role as UserRole,
        roleIds: updated.roles.map(r => r.id),
        roleNames: updated.roles.map(r => r.name),
        permissions: accumulatedPermissions
      };

      const token = this.generateToken({ id: updated.id, tokenVersion: updated.tokenVersion });
      return { user: userPayload, token };
    }

    const user = this.memoryUsers.get(userId);
    if (!user) throw new Error('Usuario no encontrado');

    if (newPassword.toLowerCase() === user.username.toLowerCase()) {
      throw new Error('La nueva contraseña no puede ser idéntica a tu nombre de usuario');
    }

    if (
      newPassword.length < 8 ||
      !/[A-Z]/.test(newPassword) ||
      !/\d/.test(newPassword) ||
      !/[^a-zA-Z0-9]/.test(newPassword)
    ) {
      throw new Error('La contraseña debe tener al menos 8 caracteres, incluir una mayúscula, un dígito y un carácter especial');
    }

    user.passwordHash = await bcrypt.hash(newPassword, 10);
    user.mustChangePassword = false;
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    user.updatedAt = new Date().toISOString();
    this.memoryUsers.set(userId, user);

    const matchedRoles = user.roleIds.map(rid => this.memoryRoles.get(rid)).filter(Boolean) as RoleDTO[];
    const isUserAdmin = user.role === 'admin' || matchedRoles.some(r => r.name === 'Administrador');
    const accumulatedPermissions = isUserAdmin
      ? [...ALL_ADMIN_PERMISSIONS]
      : Array.from(new Set(matchedRoles.flatMap(r => r.permissions)));

    const userPayload: UserPayload = {
      id: user.id,
      email: user.email,
      username: user.username,
      name: user.name,
      mustChangePassword: false,
      role: user.role,
      roleIds: user.roleIds,
      roleNames: user.roleNames,
      permissions: accumulatedPermissions
    };

    const token = this.generateToken({ id: user.id, tokenVersion: user.tokenVersion });
    return { user: userPayload, token };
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

import { Request, Response, NextFunction, CookieOptions } from 'express';
import { authService } from '../services/auth.service.js';
import { APP_PERMISSIONS } from '../types/auth.js';
import { AUTH_COOKIE_NAME, extractRequestToken } from '../middleware/auth.js';

const AUTH_COOKIE_MAX_AGE_MS = 8 * 60 * 60 * 1000; // 8 horas (igual al TTL del JWT)

function getAuthCookieOptions(): CookieOptions {
  const sameSiteEnv = (process.env.COOKIE_SAME_SITE || 'lax').toLowerCase();
  const sameSite: 'lax' | 'strict' | 'none' =
    sameSiteEnv === 'none' ? 'none' : sameSiteEnv === 'strict' ? 'strict' : 'lax';
  const secure = sameSite === 'none' || process.env.NODE_ENV === 'production';

  return {
    httpOnly: true,
    sameSite,
    secure,
    path: '/',
    maxAge: AUTH_COOKIE_MAX_AGE_MS
  };
}

export class AuthController {
  // ==========================================
  // AUTENTICACIÓN
  // ==========================================
  public async login(req: Request, res: Response, _next: NextFunction): Promise<void> {
    try {
      const { identifier, email, username, password } = req.body;
      const loginIdentifier = identifier || email || username;

      if (!loginIdentifier || !password) {
        res.status(400).json({
          success: false,
          error: 'Correo electrónico o nombre de usuario y contraseña son obligatorios'
        });
        return;
      }

      const result = await authService.login({
        identifier: loginIdentifier,
        email: loginIdentifier,
        username: loginIdentifier,
        password
      });

      res.cookie(AUTH_COOKIE_NAME, result.token, getAuthCookieOptions());
      res.json({
        success: true,
        message: 'Sesión iniciada con éxito',
        data: { user: result.user }
      });
    } catch (error: any) {
      res.status(401).json({
        success: false,
        error: error.message || 'Error al iniciar sesión'
      });
    }
  }

  public async logout(req: Request, res: Response): Promise<void> {
    const token = extractRequestToken(req);
    if (token) {
      try {
        const payload = authService.verifyToken(token);
        await authService.revokeUserSessions(payload.id);
      } catch {
        // Ignorar tokens inválidos o ya expirados al cerrar sesión
      }
    }

    const { maxAge: _maxAge, ...clearOptions } = getAuthCookieOptions();
    res.clearCookie(AUTH_COOKIE_NAME, clearOptions);
    res.json({
      success: true,
      message: 'Sesión cerrada con éxito'
    });
  }

  public async register(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { name, email, username, password, role, roleIds, roleId, permissions } = req.body;

      const result = await authService.register({ name, email, username, password, role, roleIds, roleId, permissions });
      res.status(201).json({
        success: true,
        message: 'Usuario registrado correctamente',
        data: result
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        error: error.message || 'Error en el registro'
      });
    }
  }

  public async me(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, error: 'No autenticado' });
        return;
      }

      res.json({
        success: true,
        data: req.user
      });
    } catch (error) {
      next(error);
    }
  }

  public async getAvailablePermissions(_req: Request, res: Response): Promise<void> {
    res.json({
      success: true,
      data: APP_PERMISSIONS
    });
  }

  // ==========================================
  // GESTIÓN DE ROLES (RBAC)
  // ==========================================
  public async getRoles(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const roles = await authService.getAllRoles();
      res.json({
        success: true,
        count: roles.length,
        data: roles
      });
    } catch (error) {
      next(error);
    }
  }

  public async createRole(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { name, description, permissions } = req.body;
      const created = await authService.createRole({ name, description, permissions });
      res.status(201).json({
        success: true,
        message: `Rol '${created.name}' creado exitosamente`,
        data: created
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        error: error.message || 'Error al crear el rol'
      });
    }
  }

  public async updateRole(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = String(req.params.id);
      const updated = await authService.updateRole(id, req.body);
      res.json({
        success: true,
        message: `Rol '${updated.name}' actualizado exitosamente`,
        data: updated
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        error: error.message || 'Error al actualizar el rol'
      });
    }
  }

  public async deleteRole(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = String(req.params.id);
      await authService.deleteRole(id);
      res.json({
        success: true,
        message: 'Rol eliminado exitosamente'
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        error: error.message || 'Error al eliminar el rol'
      });
    }
  }

  // ==========================================
  // GESTIÓN DE USUARIOS
  // ==========================================
  public async getUsers(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const users = await authService.getAll();
      res.json({
        success: true,
        count: users.length,
        data: users
      });
    } catch (error) {
      next(error);
    }
  }

  public async createUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { name, email, username, password, role, roleIds, roleId, permissions } = req.body;

      const result = await authService.register({
        name,
        email,
        username,
        password,
        role: role || 'user',
        roleIds,
        roleId,
        permissions
      });

      res.status(201).json({
        success: true,
        message: 'Usuario creado exitosamente desde el panel de administración',
        data: result.user
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        error: error.message || 'Error al crear usuario'
      });
    }
  }

  public async updateUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const targetId = String(req.params.id);
      const currentUserId = req.user?.id || '';

      const updated = await authService.update(targetId, req.body, currentUserId);

      res.json({
        success: true,
        message: 'Usuario actualizado exitosamente',
        data: updated
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        error: error.message || 'Error al actualizar usuario'
      });
    }
  }

  public async deleteUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const targetId = String(req.params.id);
      const currentUserId = req.user?.id || '';

      await authService.delete(targetId, currentUserId);

      res.json({
        success: true,
        message: 'Usuario eliminado exitosamente'
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        error: error.message || 'Error al eliminar usuario'
      });
    }
  }

  public async resetUserPassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const targetId = String(req.params.id);
      const updated = await authService.resetPassword(targetId);
      res.json({
        success: true,
        message: `Contraseña restablecida exitosamente a su nombre de usuario '${updated.username}'. El usuario deberá cambiarla al iniciar sesión.`,
        data: updated
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        error: error.message || 'Error al reiniciar contraseña'
      });
    }
  }

  public async changePassword(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, error: 'No autenticado' });
        return;
      }
      const { newPassword } = req.body;
      const result = await authService.changePassword(req.user.id, newPassword);
      res.cookie(AUTH_COOKIE_NAME, result.token, getAuthCookieOptions());
      res.json({
        success: true,
        message: 'Contraseña actualizada con éxito',
        data: { user: result.user }
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        error: error.message || 'Error al actualizar contraseña'
      });
    }
  }
}

export const authController = new AuthController();

import { Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service.js';
import { UserRole } from '../types/auth.js';

export const AUTH_COOKIE_NAME = 'inventory_token';

function extractCookieToken(cookieHeader: string | undefined): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const key = pair.slice(0, eqIdx).trim();
    if (key === AUTH_COOKIE_NAME) {
      const rawVal = pair.slice(eqIdx + 1).trim();
      try {
        return decodeURIComponent(rawVal) || null;
      } catch {
        return rawVal || null;
      }
    }
  }
  return null;
}

export function extractRequestToken(req: Request): string | null {
  const authHeader = req.headers['authorization'];
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const cookieToken = extractCookieToken(req.headers.cookie);
  return bearerToken || cookieToken;
}

export async function authenticateToken(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = extractRequestToken(req);

  if (!token) {
    res.status(401).json({
      success: false,
      error: 'Acceso no autorizado: Sesión no iniciada o token ausente'
    });
    return;
  }

  try {
    const payload = authService.verifyToken(token);
    // Cargar roles, permisos y tokenVersion en tiempo real desde la base de datos
    const session = await authService.getAuthSessionUser(payload.id);

    if (!session) {
      res.status(401).json({
        success: false,
        error: 'Sesión inválida: Tu cuenta de usuario ya no existe'
      });
      return;
    }

    if ((payload.tv ?? 0) !== session.tokenVersion) {
      res.status(401).json({
        success: false,
        error: 'Sesión revocada o expirada. Inicia sesión nuevamente.'
      });
      return;
    }

    if (session.user.mustChangePassword) {
      const fullPath = `${req.baseUrl}${req.path}`.replace(/\/+$/, '');
      const allowedWhenForced = new Set([
        '/api/auth/me',
        '/api/auth/change-password',
        '/api/auth/logout'
      ]);
      if (!allowedWhenForced.has(fullPath)) {
        res.status(403).json({
          success: false,
          code: 'PASSWORD_CHANGE_REQUIRED',
          error: 'Debes cambiar tu contraseña antes de continuar.'
        });
        return;
      }
    }

    req.user = session.user;
    next();
  } catch (error) {
    res.status(401).json({
      success: false,
      error: 'Token inválido o expirado'
    });
  }
}

/**
 * Middleware de RBAC para restringir endpoints según el rol del usuario
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Usuario no autenticado'
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        error: `Acceso denegado: Tu rol actual ('${req.user.role}') no tiene permisos para esta acción. Roles requeridos: ${allowedRoles.join(', ')}`
      });
      return;
    }

    next();
  };
}

/**
 * Middleware para validar permisos granulares de acceso.
 * Los administradores siempre tienen permiso para cualquier acción.
 */
export function requirePermission(...requiredPermissions: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Usuario no autenticado'
      });
      return;
    }

    // El Administrador tiene acceso total a todos los módulos
    if (req.user.role === 'admin') {
      next();
      return;
    }

    const userPerms = req.user.permissions || [];
    const hasAny = requiredPermissions.some(perm => userPerms.includes(perm));

    if (!hasAny) {
      res.status(403).json({
        success: false,
        error: `Acceso denegado: No cuentas con el permiso requerido (${requiredPermissions.join(' o ')}). Solicita acceso al Administrador.`
      });
      return;
    }

    next();
  };
}

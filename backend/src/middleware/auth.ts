import { Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service.js';
import { UserRole } from '../types/auth.js';

export async function authenticateToken(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : null;

  if (!token) {
    res.status(401).json({
      success: false,
      error: 'Acceso no autorizado: Token no proporcionado en el encabezado Authorization'
    });
    return;
  }

  try {
    const payload = authService.verifyToken(token);
    // Cargar roles y permisos en tiempo real desde la base de datos (para reflejar cambios RBAC al instante)
    const freshUser = await authService.findById(payload.id);

    if (!freshUser) {
      res.status(401).json({
        success: false,
        error: 'Sesión inválida: Tu cuenta de usuario ya no existe'
      });
      return;
    }

    req.user = freshUser;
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

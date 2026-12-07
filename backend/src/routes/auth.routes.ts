import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { authController } from '../controllers/auth.controller.js';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { validateBody, validateParams, uuidV7ParamSchema } from '../middleware/validate.js';
import {
  loginSchema,
  registerSchema,
  updateUserSchema,
  changePasswordSchema,
  createRoleSchema,
  updateRoleSchema
} from '../validators/auth.validator.js';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 15 : 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Demasiados intentos de inicio de sesión. Intenta nuevamente en unos minutos.'
  }
});

const changePasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 10 : 100,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Demasiados intentos de cambio de contraseña. Intenta nuevamente en unos minutos.'
  }
});

// Iniciar sesión (protegido contra fuerza bruta)
router.post('/login', loginLimiter, validateBody(loginSchema), (req, res, next) =>
  authController.login(req, res, next)
);

// Cerrar sesión (revoca sesiones en servidor y elimina cookie HttpOnly)
router.post('/logout', (req, res) => {
  void authController.logout(req, res);
});

// Registro de usuarios (restringido solo a Administrador para evitar altas públicas)
router.post(
  '/register',
  authenticateToken,
  requireRole('admin'),
  validateBody(registerSchema),
  (req, res, next) => authController.register(req, res, next)
);

// Obtener datos del usuario actual autenticado
router.get('/me', authenticateToken, (req, res, next) => authController.me(req, res, next));

// Cambiar contraseña obligatoria o voluntaria (usuario autenticado)
router.post(
  '/change-password',
  authenticateToken,
  changePasswordLimiter,
  validateBody(changePasswordSchema),
  (req, res, next) => authController.changePassword(req, res, next)
);

// Catálogo de permisos del sistema (Cualquier usuario autenticado)
router.get('/permissions', authenticateToken, (req, res) => authController.getAvailablePermissions(req, res));

// ==========================================
// RUTAS DE GESTIÓN DE ROLES (RBAC) (SOLO ADMIN)
// ==========================================
// Listar roles
router.get('/roles', authenticateToken, requireRole('admin'), (req, res, next) =>
  authController.getRoles(req, res, next)
);

// Crear nuevo rol con permisos personalizados
router.post(
  '/roles',
  authenticateToken,
  requireRole('admin'),
  validateBody(createRoleSchema),
  (req, res, next) => authController.createRole(req, res, next)
);

// Modificar rol (nombre, descripción, permisos asociados)
router.put(
  '/roles/:id',
  authenticateToken,
  requireRole('admin'),
  validateParams(uuidV7ParamSchema),
  validateBody(updateRoleSchema),
  (req, res, next) => authController.updateRole(req, res, next)
);

// Eliminar rol
router.delete(
  '/roles/:id',
  authenticateToken,
  requireRole('admin'),
  validateParams(uuidV7ParamSchema),
  (req, res, next) => authController.deleteRole(req, res, next)
);

// ==========================================
// RUTAS DE GESTIÓN DE USUARIOS (SOLO ADMIN)
// ==========================================
// Listar usuarios registrados
router.get('/users', authenticateToken, requireRole('admin'), (req, res, next) =>
  authController.getUsers(req, res, next)
);

// Crear usuario y asignarle un rol
router.post(
  '/users',
  authenticateToken,
  requireRole('admin'),
  validateBody(registerSchema),
  (req, res, next) => authController.createUser(req, res, next)
);

// Modificar usuario (incluyendo reasignación de rol)
router.put(
  '/users/:id',
  authenticateToken,
  requireRole('admin'),
  validateParams(uuidV7ParamSchema),
  validateBody(updateUserSchema),
  (req, res, next) => authController.updateUser(req, res, next)
);

// Reiniciar contraseña de un usuario a su username (Solo Admin)
router.post(
  '/users/:id/reset-password',
  authenticateToken,
  requireRole('admin'),
  validateParams(uuidV7ParamSchema),
  (req, res, next) => authController.resetUserPassword(req, res, next)
);

// Eliminar usuario
router.delete(
  '/users/:id',
  authenticateToken,
  requireRole('admin'),
  validateParams(uuidV7ParamSchema),
  (req, res, next) => authController.deleteUser(req, res, next)
);

export default router;

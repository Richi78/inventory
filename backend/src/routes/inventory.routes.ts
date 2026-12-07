import { Router } from 'express';
import { inventoryController } from '../controllers/inventory.controller.js';
import { authenticateToken, requirePermission } from '../middleware/auth.js';
import { validateBody, validateParams, uuidV7ParamSchema } from '../middleware/validate.js';
import { createItemSchema, updateItemSchema, stockAdjustmentSchema } from '../validators/inventory.validator.js';

const router = Router();

// Todas las rutas de inventario requieren autenticación
router.use(authenticateToken);

// 1. Ver inventario: Requiere permiso 'inventory:view' o 'products:manage' (para seleccionar insumos en recetas)
router.get(
  '/',
  requirePermission('inventory:view', 'products:manage'),
  (req, res, next) => inventoryController.getAll(req, res, next)
);

router.get(
  '/:id',
  requirePermission('inventory:view'),
  validateParams(uuidV7ParamSchema),
  (req, res, next) => inventoryController.getById(req, res, next)
);

// 2. Movimiento de stock (compras / retiros): Requiere permiso 'inventory:adjust'
router.post(
  '/:id/adjust',
  requirePermission('inventory:adjust'),
  validateParams(uuidV7ParamSchema),
  validateBody(stockAdjustmentSchema),
  (req, res, next) => inventoryController.adjustStock(req, res, next)
);

// 3. Crear nuevo insumo: Requiere permiso 'inventory:manage'
router.post(
  '/',
  requirePermission('inventory:manage'),
  validateBody(createItemSchema),
  (req, res, next) => inventoryController.create(req, res, next)
);

// 4. Modificar insumo: Requiere permiso 'inventory:manage'
router.put(
  '/:id',
  requirePermission('inventory:manage'),
  validateParams(uuidV7ParamSchema),
  validateBody(updateItemSchema),
  (req, res, next) => inventoryController.update(req, res, next)
);

// 5. Eliminar insumo: Requiere permiso 'inventory:manage'
router.delete(
  '/:id',
  requirePermission('inventory:manage'),
  validateParams(uuidV7ParamSchema),
  (req, res, next) => inventoryController.delete(req, res, next)
);

export default router;

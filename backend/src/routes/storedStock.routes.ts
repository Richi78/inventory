import { Router } from 'express';
import { productsController } from '../controllers/products.controller.js';
import { authenticateToken, requirePermission } from '../middleware/auth.js';
import { validateBody, validateParams, uuidV7ParamSchema } from '../middleware/validate.js';
import { storedStockAdjustmentSchema } from '../validators/products.validator.js';

const router = Router();

router.use(authenticateToken);

// Listar stock almacenado (productos elaborados): Requiere 'inventory:view', 'products:view' o 'products:manage'
router.get(
  '/',
  requirePermission('inventory:view', 'products:view', 'products:manage'),
  (req, res, next) => productsController.getAllStoredStock(req, res, next)
);

// Ajustar stock almacenado (ingreso manual, merma o corrección): Requiere 'inventory:adjust'
router.post(
  '/:id/adjust',
  requirePermission('inventory:adjust'),
  validateParams(uuidV7ParamSchema),
  validateBody(storedStockAdjustmentSchema),
  (req, res, next) => productsController.adjustStoredStock(req, res, next)
);

export default router;

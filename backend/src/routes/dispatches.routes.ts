import { Router } from 'express';
import { productsController } from '../controllers/products.controller.js';
import { authenticateToken, requirePermission } from '../middleware/auth.js';
import { validateBody, validateParams, uuidV7ParamSchema } from '../middleware/validate.js';
import { calculateDispatchSchema, createDispatchOrderSchema } from '../validators/products.validator.js';

const router = Router();

router.use(authenticateToken);

// Resumen consolidado por día de despachos: Requiere 'dispatch:view'
router.get(
  '/daily',
  requirePermission('dispatch:view'),
  (req, res, next) => productsController.getDailyDispatches(req, res, next)
);

// Reporte consolidado de despachos por rango de fechas: Requiere 'dispatch:view'
router.get(
  '/report',
  requirePermission('dispatch:view'),
  (req, res, next) => productsController.getDispatchReport(req, res, next)
);

// Calcular stock almacenado e insumos necesarios para un despacho: Requiere 'dispatch:view'
router.post(
  '/calculate',
  requirePermission('dispatch:view'),
  validateBody(calculateDispatchSchema),
  (req, res, next) => productsController.calculateDispatchNeeds(req, res, next)
);

// Registrar despacho y descontar stock almacenado e insumos: Requiere 'dispatch:create'
router.post(
  '/',
  requirePermission('dispatch:create'),
  validateBody(createDispatchOrderSchema),
  (req, res, next) => productsController.createDispatch(req, res, next)
);

// Anular despacho y devolver stock almacenado e insumos: Requiere 'dispatch:undo'
router.delete(
  '/:id/undo',
  requirePermission('dispatch:undo'),
  validateParams(uuidV7ParamSchema),
  (req, res, next) => productsController.undoDispatch(req, res, next)
);

export default router;

import { Router } from 'express';
import { productsController } from '../controllers/products.controller.js';
import { authenticateToken, requirePermission } from '../middleware/auth.js';
import { validateBody, validateParams, uuidV7ParamSchema } from '../middleware/validate.js';
import { calculateOrderSchema, createProductionOrderSchema } from '../validators/products.validator.js';

const router = Router();

router.use(authenticateToken);

// Historial de órdenes de producción: Requiere 'orders:view'
router.get(
  '/',
  requirePermission('orders:view'),
  (req, res, next) => productsController.getAllOrders(req, res, next)
);

// Resumen consolidado por día (qué se horneó y qué se consumió) con paginación: Requiere 'orders:view'
router.get(
  '/daily',
  requirePermission('orders:view'),
  (req, res, next) => productsController.getDailySummary(req, res, next)
);

// Reporte de producción y merma por rango de fechas (sin detalle de insumos): Requiere 'production:view'
router.get(
  '/report',
  requirePermission('production:view'),
  (req, res, next) => productsController.getProductionReport(req, res, next)
);

// Calcular insumos necesarios vs disponibles en vivo: Requiere 'orders:view'
router.post(
  '/calculate',
  requirePermission('orders:view'),
  validateBody(calculateOrderSchema),
  (req, res, next) => productsController.calculateNeeds(req, res, next)
);

// Registrar orden y descontar stock del inventario: Requiere 'orders:create'
router.post(
  '/',
  requirePermission('orders:create'),
  validateBody(createProductionOrderSchema),
  (req, res, next) => productsController.createOrder(req, res, next)
);

// Anular orden y devolver los insumos descontados al inventario: Requiere 'orders:undo'
router.delete(
  '/:id/undo',
  requirePermission('orders:undo'),
  validateParams(uuidV7ParamSchema),
  (req, res, next) => productsController.undoOrder(req, res, next)
);

export default router;

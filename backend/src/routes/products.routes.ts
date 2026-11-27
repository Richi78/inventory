import { Router } from 'express';
import { productsController } from '../controllers/products.controller.js';
import { authenticateToken, requirePermission } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { createProductSchema, updateProductSchema } from '../validators/products.validator.js';

const router = Router();

router.use(authenticateToken);

// Ver productos/recetas: Requiere 'products:view'
router.get(
  '/',
  requirePermission('products:view'),
  (req, res, next) => productsController.getAllProducts(req, res, next)
);

router.get(
  '/:id',
  requirePermission('products:view'),
  (req, res, next) => productsController.getProductById(req, res, next)
);

// Crear producto: Requiere 'products:manage'
router.post(
  '/',
  requirePermission('products:manage'),
  validateBody(createProductSchema),
  (req, res, next) => productsController.createProduct(req, res, next)
);

// Actualizar producto: Requiere 'products:manage'
router.put(
  '/:id',
  requirePermission('products:manage'),
  validateBody(updateProductSchema),
  (req, res, next) => productsController.updateProduct(req, res, next)
);

// Eliminar producto: Requiere 'products:manage'
router.delete(
  '/:id',
  requirePermission('products:manage'),
  (req, res, next) => productsController.deleteProduct(req, res, next)
);

export default router;

import { Request, Response, NextFunction } from 'express';
import { productsService } from '../services/products.service.js';

function getParamId(req: Request): string {
  const { id } = req.params;
  return Array.isArray(id) ? id[0] : id;
}

export class ProductsController {
  // --- PRODUCTOS ---

  public async getAllProducts(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const products = await productsService.getAllProducts();
      res.json({
        success: true,
        count: products.length,
        data: products
      });
    } catch (error) {
      next(error);
    }
  }

  public async getProductById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = getParamId(req);
      const product = await productsService.getProductById(id);

      if (!product) {
        res.status(404).json({ success: false, error: `Producto '${id}' no encontrado` });
        return;
      }

      res.json({ success: true, data: product });
    } catch (error) {
      next(error);
    }
  }

  public async createProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const created = await productsService.createProduct(req.body);
      res.status(201).json({
        success: true,
        message: 'Producto creado correctamente',
        data: created
      });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message || 'Error al crear producto' });
    }
  }

  public async updateProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = getParamId(req);
      const updated = await productsService.updateProduct(id, req.body);

      if (!updated) {
        res.status(404).json({ success: false, error: `Producto '${id}' no encontrado` });
        return;
      }

      res.json({
        success: true,
        message: 'Producto actualizado correctamente',
        data: updated
      });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message || 'Error al actualizar producto' });
    }
  }

  public async deleteProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = getParamId(req);
      const deleted = await productsService.deleteProduct(id);

      if (!deleted) {
        res.status(404).json({ success: false, error: `Producto '${id}' no encontrado` });
        return;
      }

      res.json({
        success: true,
        message: `Producto '${id}' eliminado correctamente`
      });
    } catch (error) {
      next(error);
    }
  }

  // --- ORDEN DEL DÍA ---

  public async calculateNeeds(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { items } = req.body;
      const result = await productsService.calculateNeeds(items);
      res.json({
        success: true,
        data: result
      });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message || 'Error en el cálculo de insumos' });
    }
  }

  public async createOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const order = await productsService.createOrder(req.body);
      res.status(201).json({
        success: true,
        message: 'Orden de producción registrada y stock descontado con éxito',
        data: order
      });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message || 'Error al registrar orden' });
    }
  }

  public async getAllOrders(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const orders = await productsService.getAllOrders();
      res.json({
        success: true,
        count: orders.length,
        data: orders
      });
    } catch (error) {
      next(error);
    }
  }

  public async undoOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = getParamId(req);
      const undone = await productsService.undoOrder(id);

      if (!undone) {
        res.status(404).json({ success: false, error: `Orden '${id}' no encontrada` });
        return;
      }

      res.json({
        success: true,
        message: `Orden '${id}' anulada y stock devuelto al inventario exitosamente`
      });
    } catch (error: any) {
      res.status(400).json({ success: false, error: error.message || 'Error al anular orden' });
    }
  }
}

export const productsController = new ProductsController();

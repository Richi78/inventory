import { Request, Response, NextFunction } from 'express';
import { productsService } from '../services/products.service.js';
import { handleControllerError } from '../utils/AppError.js';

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
    } catch (error: unknown) {
      handleControllerError(error, res, next, 'Error al crear producto');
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
    } catch (error: unknown) {
      handleControllerError(error, res, next, 'Error al actualizar producto');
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
    } catch (error: unknown) {
      handleControllerError(error, res, next, 'Error al eliminar producto');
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
    } catch (error: unknown) {
      handleControllerError(error, res, next, 'Error en el cálculo de insumos');
    }
  }

  public async createOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const payload = {
        ...req.body,
        createdById: req.user?.id,
        createdByName: req.user?.name
      };
      const canDispatch =
        req.user?.role === 'admin' ||
        Boolean(req.user?.permissions?.includes('dispatch:create'));
      const order = await productsService.createOrder(payload, { canDispatch });
      res.status(201).json({
        success: true,
        message: 'Orden de producción registrada y stock actualizado con éxito',
        data: order
      });
    } catch (error: unknown) {
      handleControllerError(error, res, next, 'Error al registrar orden');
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

  public async getDailySummary(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const page = req.query.page ? Math.max(1, parseInt(String(req.query.page), 10) || 1) : 1;
      const limit = req.query.limit ? Math.min(50, Math.max(1, parseInt(String(req.query.limit), 10) || 5)) : 5;
      const date = req.query.date ? String(req.query.date).trim() : undefined;
      const fromDate = req.query.fromDate ? String(req.query.fromDate).trim() : undefined;
      const toDate = req.query.toDate ? String(req.query.toDate).trim() : undefined;
      const outcome = req.query.outcome ? String(req.query.outcome).trim() : undefined;

      const result = await productsService.getDailyOrdersSummary({
        page,
        limit,
        date,
        fromDate,
        toDate,
        outcome
      });

      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  public async getProductionReport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const fromDate = req.query.fromDate ? String(req.query.fromDate).trim() : undefined;
      const toDate = req.query.toDate ? String(req.query.toDate).trim() : undefined;
      const outcome = req.query.outcome ? String(req.query.outcome).trim() : undefined;

      const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (fromDate && !dateRegex.test(fromDate)) {
        res.status(400).json({ success: false, error: 'La fecha de inicio debe tener formato YYYY-MM-DD' });
        return;
      }
      if (toDate && !dateRegex.test(toDate)) {
        res.status(400).json({ success: false, error: 'La fecha de fin debe tener formato YYYY-MM-DD' });
        return;
      }
      if (fromDate && toDate && fromDate > toDate) {
        res.status(400).json({ success: false, error: 'La fecha de inicio no puede ser posterior a la fecha de fin' });
        return;
      }

      const result = await productsService.getProductionReport({
        fromDate,
        toDate,
        outcome
      });

      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  public async undoOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = getParamId(req);
      const canUndoDispatch =
        req.user?.role === 'admin' ||
        Boolean(req.user?.permissions?.includes('dispatch:undo'));
      const undone = await productsService.undoOrder(id, { canUndoDispatch });

      if (!undone) {
        res.status(404).json({ success: false, error: `Orden '${id}' no encontrada` });
        return;
      }

      res.json({
        success: true,
        message: `Orden '${id}' anulada y stock devuelto al inventario exitosamente`
      });
    } catch (error: unknown) {
      handleControllerError(error, res, next, 'Error al anular orden');
    }
  }

  // --- DESPACHOS ---

  public async calculateDispatchNeeds(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { items } = req.body;
      const result = await productsService.calculateDispatchNeeds(items);
      res.json({
        success: true,
        data: result
      });
    } catch (error: unknown) {
      handleControllerError(error, res, next, 'Error en el cálculo de despacho');
    }
  }

  public async createDispatch(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const payload = {
        ...req.body,
        createdById: req.user?.id,
        createdByName: req.user?.name
      };
      const dispatch = await productsService.createDispatch(payload);
      res.status(201).json({
        success: true,
        message: 'Despacho registrado y stock actualizado con éxito',
        data: dispatch
      });
    } catch (error: unknown) {
      handleControllerError(error, res, next, 'Error al registrar despacho');
    }
  }

  public async getDailyDispatches(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const page = req.query.page ? Math.max(1, parseInt(String(req.query.page), 10) || 1) : 1;
      const limit = req.query.limit ? Math.min(50, Math.max(1, parseInt(String(req.query.limit), 10) || 5)) : 5;
      const date = req.query.date ? String(req.query.date).trim() : undefined;
      const fromDate = req.query.fromDate ? String(req.query.fromDate).trim() : undefined;
      const toDate = req.query.toDate ? String(req.query.toDate).trim() : undefined;

      const result = await productsService.getDailyDispatchesSummary({
        page,
        limit,
        date,
        fromDate,
        toDate
      });

      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      next(error);
    }
  }

  public async undoDispatch(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = getParamId(req);
      const undone = await productsService.undoDispatch(id);

      if (!undone) {
        res.status(404).json({ success: false, error: `Despacho '${id}' no encontrado` });
        return;
      }

      res.json({
        success: true,
        message: `Despacho '${id}' anulado y stock devuelto exitosamente`
      });
    } catch (error: unknown) {
      handleControllerError(error, res, next, 'Error al anular despacho');
    }
  }

  public async getDispatchReport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const fromDate = req.query.fromDate ? String(req.query.fromDate).trim() : undefined;
      const toDate = req.query.toDate ? String(req.query.toDate).trim() : undefined;

      const datePattern = /^\d{4}-\d{2}-\d{2}$/;
      if (fromDate && !datePattern.test(fromDate)) {
        res.status(400).json({ success: false, error: 'fromDate debe tener formato YYYY-MM-DD' });
        return;
      }
      if (toDate && !datePattern.test(toDate)) {
        res.status(400).json({ success: false, error: 'toDate debe tener formato YYYY-MM-DD' });
        return;
      }
      if (fromDate && toDate && fromDate > toDate) {
        res.status(400).json({ success: false, error: 'fromDate no puede ser mayor que toDate' });
        return;
      }

      const report = await productsService.getDispatchReport({ fromDate, toDate });
      res.json({
        success: true,
        data: report
      });
    } catch (error) {
      next(error);
    }
  }

  // --- STOCK ALMACENADO ---

  public async getAllStoredStock(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const list = await productsService.getAllStoredStock();
      res.json({
        success: true,
        count: list.length,
        data: list
      });
    } catch (error) {
      next(error);
    }
  }

  public async adjustStoredStock(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = getParamId(req);
      const updated = await productsService.adjustStoredStock(id, req.body);

      if (!updated) {
        res.status(404).json({ success: false, error: `Registro de stock almacenado '${id}' no encontrado` });
        return;
      }

      res.json({
        success: true,
        message: 'Stock almacenado actualizado correctamente',
        data: updated
      });
    } catch (error: unknown) {
      handleControllerError(error, res, next, 'Error al ajustar stock almacenado');
    }
  }
}

export const productsController = new ProductsController();

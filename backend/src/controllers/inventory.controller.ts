import { Request, Response, NextFunction } from 'express';
import { inventoryService } from '../services/inventory.service.js';
import { CreateItemDTO, UpdateItemDTO, StockAdjustmentDTO, InventoryCategory } from '../types/inventory.js';

const VALID_CATEGORIES: InventoryCategory[] = ['Ingrediente', 'Material', 'Limpieza', 'Otros'];

function getParamId(req: Request): string {
  const { id } = req.params;
  return Array.isArray(id) ? id[0] : id;
}

export class InventoryController {
  public async getAll(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { search, category, status } = req.query;
      const items = await inventoryService.getAll({
        search: typeof search === 'string' ? search : undefined,
        category: typeof category === 'string' ? category : undefined,
        status: typeof status === 'string' ? status : undefined
      });

      res.json({
        success: true,
        count: items.length,
        data: items
      });
    } catch (error) {
      next(error);
    }
  }

  public async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = getParamId(req);
      const item = await inventoryService.getById(id);

      if (!item) {
        res.status(404).json({
          success: false,
          error: `Ítem con id '${id}' no encontrado`
        });
        return;
      }

      res.json({
        success: true,
        data: item
      });
    } catch (error) {
      next(error);
    }
  }

  public async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { name, category, quantity, unit, minThreshold, maxThreshold } = req.body;

      if (!name || typeof name !== 'string' || !name.trim()) {
        res.status(400).json({
          success: false,
          error: 'El campo "name" es obligatorio y debe ser un texto no vacío'
        });
        return;
      }

      if (!category || !VALID_CATEGORIES.includes(category)) {
        res.status(400).json({
          success: false,
          error: `El campo "category" debe ser uno de: ${VALID_CATEGORIES.join(', ')}`
        });
        return;
      }

      if (!unit || typeof unit !== 'string' || !unit.trim()) {
        res.status(400).json({
          success: false,
          error: 'El campo "unit" es obligatorio (ej. g, mL, u., m)'
        });
        return;
      }

      const dto: CreateItemDTO = {
        name,
        category,
        quantity: typeof quantity === 'number' ? quantity : 0,
        unit,
        minThreshold: typeof minThreshold === 'number' ? minThreshold : 0,
        maxThreshold: typeof maxThreshold === 'number' ? maxThreshold : 0
      };

      const newItem = await inventoryService.create(dto);
      res.status(201).json({
        success: true,
        data: newItem
      });
    } catch (error) {
      next(error);
    }
  }

  public async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = getParamId(req);
      const { name, category, quantity, unit, minThreshold, maxThreshold } = req.body;

      if (category !== undefined && !VALID_CATEGORIES.includes(category)) {
        res.status(400).json({
          success: false,
          error: `El campo "category" debe ser uno de: ${VALID_CATEGORIES.join(', ')}`
        });
        return;
      }

      const dto: UpdateItemDTO = {
        name: typeof name === 'string' ? name : undefined,
        category: category as InventoryCategory | undefined,
        quantity: typeof quantity === 'number' ? quantity : undefined,
        unit: typeof unit === 'string' ? unit : undefined,
        minThreshold: typeof minThreshold === 'number' ? minThreshold : undefined,
        maxThreshold: typeof maxThreshold === 'number' ? maxThreshold : undefined
      };

      const updated = await inventoryService.update(id, dto);

      if (!updated) {
        res.status(404).json({
          success: false,
          error: `Ítem con id '${id}' no encontrado`
        });
        return;
      }

      res.json({
        success: true,
        data: updated
      });
    } catch (error) {
      next(error);
    }
  }

  public async adjustStock(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = getParamId(req);
      const { type, amount, reason } = req.body;

      if (!['in', 'out', 'set'].includes(type)) {
        res.status(400).json({
          success: false,
          error: 'El campo "type" debe ser "in" (ingreso/compra), "out" (retiro/uso) o "set" (ajuste)'
        });
        return;
      }

      if (typeof amount !== 'number' || amount < 0) {
        res.status(400).json({
          success: false,
          error: 'El campo "amount" debe ser un número mayor o igual a 0'
        });
        return;
      }

      const dto: StockAdjustmentDTO = { type, amount, reason };
      const updated = await inventoryService.adjustStock(id, dto);

      if (!updated) {
        res.status(404).json({
          success: false,
          error: `Ítem con id '${id}' no encontrado`
        });
        return;
      }

      res.json({
        success: true,
        message: `Stock actualizado con éxito (${type}: ${amount})`,
        data: updated
      });
    } catch (error) {
      next(error);
    }
  }

  public async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = getParamId(req);
      const deleted = await inventoryService.delete(id);

      if (!deleted) {
        res.status(404).json({
          success: false,
          error: `Ítem con id '${id}' no encontrado`
        });
        return;
      }

      res.json({
        success: true,
        message: `Ítem '${id}' eliminado correctamente`
      });
    } catch (error) {
      next(error);
    }
  }
}

export const inventoryController = new InventoryController();

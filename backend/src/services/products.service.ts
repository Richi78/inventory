import {
  ProductDetail,
  CreateProductDTO,
  UpdateProductDTO,
  CreateProductionOrderDTO,
  OrderCalculationResult,
  InventoryRequirement,
  ProductionOrderDetail
} from '../types/products.js';
import { seedProducts, SeedProduct } from '../data/seedProducts.js';
import { inventoryService } from './inventory.service.js';
import { getPrisma } from '../db/index.js';

class ProductsService {
  private memoryProducts: Map<string, SeedProduct> = new Map();
  private memoryOrders: Map<string, ProductionOrderDetail> = new Map();

  constructor() {
    for (const p of seedProducts) {
      this.memoryProducts.set(p.id, { ...p });
    }
  }

  // --------------------------------------------------------------------------
  // PRODUCTOS (RECETAS)
  // --------------------------------------------------------------------------

  public async getAllProducts(): Promise<ProductDetail[]> {
    const prisma = getPrisma();

    if (prisma) {
      const prods = await prisma.product.findMany({
        include: {
          ingredients: {
            include: {
              item: true
            }
          }
        },
        orderBy: { name: 'asc' }
      });

      return prods.map(p => ({
        id: p.id,
        name: p.name,
        yieldQuantity: p.yieldQuantity,
        yieldUnit: p.yieldUnit,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
        ingredients: p.ingredients.map(ing => ({
          id: ing.id,
          itemId: ing.itemId,
          itemName: ing.item.name,
          itemUnit: ing.item.unit,
          quantity: ing.quantity
        }))
      }));
    }

    // Fallback en memoria
    const items = await inventoryService.getAll();
    const itemMap = new Map(items.map(i => [i.id, i]));

    return Array.from(this.memoryProducts.values()).map(p => ({
      id: p.id,
      name: p.name,
      yieldQuantity: p.yieldQuantity,
      yieldUnit: p.yieldUnit,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ingredients: p.ingredients.map((ing, idx) => {
        const it = itemMap.get(ing.itemId);
        return {
          id: `ing-${p.id}-${idx}`,
          itemId: ing.itemId,
          itemName: it?.name || '(Insumo no encontrado)',
          itemUnit: it?.unit || '',
          quantity: ing.quantity
        };
      })
    }));
  }

  public async getProductById(id: string): Promise<ProductDetail | undefined> {
    const all = await this.getAllProducts();
    return all.find(p => p.id === id);
  }

  public async createProduct(dto: CreateProductDTO): Promise<ProductDetail> {
    const prisma = getPrisma();

    if (prisma) {
      const created = await prisma.product.create({
        data: {
          name: dto.name.trim(),
          yieldQuantity: dto.yieldQuantity,
          yieldUnit: dto.yieldUnit.trim(),
          ingredients: {
            create: dto.ingredients.map(ing => ({
              itemId: ing.itemId,
              quantity: ing.quantity
            }))
          }
        },
        include: {
          ingredients: {
            include: { item: true }
          }
        }
      });

      return {
        id: created.id,
        name: created.name,
        yieldQuantity: created.yieldQuantity,
        yieldUnit: created.yieldUnit,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
        ingredients: created.ingredients.map(ing => ({
          id: ing.id,
          itemId: ing.itemId,
          itemName: ing.item.name,
          itemUnit: ing.item.unit,
          quantity: ing.quantity
        }))
      };
    }

    // Fallback en memoria
    const id = `prod-${Date.now()}`;
    const newProd: SeedProduct = {
      id,
      name: dto.name.trim(),
      yieldQuantity: dto.yieldQuantity,
      yieldUnit: dto.yieldUnit.trim(),
      ingredients: dto.ingredients.map(i => ({ ...i }))
    };

    this.memoryProducts.set(id, newProd);
    const detail = await this.getProductById(id);
    return detail!;
  }

  public async updateProduct(id: string, dto: UpdateProductDTO): Promise<ProductDetail | undefined> {
    const prisma = getPrisma();

    if (prisma) {
      const updateData: any = {};
      if (dto.name !== undefined) updateData.name = dto.name.trim();
      if (dto.yieldQuantity !== undefined) updateData.yieldQuantity = dto.yieldQuantity;
      if (dto.yieldUnit !== undefined) updateData.yieldUnit = dto.yieldUnit.trim();

      if (dto.ingredients) {
        // Reemplazar ingredientes
        await prisma.productIngredient.deleteMany({ where: { productId: id } });
        updateData.ingredients = {
          create: dto.ingredients.map(ing => ({
            itemId: ing.itemId,
            quantity: ing.quantity
          }))
        };
      }

      try {
        await prisma.product.update({
          where: { id },
          data: updateData
        });
        return this.getProductById(id);
      } catch {
        return undefined;
      }
    }

    // Fallback en memoria
    const existing = this.memoryProducts.get(id);
    if (!existing) return undefined;

    if (dto.name !== undefined) existing.name = dto.name.trim();
    if (dto.yieldQuantity !== undefined) existing.yieldQuantity = dto.yieldQuantity;
    if (dto.yieldUnit !== undefined) existing.yieldUnit = dto.yieldUnit.trim();
    if (dto.ingredients !== undefined) existing.ingredients = dto.ingredients.map(i => ({ ...i }));

    this.memoryProducts.set(id, existing);
    return this.getProductById(id);
  }

  public async deleteProduct(id: string): Promise<boolean> {
    const prisma = getPrisma();

    if (prisma) {
      try {
        await prisma.product.delete({ where: { id } });
        return true;
      } catch {
        return false;
      }
    }

    return this.memoryProducts.delete(id);
  }

  // --------------------------------------------------------------------------
  // ORDEN DEL DÍA / PRODUCCIÓN
  // --------------------------------------------------------------------------

  public async calculateNeeds(
    items: Array<{ productId: string; recipesCount: number }>
  ): Promise<OrderCalculationResult> {
    const products = await this.getAllProducts();
    const prodMap = new Map(products.map(p => [p.id, p]));

    const neededMap = new Map<string, number>();

    for (const line of items) {
      if (line.recipesCount <= 0) continue;
      const product = prodMap.get(line.productId);
      if (!product) continue;

      for (const ing of product.ingredients) {
        const currentNeeded = neededMap.get(ing.itemId) || 0;
        neededMap.set(ing.itemId, currentNeeded + ing.quantity * line.recipesCount);
      }
    }

    const inventory = await inventoryService.getAll();
    const inventoryMap = new Map(inventory.map(i => [i.id, i]));

    const requirements: InventoryRequirement[] = [];
    let shortageCount = 0;

    for (const [itemId, needed] of neededMap.entries()) {
      const it = inventoryMap.get(itemId);
      const available = it ? it.quantity : 0;
      const remaining = Math.max(0, available - needed);
      const isShort = needed > available;
      const shortage = isShort ? needed - available : 0;

      if (isShort) shortageCount++;

      requirements.push({
        itemId,
        itemName: it?.name || '(Insumo no encontrado)',
        itemUnit: it?.unit || '',
        needed: Math.round(needed * 100) / 100,
        available: Math.round(available * 100) / 100,
        remaining: Math.round(remaining * 100) / 100,
        shortage: Math.round(shortage * 100) / 100,
        isShort
      });
    }

    requirements.sort((a, b) => a.itemName.localeCompare(b.itemName));

    return {
      requirements,
      hasShortage: shortageCount > 0,
      shortageCount
    };
  }

  public async createOrder(dto: CreateProductionOrderDTO): Promise<ProductionOrderDetail> {
    const calc = await this.calculateNeeds(dto.items);

    if (calc.hasShortage && !dto.force) {
      throw new Error(
        `Faltan ${calc.shortageCount} insumo(s) en inventario para completar la orden. Marca 'Registrar de todos modos' si deseas continuar.`
      );
    }

    const products = await this.getAllProducts();
    const prodMap = new Map(products.map(p => [p.id, p]));
    const prisma = getPrisma();

    if (prisma) {
      // Transacción atómica en PostgreSQL
      const createdOrder = await prisma.$transaction(async tx => {
        // 1. Crear Orden de Producción
        const order = await tx.productionOrder.create({
          data: {
            date: dto.date,
            notes: dto.notes || null,
            items: {
              create: dto.items.map(i => ({
                productId: i.productId,
                recipesCount: i.recipesCount
              }))
            }
          }
        });

        // 2. Descontar inventario y registrar consumos
        for (const req of calc.requirements) {
          const discount = Math.min(req.available, req.needed);
          const newQty = Math.max(0, req.available - req.needed);

          // Actualizar stock del item
          await tx.item.update({
            where: { id: req.itemId },
            data: { quantity: newQty }
          });

          // Registrar movimiento de auditoría
          await tx.stockMovement.create({
            data: {
              itemId: req.itemId,
              type: 'out',
              amount: discount,
              previousQuantity: req.available,
              newQuantity: newQty,
              reason: `Orden de producción (${dto.date})`
            }
          });

          // Guardar registro de consumo para permitir anulación futura
          await tx.productionOrderConsumption.create({
            data: {
              orderId: order.id,
              itemId: req.itemId,
              quantity: discount
            }
          });
        }

        return order;
      });

      return (await this.getOrderById(createdOrder.id))!;
    }

    // Fallback en memoria
    const orderId = `ord-${Date.now()}`;
    const consumptions: ProductionOrderDetail['consumptions'] = [];

    for (const req of calc.requirements) {
      const discount = Math.min(req.available, req.needed);
      await inventoryService.adjustStock(req.itemId, {
        type: 'out',
        amount: req.needed,
        reason: `Orden de producción (${dto.date})`
      });

      consumptions.push({
        itemId: req.itemId,
        itemName: req.itemName,
        itemUnit: req.itemUnit,
        quantity: discount
      });
    }

    const orderDetail: ProductionOrderDetail = {
      id: orderId,
      date: dto.date,
      notes: dto.notes,
      createdAt: new Date().toISOString(),
      items: dto.items.map(itemLine => {
        const p = prodMap.get(itemLine.productId);
        return {
          productId: itemLine.productId,
          productName: p?.name || '(Producto eliminado)',
          recipesCount: itemLine.recipesCount,
          yieldTotal: (p?.yieldQuantity || 0) * itemLine.recipesCount,
          yieldUnit: p?.yieldUnit || 'unidades'
        };
      }),
      consumptions
    };

    this.memoryOrders.set(orderId, orderDetail);
    return orderDetail;
  }

  public async getAllOrders(): Promise<ProductionOrderDetail[]> {
    const prisma = getPrisma();

    if (prisma) {
      const orders = await prisma.productionOrder.findMany({
        include: {
          items: {
            include: { product: true }
          },
          consumptions: {
            include: { item: true }
          }
        },
        orderBy: { date: 'desc' }
      });

      return orders.map(o => ({
        id: o.id,
        date: o.date,
        notes: o.notes || undefined,
        createdAt: o.createdAt.toISOString(),
        items: o.items.map(it => ({
          productId: it.productId,
          productName: it.product.name,
          recipesCount: it.recipesCount,
          yieldTotal: it.product.yieldQuantity * it.recipesCount,
          yieldUnit: it.product.yieldUnit
        })),
        consumptions: o.consumptions.map(c => ({
          itemId: c.itemId,
          itemName: c.item.name,
          itemUnit: c.item.unit,
          quantity: c.quantity
        }))
      }));
    }

    return Array.from(this.memoryOrders.values()).sort((a, b) => b.date.localeCompare(a.date));
  }

  public async getOrderById(id: string): Promise<ProductionOrderDetail | undefined> {
    const orders = await this.getAllOrders();
    return orders.find(o => o.id === id);
  }

  public async undoOrder(orderId: string): Promise<boolean> {
    const prisma = getPrisma();

    if (prisma) {
      const order = await prisma.productionOrder.findUnique({
        where: { id: orderId },
        include: {
          consumptions: true
        }
      });

      if (!order) return false;

      // Devolver los insumos al inventario dentro de una transacción
      await prisma.$transaction(async tx => {
        for (const c of order.consumptions) {
          const item = await tx.item.findUnique({ where: { id: c.itemId } });
          if (item) {
            const restoredQty = item.quantity + c.quantity;
            await tx.item.update({
              where: { id: c.itemId },
              data: { quantity: restoredQty }
            });

            await tx.stockMovement.create({
              data: {
                itemId: c.itemId,
                type: 'in',
                amount: c.quantity,
                previousQuantity: item.quantity,
                newQuantity: restoredQty,
                reason: `Anulación de orden (${order.date})`
              }
            });
          }
        }

        // Eliminar orden (consumptions e items se eliminan por cascade)
        await tx.productionOrder.delete({
          where: { id: orderId }
        });
      });

      return true;
    }

    // Fallback en memoria
    const order = this.memoryOrders.get(orderId);
    if (!order) return false;

    for (const c of order.consumptions) {
      await inventoryService.adjustStock(c.itemId, {
        type: 'in',
        amount: c.quantity,
        reason: `Anulación de orden (${order.date})`
      });
    }

    return this.memoryOrders.delete(orderId);
  }
}

export const productsService = new ProductsService();

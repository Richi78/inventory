import {
  ProductType,
  IngredientSource,
  StoredStockDetail,
  StoredStockAdjustmentDTO,
  ProductDetail,
  CreateProductDTO,
  UpdateProductDTO,
  CreateProductionOrderDTO,
  OrderCalculationResult,
  InventoryRequirement,
  ProductionOrderDetail,
  DailyOrderSummary,
  PaginatedDailyOrdersResult,
  ProductionReportResult,
  ProductionReportProductRow,
  ProductionReportUnitTotal,
  ProductionReportBatch,
  CreateDispatchOrderDTO,
  DispatchOrderDetail,
  DailyDispatchSummary,
  PaginatedDailyDispatchesResult
} from '../types/products.js';
import { seedProducts, SeedProduct } from '../data/seedProducts.js';
import { inventoryService } from './inventory.service.js';
import { getPrisma } from '../db/index.js';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

interface MemoryProduct extends Omit<SeedProduct, 'storedStockId'> {
  type: ProductType;
  sellableDirectly: boolean;
  storedStockId: string | null;
}

class ProductsService {
  private memoryProducts: Map<string, MemoryProduct> = new Map();
  private memoryStoredStock: Map<string, StoredStockDetail> = new Map();
  private memoryOrders: Map<string, ProductionOrderDetail> = new Map();
  private memoryDispatches: Map<string, DispatchOrderDetail> = new Map();

  constructor() {
    const now = new Date().toISOString();
    for (const p of seedProducts) {
      const stockId = p.storedStockId ?? null;
      this.memoryProducts.set(p.id, {
        ...p,
        type: p.type,
        sellableDirectly: p.sellableDirectly,
        storedStockId: stockId
      });

      if (p.type === 'base' && stockId) {
        this.memoryStoredStock.set(stockId, {
          id: stockId,
          productId: p.id,
          productName: p.name,
          sellableDirectly: p.sellableDirectly,
          quantity: 0,
          unit: p.yieldUnit,
          createdAt: now,
          updatedAt: now
        });
      }
    }
  }

  private validateNoCircularIngredients(
    allProducts: Array<{
      id: string;
      storedStockId?: string | null;
      ingredients: Array<{ storedStockId?: string }>;
    }>,
    targetStoredStockId: string | null | undefined,
    ingredientStoredStockIds: Array<string | undefined>
  ): void {
    if (!targetStoredStockId) return;

    const stockToProduct = new Map<
      string,
      { id: string; ingredients: Array<{ storedStockId?: string }> }
    >();
    for (const prod of allProducts) {
      if (prod.storedStockId) {
        stockToProduct.set(prod.storedStockId, prod);
      }
    }

    const visited = new Set<string>();
    const stack = ingredientStoredStockIds.filter((id): id is string => Boolean(id));

    while (stack.length > 0) {
      const ssId = stack.pop()!;
      if (ssId === targetStoredStockId) {
        throw new Error(
          'Dependencia circular detectada: una receta no puede usarse a sí misma como ingrediente.'
        );
      }
      if (visited.has(ssId)) continue;
      visited.add(ssId);

      const upstreamProduct = stockToProduct.get(ssId);
      if (upstreamProduct) {
        for (const ing of upstreamProduct.ingredients) {
          if (ing.storedStockId) {
            stack.push(ing.storedStockId);
          }
        }
      }
    }
  }

  private async ensureStoredStockPrisma(
    tx: any,
    product: { id: string; name: string; yieldUnit: string; storedStockId?: string | null }
  ): Promise<string> {
    if (product.storedStockId) {
      const existing = await tx.storedStock.findUnique({ where: { id: product.storedStockId } });
      if (existing) {
        return existing.id;
      }
    }

    const byProduct = await tx.storedStock.findUnique({ where: { productId: product.id } });
    if (byProduct) {
      return byProduct.id;
    }

    const created = await tx.storedStock.create({
      data: {
        productId: product.id,
        quantity: 0,
        unit: product.yieldUnit
      }
    });

    return created.id;
  }

  // --------------------------------------------------------------------------
  // STOCK ALMACENADO (PRODUCTOS ELABORADOS)
  // --------------------------------------------------------------------------

  public async getAllStoredStock(): Promise<StoredStockDetail[]> {
    const prisma = getPrisma();

    if (prisma) {
      const rows = await prisma.storedStock.findMany({
        include: {
          product: {
            select: { id: true, name: true, sellableDirectly: true }
          }
        },
        orderBy: {
          product: { name: 'asc' }
        }
      });

      return rows.map(r => ({
        id: r.id,
        productId: r.productId,
        productName: r.product.name,
        sellableDirectly: Boolean(r.product.sellableDirectly),
        quantity: round2(r.quantity),
        unit: r.unit,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString()
      }));
    }

    return Array.from(this.memoryStoredStock.values()).sort((a, b) =>
      a.productName.localeCompare(b.productName, 'es')
    );
  }

  public async adjustStoredStock(
    id: string,
    dto: StoredStockAdjustmentDTO
  ): Promise<StoredStockDetail | undefined> {
    const prisma = getPrisma();

    if (prisma) {
      const existing = await prisma.storedStock.findUnique({
        where: { id },
        include: {
          product: { select: { id: true, name: true, sellableDirectly: true } }
        }
      });
      if (!existing) return undefined;

      const prevQty = round2(existing.quantity);
      let nextQty = prevQty;
      if (dto.type === 'in') {
        nextQty = round2(prevQty + dto.amount);
      } else if (dto.type === 'out') {
        nextQty = round2(Math.max(0, prevQty - dto.amount));
      } else {
        nextQty = round2(Math.max(0, dto.amount));
      }

      const updated = await prisma.$transaction(async tx => {
        const saved = await tx.storedStock.update({
          where: { id },
          data: { quantity: nextQty },
          include: {
            product: { select: { id: true, name: true, sellableDirectly: true } }
          }
        });

        await tx.storedStockMovement.create({
          data: {
            storedStockId: id,
            type: dto.type,
            amount: round2(dto.amount),
            previousQuantity: prevQty,
            newQuantity: nextQty,
            reason: dto.reason || (dto.type === 'out' ? 'Merma / Retiro manual' : 'Ajuste manual')
          }
        });

        return saved;
      });

      return {
        id: updated.id,
        productId: updated.productId,
        productName: updated.product.name,
        sellableDirectly: Boolean(updated.product.sellableDirectly),
        quantity: round2(updated.quantity),
        unit: updated.unit,
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString()
      };
    }

    const mem = this.memoryStoredStock.get(id);
    if (!mem) return undefined;

    const prevQty = round2(mem.quantity);
    if (dto.type === 'in') {
      mem.quantity = round2(prevQty + dto.amount);
    } else if (dto.type === 'out') {
      mem.quantity = round2(Math.max(0, prevQty - dto.amount));
    } else {
      mem.quantity = round2(Math.max(0, dto.amount));
    }
    mem.updatedAt = new Date().toISOString();
    this.memoryStoredStock.set(id, mem);
    return { ...mem };
  }

  // --------------------------------------------------------------------------
  // PRODUCTOS (RECETAS)
  // --------------------------------------------------------------------------

  private mapPrismaProduct(p: any): ProductDetail {
    return {
      id: p.id,
      name: p.name,
      type: (p.type === 'dispatch' ? 'dispatch' : 'base') as ProductType,
      sellableDirectly: p.type === 'dispatch' ? false : Boolean(p.sellableDirectly),
      storedStockId: p.storedStock?.id ?? null,
      storedStock: p.storedStock ? round2(p.storedStock.quantity) : undefined,
      yieldQuantity: p.yieldQuantity,
      yieldUnit: p.yieldUnit,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
      ingredients: p.ingredients.map((ing: any) => {
        if (ing.storedStock) {
          return {
            id: ing.id,
            source: 'stored_stock' as IngredientSource,
            storedStockId: ing.storedStockId,
            itemName: ing.storedStock.product?.name || '(Elaborado no encontrado)',
            itemUnit: ing.storedStock.unit,
            itemCategory: 'Elaborado',
            quantity: ing.quantity
          };
        }
        return {
          id: ing.id,
          source: 'item' as IngredientSource,
          itemId: ing.itemId,
          itemName: ing.item?.name || '(Insumo no encontrado)',
          itemUnit: ing.item?.unit || '',
          itemCategory: ing.item?.category,
          quantity: ing.quantity
        };
      })
    };
  }

  public async getAllProducts(): Promise<ProductDetail[]> {
    const prisma = getPrisma();

    if (prisma) {
      const prods = await prisma.product.findMany({
        include: {
          storedStock: true,
          ingredients: {
            include: {
              item: true,
              storedStock: {
                include: { product: { select: { name: true } } }
              }
            }
          }
        },
        orderBy: { name: 'asc' }
      });

      return prods.map(p => this.mapPrismaProduct(p));
    }

    // Fallback en memoria
    const items = await inventoryService.getAll();
    const itemMap = new Map(items.map(i => [i.id, i]));

    return Array.from(this.memoryProducts.values()).map(p => {
      const ss = p.storedStockId ? this.memoryStoredStock.get(p.storedStockId) : undefined;
      return {
        id: p.id,
        name: p.name,
        type: p.type,
        sellableDirectly: p.type === 'dispatch' ? false : p.sellableDirectly,
        storedStockId: p.storedStockId,
        storedStock: ss ? round2(ss.quantity) : undefined,
        yieldQuantity: p.yieldQuantity,
        yieldUnit: p.yieldUnit,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        ingredients: p.ingredients.map((ing, idx) => {
          if (ing.storedStockId) {
            const stored = this.memoryStoredStock.get(ing.storedStockId);
            return {
              id: `ing-${p.id}-${idx}`,
              source: 'stored_stock' as IngredientSource,
              storedStockId: ing.storedStockId,
              itemName: stored?.productName || '(Elaborado no encontrado)',
              itemUnit: stored?.unit || '',
              itemCategory: 'Elaborado',
              quantity: ing.quantity
            };
          }
          const it = ing.itemId ? itemMap.get(ing.itemId) : undefined;
          return {
            id: `ing-${p.id}-${idx}`,
            source: 'item' as IngredientSource,
            itemId: ing.itemId,
            itemName: it?.name || '(Insumo no encontrado)',
            itemUnit: it?.unit || '',
            itemCategory: it?.category,
            quantity: ing.quantity
          };
        })
      };
    });
  }

  public async getProductById(id: string): Promise<ProductDetail | undefined> {
    const all = await this.getAllProducts();
    return all.find(p => p.id === id);
  }

  public async createProduct(dto: CreateProductDTO): Promise<ProductDetail> {
    const prisma = getPrisma();
    const type: ProductType = dto.type === 'dispatch' ? 'dispatch' : 'base';
    const sellableDirectly = type === 'base' ? dto.sellableDirectly ?? true : false;

    if (prisma) {
      const created = await prisma.$transaction(async tx => {
        const prod = await tx.product.create({
          data: {
            name: dto.name.trim(),
            type,
            sellableDirectly,
            yieldQuantity: dto.yieldQuantity,
            yieldUnit: dto.yieldUnit.trim(),
            ingredients: {
              create: dto.ingredients.map(ing => ({
                itemId: ing.itemId ?? null,
                storedStockId: ing.storedStockId ?? null,
                quantity: ing.quantity
              }))
            }
          }
        });

        if (type === 'base') {
          await tx.storedStock.create({
            data: {
              productId: prod.id,
              quantity: 0,
              unit: dto.yieldUnit.trim()
            }
          });
        }

        return tx.product.findUnique({
          where: { id: prod.id },
          include: {
            storedStock: true,
            ingredients: {
              include: {
                item: true,
                storedStock: {
                  include: { product: { select: { name: true } } }
                }
              }
            }
          }
        });
      });

      return this.mapPrismaProduct(created);
    }

    // Fallback en memoria
    const id = `prod-${Date.now()}`;
    let storedStockId: string | null = null;
    if (type === 'base') {
      storedStockId = `ss-${Date.now()}`;
      const now = new Date().toISOString();
      this.memoryStoredStock.set(storedStockId, {
        id: storedStockId,
        productId: id,
        productName: dto.name.trim(),
        sellableDirectly,
        quantity: 0,
        unit: dto.yieldUnit.trim(),
        createdAt: now,
        updatedAt: now
      });
    }

    const newProd: MemoryProduct = {
      id,
      name: dto.name.trim(),
      type,
      sellableDirectly,
      storedStockId,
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
      const allProducts = await this.getAllProducts();
      const existing = allProducts.find(p => p.id === id);
      if (!existing) return undefined;

      const nextType: ProductType = dto.type ?? existing.type;
      const nextSellableDirectly =
        nextType === 'dispatch' ? false : dto.sellableDirectly ?? existing.sellableDirectly;

      if (dto.ingredients) {
        this.validateNoCircularIngredients(
          allProducts,
          nextType === 'base' ? existing.storedStockId : null,
          dto.ingredients.map(i => i.storedStockId)
        );
      }

      await prisma.$transaction(async tx => {
        const updateData: any = {
          type: nextType,
          sellableDirectly: nextSellableDirectly
        };
        if (dto.name !== undefined) updateData.name = dto.name.trim();
        if (dto.yieldQuantity !== undefined) updateData.yieldQuantity = dto.yieldQuantity;
        if (dto.yieldUnit !== undefined) updateData.yieldUnit = dto.yieldUnit.trim();

        if (nextType === 'base') {
          if (!existing.storedStockId) {
            await tx.storedStock.create({
              data: {
                productId: id,
                quantity: 0,
                unit: (dto.yieldUnit ?? existing.yieldUnit).trim()
              }
            });
          } else if (dto.yieldUnit !== undefined) {
            await tx.storedStock.update({
              where: { id: existing.storedStockId },
              data: { unit: dto.yieldUnit.trim() }
            });
          }
        } else if (existing.storedStockId) {
          await tx.storedStock.delete({ where: { id: existing.storedStockId } });
        }

        if (dto.ingredients) {
          await tx.productIngredient.deleteMany({ where: { productId: id } });
          updateData.ingredients = {
            create: dto.ingredients.map(ing => ({
              itemId: ing.itemId ?? null,
              storedStockId: ing.storedStockId ?? null,
              quantity: ing.quantity
            }))
          };
        }

        await tx.product.update({
          where: { id },
          data: updateData
        });
      });

      return this.getProductById(id);
    }

    // Fallback en memoria
    const existing = this.memoryProducts.get(id);
    if (!existing) return undefined;

    const nextType: ProductType = dto.type ?? existing.type;
    if (dto.ingredients) {
      this.validateNoCircularIngredients(
        Array.from(this.memoryProducts.values()),
        nextType === 'base' ? existing.storedStockId : null,
        dto.ingredients.map(i => i.storedStockId)
      );
    }

    existing.type = nextType;
    existing.sellableDirectly =
      nextType === 'dispatch' ? false : dto.sellableDirectly ?? existing.sellableDirectly;
    if (dto.name !== undefined) existing.name = dto.name.trim();
    if (dto.yieldQuantity !== undefined) existing.yieldQuantity = dto.yieldQuantity;
    if (dto.yieldUnit !== undefined) existing.yieldUnit = dto.yieldUnit.trim();
    if (dto.ingredients !== undefined) existing.ingredients = dto.ingredients.map(i => ({ ...i }));

    if (nextType === 'base') {
      if (!existing.storedStockId) {
        const ssId = `ss-${Date.now()}`;
        const now = new Date().toISOString();
        existing.storedStockId = ssId;
        this.memoryStoredStock.set(ssId, {
          id: ssId,
          productId: id,
          productName: existing.name,
          sellableDirectly: existing.sellableDirectly,
          quantity: 0,
          unit: existing.yieldUnit,
          createdAt: now,
          updatedAt: now
        });
      } else {
        const ss = this.memoryStoredStock.get(existing.storedStockId);
        if (ss) {
          ss.productName = existing.name;
          ss.sellableDirectly = existing.sellableDirectly;
          ss.unit = existing.yieldUnit;
          ss.updatedAt = new Date().toISOString();
        }
      }
    } else if (existing.storedStockId) {
      this.memoryStoredStock.delete(existing.storedStockId);
      existing.storedStockId = null;
    }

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

    const neededItemMap = new Map<string, number>();
    const neededStoredMap = new Map<string, number>();

    for (const line of items) {
      if (line.recipesCount <= 0) continue;
      const product = prodMap.get(line.productId);
      if (!product) continue;

      for (const ing of product.ingredients) {
        if (ing.source === 'stored_stock' && ing.storedStockId) {
          neededStoredMap.set(
            ing.storedStockId,
            (neededStoredMap.get(ing.storedStockId) || 0) + ing.quantity * line.recipesCount
          );
        } else if (ing.itemId) {
          neededItemMap.set(
            ing.itemId,
            (neededItemMap.get(ing.itemId) || 0) + ing.quantity * line.recipesCount
          );
        }
      }
    }

    const [inventory, storedList] = await Promise.all([
      inventoryService.getAll(),
      this.getAllStoredStock()
    ]);
    const inventoryMap = new Map(inventory.map(i => [i.id, i]));
    const storedMap = new Map(storedList.map(s => [s.id, s]));

    const requirements: InventoryRequirement[] = [];
    let shortageCount = 0;

    for (const [itemId, needed] of neededItemMap.entries()) {
      const it = inventoryMap.get(itemId);
      const available = it ? it.quantity : 0;
      const remaining = Math.max(0, available - needed);
      const isShort = needed > available;
      const shortage = isShort ? needed - available : 0;

      if (isShort) shortageCount++;

      requirements.push({
        source: 'item',
        itemId,
        itemName: it?.name || '(Insumo no encontrado)',
        itemUnit: it?.unit || '',
        itemCategory: it?.category,
        needed: round2(needed),
        available: round2(available),
        remaining: round2(remaining),
        shortage: round2(shortage),
        isShort
      });
    }

    for (const [storedId, needed] of neededStoredMap.entries()) {
      const ss = storedMap.get(storedId);
      const available = ss ? ss.quantity : 0;
      const remaining = Math.max(0, available - needed);
      const isShort = needed > available;
      const shortage = isShort ? needed - available : 0;

      if (isShort) shortageCount++;

      requirements.push({
        source: 'stored_stock',
        itemId: storedId,
        itemName: ss?.productName || '(Elaborado no encontrado)',
        itemUnit: ss?.unit || '',
        itemCategory: 'Elaborado',
        needed: round2(needed),
        available: round2(available),
        remaining: round2(remaining),
        shortage: round2(shortage),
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

  public async createOrder(
    dto: CreateProductionOrderDTO,
    options?: { canDispatch?: boolean }
  ): Promise<ProductionOrderDetail> {
    const products = await this.getAllProducts();
    const prodMap = new Map(products.map(p => [p.id, p]));

    const normalizedLines = dto.items.map(line => {
      const product = prodMap.get(line.productId);
      if (!product) {
        throw new Error(`Producto '${line.productId}' no encontrado`);
      }
      if (product.type !== 'base') {
        throw new Error(`El producto '${product.name}' es de despacho y no se registra como producción.`);
      }

      const expectedYield = round2(product.yieldQuantity * line.recipesCount);
      const usableYield =
        line.usableYield !== undefined && line.usableYield !== null
          ? round2(line.usableYield)
          : expectedYield;
      const dispatchNow = round2(line.dispatchNowQuantity ?? 0);

      if (dispatchNow > 0) {
        if (!options?.canDispatch) {
          throw new Error('No tienes permiso (dispatch:create) para despachar productos en el momento.');
        }
        if (!product.sellableDirectly) {
          throw new Error(`El producto '${product.name}' es una base interna y no se despacha directamente.`);
        }
        if (dispatchNow > usableYield) {
          throw new Error(
            `La cantidad a despachar de '${product.name}' (${dispatchNow}) supera lo aprovechable (${usableYield}).`
          );
        }
      }

      const storedQuantity = round2(Math.max(0, usableYield - dispatchNow));

      return {
        product,
        recipesCount: line.recipesCount,
        expectedYield,
        usableYield,
        storedQuantity,
        dispatchedQuantity: dispatchNow
      };
    });

    const calc = await this.calculateNeeds(dto.items);

    if (calc.hasShortage && !dto.force) {
      throw new Error(
        `Faltan ${calc.shortageCount} insumo(s) en inventario para completar la orden. Marca 'Registrar de todos modos' si deseas continuar.`
      );
    }

    const prisma = getPrisma();

    const outcome = dto.outcome?.trim() || 'Horneado correcto';
    const tags = Array.isArray(dto.tags)
      ? Array.from(new Set(dto.tags.map(t => t.trim()).filter(Boolean)))
      : [];

    if (prisma) {
      // Transacción atómica en PostgreSQL
      const createdOrder = await prisma.$transaction(async tx => {
        // 1. Crear Orden de Producción
        const order = await tx.productionOrder.create({
          data: {
            date: dto.date,
            notes: dto.notes || null,
            outcome,
            tags,
            createdById: dto.createdById || null,
            createdByName: dto.createdByName || null,
            items: {
              create: normalizedLines.map(l => ({
                productId: l.product.id,
                recipesCount: l.recipesCount,
                usableYield: l.usableYield,
                storedQuantity: l.storedQuantity,
                dispatchedQuantity: l.dispatchedQuantity
              }))
            }
          }
        });

        // 2. Descontar insumos o bases almacenadas consumidas
        for (const req of calc.requirements) {
          if (req.source === 'stored_stock') {
            const currentSs = await tx.storedStock.findUnique({ where: { id: req.itemId } });
            const currentAvailable = currentSs ? currentSs.quantity : req.available;
            const discount = round2(Math.min(currentAvailable, req.needed));
            const newQty = round2(Math.max(0, currentAvailable - req.needed));

            await tx.storedStock.update({
              where: { id: req.itemId },
              data: { quantity: newQty }
            });

            await tx.storedStockMovement.create({
              data: {
                storedStockId: req.itemId,
                type: 'out',
                amount: discount,
                previousQuantity: round2(currentAvailable),
                newQuantity: newQty,
                reason: `Horneado del día (${dto.date}) · ${outcome}`
              }
            });

            await tx.productionOrderConsumption.create({
              data: {
                orderId: order.id,
                storedStockId: req.itemId,
                quantity: discount
              }
            });
          } else {
            const currentItem = await tx.item.findUnique({ where: { id: req.itemId } });
            const currentAvailable = currentItem ? currentItem.quantity : req.available;
            const discount = round2(Math.min(currentAvailable, req.needed));
            const newQty = round2(Math.max(0, currentAvailable - req.needed));

            await tx.item.update({
              where: { id: req.itemId },
              data: { quantity: newQty }
            });

            await tx.stockMovement.create({
              data: {
                itemId: req.itemId,
                type: 'out',
                amount: discount,
                previousQuantity: round2(currentAvailable),
                newQuantity: newQty,
                reason: `Horneado del día (${dto.date}) · ${outcome}`
              }
            });

            await tx.productionOrderConsumption.create({
              data: {
                orderId: order.id,
                itemId: req.itemId,
                quantity: discount
              }
            });
          }
        }

        // 3. Sumar lo almacenado a la tabla StoredStock
        for (const l of normalizedLines) {
          if (l.storedQuantity <= 0) continue;
          const ssId = await this.ensureStoredStockPrisma(tx, l.product);
          const currentSs = await tx.storedStock.findUnique({ where: { id: ssId } });
          const prevQty = currentSs ? currentSs.quantity : 0;
          const nextQty = round2(prevQty + l.storedQuantity);

          await tx.storedStock.update({
            where: { id: ssId },
            data: { quantity: nextQty }
          });

          await tx.storedStockMovement.create({
            data: {
              storedStockId: ssId,
              type: 'in',
              amount: l.storedQuantity,
              previousQuantity: round2(prevQty),
              newQuantity: nextQty,
              reason: `Producción (${dto.date}): ${l.product.name}`
            }
          });
        }

        // 4. Registrar despacho inmediato enlazado si alguna línea despachó en el acto
        const immediateDispatches = normalizedLines.filter(l => l.dispatchedQuantity > 0);
        if (immediateDispatches.length > 0) {
          await tx.dispatchOrder.create({
            data: {
              date: dto.date,
              reference: 'Despacho inmediato desde producción',
              notes: dto.notes || null,
              sourceProductionOrderId: order.id,
              createdById: dto.createdById || null,
              createdByName: dto.createdByName || null,
              items: {
                create: immediateDispatches.map(l => ({
                  productId: l.product.id,
                  quantity: l.dispatchedQuantity,
                  unit: l.product.yieldUnit
                }))
              }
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
      if (req.source === 'stored_stock') {
        await this.adjustStoredStock(req.itemId, {
          type: 'out',
          amount: req.needed,
          reason: `Orden de producción (${dto.date})`
        });
      } else {
        await inventoryService.adjustStock(req.itemId, {
          type: 'out',
          amount: req.needed,
          reason: `Orden de producción (${dto.date})`
        });
      }

      consumptions.push({
        itemId: req.itemId,
        itemName: req.itemName,
        itemUnit: req.itemUnit,
        quantity: discount
      });
    }

    for (const l of normalizedLines) {
      if (l.storedQuantity > 0 && l.product.storedStockId) {
        await this.adjustStoredStock(l.product.storedStockId, {
          type: 'in',
          amount: l.storedQuantity,
          reason: `Producción (${dto.date}): ${l.product.name}`
        });
      }
    }

    const immediateDispatches = normalizedLines.filter(l => l.dispatchedQuantity > 0);
    if (immediateDispatches.length > 0) {
      const dispatchId = `disp-${Date.now()}`;
      this.memoryDispatches.set(dispatchId, {
        id: dispatchId,
        date: dto.date,
        reference: 'Despacho inmediato desde producción',
        notes: dto.notes,
        sourceProductionOrderId: orderId,
        createdById: dto.createdById,
        createdByName: dto.createdByName,
        createdAt: new Date().toISOString(),
        items: immediateDispatches.map(l => ({
          productId: l.product.id,
          productName: l.product.name,
          quantity: l.dispatchedQuantity,
          unit: l.product.yieldUnit
        })),
        consumptions: []
      });
    }

    const orderDetail: ProductionOrderDetail = {
      id: orderId,
      date: dto.date,
      notes: dto.notes,
      outcome,
      tags,
      createdById: dto.createdById,
      createdByName: dto.createdByName,
      createdAt: new Date().toISOString(),
      items: normalizedLines.map(l => ({
        productId: l.product.id,
        productName: l.product.name,
        recipesCount: l.recipesCount,
        yieldTotal: l.expectedYield,
        usableYield: l.usableYield,
        storedQuantity: l.storedQuantity,
        dispatchedQuantity: l.dispatchedQuantity,
        yieldUnit: l.product.yieldUnit
      })),
      consumptions
    };

    this.memoryOrders.set(orderId, orderDetail);
    return orderDetail;
  }

  /** Maps a Prisma ProductionOrder record (with items, consumptions, and creator) to DTO. */
  private mapPrismaOrder(o: any): ProductionOrderDetail {
    return {
      id: o.id,
      date: o.date,
      notes: o.notes || undefined,
      outcome: o.outcome || 'Horneado correcto',
      tags: Array.isArray(o.tags) ? o.tags : [],
      createdById: o.createdById || undefined,
      createdByName: o.createdBy?.name || o.createdByName || undefined,
      createdByUsername: o.createdBy?.username || undefined,
      createdAt: o.createdAt.toISOString(),
      items: o.items.map((it: any) => {
        const yieldTotal = round2(it.product.yieldQuantity * it.recipesCount);
        const usableYield =
          it.usableYield !== null && it.usableYield !== undefined
            ? round2(it.usableYield)
            : yieldTotal;
        return {
          productId: it.productId,
          productName: it.product.name,
          recipesCount: round2(it.recipesCount),
          yieldTotal,
          usableYield,
          storedQuantity: round2(it.storedQuantity ?? 0),
          dispatchedQuantity: round2(it.dispatchedQuantity ?? 0),
          yieldUnit: it.product.yieldUnit
        };
      }),
      consumptions: o.consumptions.map((c: any) => {
        if (c.storedStock) {
          return {
            itemId: c.storedStockId,
            itemName: c.storedStock.product?.name || '(Elaborado)',
            itemUnit: c.storedStock.unit,
            quantity: round2(c.quantity)
          };
        }
        return {
          itemId: c.itemId,
          itemName: c.item?.name || '(Insumo)',
          itemUnit: c.item?.unit || '',
          quantity: round2(c.quantity)
        };
      })
    };
  }

  public async getAllOrders(): Promise<ProductionOrderDetail[]> {
    const prisma = getPrisma();

    if (prisma) {
      const orders = await prisma.productionOrder.findMany({
        include: {
          createdBy: { select: { id: true, name: true, username: true } },
          items: {
            include: { product: true }
          },
          consumptions: {
            include: {
              item: true,
              storedStock: { include: { product: { select: { name: true } } } }
            }
          }
        },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }]
      });

      return orders.map(o => this.mapPrismaOrder(o));
    }

    return Array.from(this.memoryOrders.values()).sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
    );
  }

  private buildDailySummaries(orders: ProductionOrderDetail[]): DailyOrderSummary[] {
    const dayMap = new Map<string, ProductionOrderDetail[]>();
    for (const order of orders) {
      const list = dayMap.get(order.date) || [];
      list.push(order);
      dayMap.set(order.date, list);
    }

    const sortedDates = Array.from(dayMap.keys()).sort((a, b) => b.localeCompare(a));

    return sortedDates.map(date => {
      const dayOrders = dayMap.get(date)!;
      const productAgg = new Map<
        string,
        {
          productId: string;
          productName: string;
          totalRecipes: number;
          totalYield: number;
          totalUsableYield: number;
          yieldUnit: string;
        }
      >();
      const consumptionAgg = new Map<
        string,
        { itemId: string; itemName: string; itemUnit: string; totalConsumed: number }
      >();
      let totalRecipesBaked = 0;

      for (const ord of dayOrders) {
        for (const it of ord.items) {
          totalRecipesBaked += it.recipesCount;
          const prev = productAgg.get(it.productId);
          if (prev) {
            prev.totalRecipes = round2(prev.totalRecipes + it.recipesCount);
            prev.totalYield = round2(prev.totalYield + it.yieldTotal);
            prev.totalUsableYield = round2(prev.totalUsableYield + it.usableYield);
          } else {
            productAgg.set(it.productId, {
              productId: it.productId,
              productName: it.productName,
              totalRecipes: round2(it.recipesCount),
              totalYield: round2(it.yieldTotal),
              totalUsableYield: round2(it.usableYield),
              yieldUnit: it.yieldUnit
            });
          }
        }

        for (const c of ord.consumptions) {
          const prev = consumptionAgg.get(c.itemId);
          if (prev) {
            prev.totalConsumed = round2(prev.totalConsumed + c.quantity);
          } else {
            consumptionAgg.set(c.itemId, {
              itemId: c.itemId,
              itemName: c.itemName,
              itemUnit: c.itemUnit,
              totalConsumed: round2(c.quantity)
            });
          }
        }
      }

      const okOrdersCount = dayOrders.filter(o => (o.outcome || 'Horneado correcto') === 'Horneado correcto').length;
      const issueOrdersCount = dayOrders.length - okOrdersCount;

      return {
        date,
        ordersCount: dayOrders.length,
        okOrdersCount,
        issueOrdersCount,
        totalRecipesBaked: round2(totalRecipesBaked),
        productsSummary: Array.from(productAgg.values()).sort((a, b) =>
          a.productName.localeCompare(b.productName)
        ),
        consumptionsSummary: Array.from(consumptionAgg.values()).sort((a, b) =>
          a.itemName.localeCompare(b.itemName)
        ),
        orders: dayOrders
      };
    });
  }

  public async getDailyOrdersSummary(options?: {
    page?: number;
    limit?: number;
    date?: string;
    fromDate?: string;
    toDate?: string;
    outcome?: string;
  }): Promise<PaginatedDailyOrdersResult> {
    const page = Math.max(1, options?.page ?? 1);
    const limit = Math.min(50, Math.max(1, options?.limit ?? 5));
    const prisma = getPrisma();

    if (prisma) {
      const where: any = {};
      if (options?.date) {
        where.date = options.date;
      } else if (options?.fromDate || options?.toDate) {
        where.date = {};
        if (options.fromDate) where.date.gte = options.fromDate;
        if (options.toDate) where.date.lte = options.toDate;
      }
      if (options?.outcome) {
        where.outcome = options.outcome;
      }

      const [groupedDates, totalOrders] = await Promise.all([
        prisma.productionOrder.groupBy({
          by: ['date'],
          where,
          orderBy: { date: 'desc' }
        }),
        prisma.productionOrder.count({ where })
      ]);

      const totalDays = groupedDates.length;
      const totalPages = Math.max(1, Math.ceil(totalDays / limit));
      const safePage = Math.min(page, totalPages);
      const startIndex = (safePage - 1) * limit;
      const targetDates = groupedDates.slice(startIndex, startIndex + limit).map(g => g.date);

      if (targetDates.length === 0) {
        return {
          days: [],
          pagination: { page: safePage, limit, totalDays, totalPages, totalOrders }
        };
      }

      const pageOrders = await prisma.productionOrder.findMany({
        where: { ...where, date: { in: targetDates } },
        include: {
          createdBy: { select: { id: true, name: true, username: true } },
          items: { include: { product: true } },
          consumptions: {
            include: {
              item: true,
              storedStock: { include: { product: { select: { name: true } } } }
            }
          }
        },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }]
      });

      const mapped: ProductionOrderDetail[] = pageOrders.map(o => this.mapPrismaOrder(o));

      return {
        days: this.buildDailySummaries(mapped),
        pagination: {
          page: safePage,
          limit,
          totalDays,
          totalPages,
          totalOrders
        }
      };
    }

    // Fallback en memoria
    let allOrders = await this.getAllOrders();
    if (options?.date) {
      allOrders = allOrders.filter(o => o.date === options.date);
    } else {
      if (options?.fromDate) allOrders = allOrders.filter(o => o.date >= options.fromDate!);
      if (options?.toDate) allOrders = allOrders.filter(o => o.date <= options.toDate!);
    }
    if (options?.outcome) {
      allOrders = allOrders.filter(o => o.outcome === options.outcome);
    }

    const allDays = this.buildDailySummaries(allOrders);
    const totalDays = allDays.length;
    const totalPages = Math.max(1, Math.ceil(totalDays / limit));
    const safePage = Math.min(page, totalPages);
    const startIndex = (safePage - 1) * limit;

    return {
      days: allDays.slice(startIndex, startIndex + limit),
      pagination: {
        page: safePage,
        limit,
        totalDays,
        totalPages,
        totalOrders: allOrders.length
      }
    };
  }

  private buildProductionReport(
    orders: Array<Omit<ProductionOrderDetail, 'consumptions'>>,
    range: { fromDate?: string; toDate?: string; outcome?: string },
    dispatchedByProduct: Map<string, number> = new Map(),
    storedStockByProduct: Map<string, number | null> = new Map()
  ): ProductionReportResult {
    const productAgg = new Map<string, ProductionReportProductRow & { orderIds: Set<string> }>();
    const unitAgg = new Map<string, ProductionReportUnitTotal>();
    const daysSet = new Set<string>();

    let okOrdersCount = 0;
    let totalRecipesBaked = 0;
    let grandExpected = 0;
    let grandUsable = 0;

    const batches: ProductionReportBatch[] = orders.map(ord => {
      daysSet.add(ord.date);
      if ((ord.outcome || 'Horneado correcto') === 'Horneado correcto') {
        okOrdersCount++;
      }

      const mappedItems = ord.items.map(it => {
        const loss = Math.max(0, round2(it.yieldTotal - it.usableYield));
        const extra = Math.max(0, round2(it.usableYield - it.yieldTotal));

        totalRecipesBaked += it.recipesCount;
        grandExpected += it.yieldTotal;
        grandUsable += it.usableYield;

        const existingProd = productAgg.get(it.productId);
        if (existingProd) {
          existingProd.orderIds.add(ord.id);
          existingProd.batchesCount = existingProd.orderIds.size;
          existingProd.totalRecipes = round2(existingProd.totalRecipes + it.recipesCount);
          existingProd.totalExpectedYield = round2(existingProd.totalExpectedYield + it.yieldTotal);
          existingProd.totalUsableYield = round2(existingProd.totalUsableYield + it.usableYield);
          existingProd.totalLoss = round2(existingProd.totalLoss + loss);
          existingProd.totalExtra = round2(existingProd.totalExtra + extra);
          existingProd.efficiencyPct =
            existingProd.totalExpectedYield > 0
              ? Math.round((existingProd.totalUsableYield / existingProd.totalExpectedYield) * 1000) / 10
              : 100;
        } else {
          productAgg.set(it.productId, {
            productId: it.productId,
            productName: it.productName,
            yieldUnit: it.yieldUnit,
            batchesCount: 1,
            orderIds: new Set([ord.id]),
            totalRecipes: round2(it.recipesCount),
            totalExpectedYield: round2(it.yieldTotal),
            totalUsableYield: round2(it.usableYield),
            totalDispatched: round2(dispatchedByProduct.get(it.productId) ?? 0),
            currentStoredStock: storedStockByProduct.get(it.productId) ?? null,
            totalLoss: loss,
            totalExtra: extra,
            efficiencyPct:
              it.yieldTotal > 0 ? Math.round((it.usableYield / it.yieldTotal) * 1000) / 10 : 100
          });
        }

        const existingUnit = unitAgg.get(it.yieldUnit);
        if (existingUnit) {
          existingUnit.expected = round2(existingUnit.expected + it.yieldTotal);
          existingUnit.usable = round2(existingUnit.usable + it.usableYield);
          existingUnit.loss = round2(existingUnit.loss + loss);
          existingUnit.extra = round2(existingUnit.extra + extra);
          existingUnit.efficiencyPct =
            existingUnit.expected > 0
              ? Math.round((existingUnit.usable / existingUnit.expected) * 1000) / 10
              : 100;
        } else {
          unitAgg.set(it.yieldUnit, {
            unit: it.yieldUnit,
            expected: round2(it.yieldTotal),
            usable: round2(it.usableYield),
            loss,
            extra,
            efficiencyPct:
              it.yieldTotal > 0 ? Math.round((it.usableYield / it.yieldTotal) * 1000) / 10 : 100
          });
        }

        return {
          productId: it.productId,
          productName: it.productName,
          recipesCount: it.recipesCount,
          yieldTotal: it.yieldTotal,
          usableYield: it.usableYield,
          loss,
          extra,
          yieldUnit: it.yieldUnit
        };
      });

      return {
        id: ord.id,
        date: ord.date,
        outcome: ord.outcome || 'Horneado correcto',
        notes: ord.notes,
        tags: ord.tags || [],
        createdByName: ord.createdByName,
        createdByUsername: ord.createdByUsername,
        createdAt: ord.createdAt,
        items: mappedItems
      };
    });

    const products: ProductionReportProductRow[] = Array.from(productAgg.values())
      .map(({ orderIds: _omit, ...row }) => row)
      .sort((a, b) => b.totalRecipes - a.totalRecipes || a.productName.localeCompare(b.productName));

    const unitTotals = Array.from(unitAgg.values()).sort((a, b) => a.unit.localeCompare(b.unit));

    return {
      range,
      totals: {
        daysCount: daysSet.size,
        ordersCount: orders.length,
        okOrdersCount,
        issueOrdersCount: orders.length - okOrdersCount,
        totalRecipesBaked: round2(totalRecipesBaked),
        overallEfficiencyPct:
          grandExpected > 0 ? Math.round((grandUsable / grandExpected) * 1000) / 10 : 100,
        unitTotals
      },
      products,
      batches
    };
  }

  public async getProductionReport(options?: {
    fromDate?: string;
    toDate?: string;
    outcome?: string;
  }): Promise<ProductionReportResult> {
    const fromDate = options?.fromDate || undefined;
    const toDate = options?.toDate || undefined;
    const outcome = options?.outcome || undefined;
    const prisma = getPrisma();

    if (prisma) {
      const where: any = {};
      if (fromDate || toDate) {
        where.date = {};
        if (fromDate) where.date.gte = fromDate;
        if (toDate) where.date.lte = toDate;
      }
      if (outcome) {
        where.outcome = outcome;
      }

      const orders = await prisma.productionOrder.findMany({
        where,
        include: {
          createdBy: { select: { id: true, name: true, username: true } },
          items: { include: { product: true } }
        },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }]
      });

      const dispatchWhere: any = {};
      if (fromDate || toDate) {
        dispatchWhere.dispatch = { date: {} };
        if (fromDate) dispatchWhere.dispatch.date.gte = fromDate;
        if (toDate) dispatchWhere.dispatch.date.lte = toDate;
      }

      const [dispatchItems, allProducts] = await Promise.all([
        prisma.dispatchOrderItem.findMany({
          where: dispatchWhere,
          select: { productId: true, quantity: true }
        }),
        prisma.product.findMany({
          select: { id: true, storedStock: { select: { quantity: true } } }
        })
      ]);

      const dispatchedByProduct = new Map<string, number>();
      for (const di of dispatchItems) {
        dispatchedByProduct.set(
          di.productId,
          round2((dispatchedByProduct.get(di.productId) ?? 0) + di.quantity)
        );
      }

      const storedStockByProduct = new Map<string, number | null>();
      for (const p of allProducts) {
        storedStockByProduct.set(
          p.id,
          p.storedStock ? round2(p.storedStock.quantity) : null
        );
      }

      const mapped = orders.map(o => ({
        id: o.id,
        date: o.date,
        notes: o.notes || undefined,
        outcome: o.outcome || 'Horneado correcto',
        tags: Array.isArray(o.tags) ? o.tags : [],
        createdById: o.createdById || undefined,
        createdByName: o.createdBy?.name || o.createdByName || undefined,
        createdByUsername: o.createdBy?.username || undefined,
        createdAt: o.createdAt.toISOString(),
        items: o.items.map((it: any) => {
          const yieldTotal = round2(it.product.yieldQuantity * it.recipesCount);
          const usableYield =
            it.usableYield !== null && it.usableYield !== undefined
              ? round2(it.usableYield)
              : yieldTotal;
          return {
            productId: it.productId,
            productName: it.product.name,
            recipesCount: round2(it.recipesCount),
            yieldTotal,
            usableYield,
            storedQuantity: round2(it.storedQuantity ?? 0),
            dispatchedQuantity: round2(it.dispatchedQuantity ?? 0),
            yieldUnit: it.product.yieldUnit
          };
        })
      }));

      return this.buildProductionReport(
        mapped,
        { fromDate, toDate, outcome },
        dispatchedByProduct,
        storedStockByProduct
      );
    }

    // Fallback en memoria
    let allOrders = await this.getAllOrders();
    if (fromDate) allOrders = allOrders.filter(o => o.date >= fromDate);
    if (toDate) allOrders = allOrders.filter(o => o.date <= toDate);
    if (outcome) allOrders = allOrders.filter(o => o.outcome === outcome);

    const dispatchedByProduct = new Map<string, number>();
    for (const d of this.memoryDispatches.values()) {
      if (fromDate && d.date < fromDate) continue;
      if (toDate && d.date > toDate) continue;
      for (const it of d.items) {
        dispatchedByProduct.set(
          it.productId,
          round2((dispatchedByProduct.get(it.productId) ?? 0) + it.quantity)
        );
      }
    }

    const storedStockByProduct = new Map<string, number | null>();
    const prods = await this.getAllProducts();
    for (const p of prods) {
      storedStockByProduct.set(p.id, p.storedStock ?? null);
    }

    return this.buildProductionReport(
      allOrders,
      { fromDate, toDate, outcome },
      dispatchedByProduct,
      storedStockByProduct
    );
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
          items: { include: { product: { include: { storedStock: true } } } },
          consumptions: true,
          linkedDispatches: true
        }
      });

      if (!order) return false;

      // Devolver los insumos/bases consumidas y revertir el stock almacenado producido en una transacción
      await prisma.$transaction(async tx => {
        for (const c of order.consumptions) {
          if (c.storedStockId) {
            const ss = await tx.storedStock.findUnique({ where: { id: c.storedStockId } });
            if (ss) {
              const restoredQty = round2(ss.quantity + c.quantity);
              await tx.storedStock.update({
                where: { id: c.storedStockId },
                data: { quantity: restoredQty }
              });

              await tx.storedStockMovement.create({
                data: {
                  storedStockId: c.storedStockId,
                  type: 'in',
                  amount: round2(c.quantity),
                  previousQuantity: round2(ss.quantity),
                  newQuantity: restoredQty,
                  reason: `Anulación de orden (${order.date})`
                }
              });
            }
          } else if (c.itemId) {
            const item = await tx.item.findUnique({ where: { id: c.itemId } });
            if (item) {
              const restoredQty = round2(item.quantity + c.quantity);
              await tx.item.update({
                where: { id: c.itemId },
                data: { quantity: restoredQty }
              });

              await tx.stockMovement.create({
                data: {
                  itemId: c.itemId,
                  type: 'in',
                  amount: round2(c.quantity),
                  previousQuantity: round2(item.quantity),
                  newQuantity: restoredQty,
                  reason: `Anulación de orden (${order.date})`
                }
              });
            }
          }
        }

        for (const it of order.items) {
          const ssId = it.product.storedStock?.id;
          if (it.storedQuantity > 0 && ssId) {
            const ss = await tx.storedStock.findUnique({ where: { id: ssId } });
            if (ss) {
              const nextQty = round2(Math.max(0, ss.quantity - it.storedQuantity));
              const deducted = round2(Math.min(ss.quantity, it.storedQuantity));
              await tx.storedStock.update({
                where: { id: ss.id },
                data: { quantity: nextQty }
              });

              await tx.storedStockMovement.create({
                data: {
                  storedStockId: ss.id,
                  type: 'out',
                  amount: deducted,
                  previousQuantity: round2(ss.quantity),
                  newQuantity: nextQty,
                  reason: `Anulación de producción (${order.date}): ${it.product.name}`
                }
              });
            }
          }
        }

        if (order.linkedDispatches.length > 0) {
          await tx.dispatchOrder.deleteMany({
            where: { sourceProductionOrderId: orderId }
          });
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
      if (this.memoryStoredStock.has(c.itemId)) {
        await this.adjustStoredStock(c.itemId, {
          type: 'in',
          amount: c.quantity,
          reason: `Anulación de orden (${order.date})`
        });
      } else {
        await inventoryService.adjustStock(c.itemId, {
          type: 'in',
          amount: c.quantity,
          reason: `Anulación de orden (${order.date})`
        });
      }
    }

    for (const it of order.items) {
      const prod = this.memoryProducts.get(it.productId);
      if (it.storedQuantity > 0 && prod?.storedStockId) {
        await this.adjustStoredStock(prod.storedStockId, {
          type: 'out',
          amount: it.storedQuantity,
          reason: `Anulación de producción (${order.date}): ${it.productName}`
        });
      }
    }

    for (const [dId, d] of this.memoryDispatches.entries()) {
      if (d.sourceProductionOrderId === orderId) {
        this.memoryDispatches.delete(dId);
      }
    }

    return this.memoryOrders.delete(orderId);
  }

  // --------------------------------------------------------------------------
  // DESPACHOS / PEDIDOS
  // --------------------------------------------------------------------------

  public async calculateDispatchNeeds(
    items: Array<{ productId: string; quantity: number }>
  ): Promise<OrderCalculationResult> {
    const products = await this.getAllProducts();
    const prodMap = new Map(products.map(p => [p.id, p]));
    const [inventory, storedList] = await Promise.all([
      inventoryService.getAll(),
      this.getAllStoredStock()
    ]);
    const inventoryMap = new Map(inventory.map(i => [i.id, i]));
    const storedMap = new Map(storedList.map(s => [s.id, s]));

    const neededItemMap = new Map<string, number>();
    const neededStoredMap = new Map<string, number>();
    const missingStoredProducts = new Map<string, { name: string; unit: string; needed: number }>();

    for (const line of items) {
      if (line.quantity <= 0) continue;
      const product = prodMap.get(line.productId);
      if (!product) continue;

      if (product.type === 'dispatch') {
        const factor = product.yieldQuantity > 0 ? line.quantity / product.yieldQuantity : line.quantity;
        for (const ing of product.ingredients) {
          if (ing.source === 'stored_stock' && ing.storedStockId) {
            neededStoredMap.set(
              ing.storedStockId,
              (neededStoredMap.get(ing.storedStockId) || 0) + ing.quantity * factor
            );
          } else if (ing.itemId) {
            neededItemMap.set(
              ing.itemId,
              (neededItemMap.get(ing.itemId) || 0) + ing.quantity * factor
            );
          }
        }
      } else {
        if (!product.sellableDirectly) {
          throw new Error(
            `El producto '${product.name}' es una base interna y no se despacha directamente.`
          );
        }
        if (product.storedStockId && storedMap.has(product.storedStockId)) {
          neededStoredMap.set(
            product.storedStockId,
            (neededStoredMap.get(product.storedStockId) || 0) + line.quantity
          );
        } else {
          const prev = missingStoredProducts.get(product.id);
          missingStoredProducts.set(product.id, {
            name: product.name,
            unit: product.yieldUnit,
            needed: round2((prev?.needed ?? 0) + line.quantity)
          });
        }
      }
    }

    const requirements: InventoryRequirement[] = [];
    let shortageCount = 0;

    for (const [itemId, needed] of neededItemMap.entries()) {
      const it = inventoryMap.get(itemId);
      const available = it ? it.quantity : 0;
      const remaining = Math.max(0, available - needed);
      const isShort = needed > available;
      const shortage = isShort ? needed - available : 0;

      if (isShort) shortageCount++;

      requirements.push({
        source: 'item',
        itemId,
        itemName: it?.name || '(Insumo no encontrado)',
        itemUnit: it?.unit || '',
        itemCategory: it?.category,
        needed: round2(needed),
        available: round2(available),
        remaining: round2(remaining),
        shortage: round2(shortage),
        isShort
      });
    }

    for (const [storedId, needed] of neededStoredMap.entries()) {
      const ss = storedMap.get(storedId);
      const available = ss ? ss.quantity : 0;
      const remaining = Math.max(0, available - needed);
      const isShort = needed > available;
      const shortage = isShort ? needed - available : 0;

      if (isShort) shortageCount++;

      requirements.push({
        source: 'stored_stock',
        itemId: storedId,
        itemName: ss?.productName || '(Elaborado no encontrado)',
        itemUnit: ss?.unit || '',
        itemCategory: 'Elaborado',
        needed: round2(needed),
        available: round2(available),
        remaining: round2(remaining),
        shortage: round2(shortage),
        isShort
      });
    }

    for (const [prodId, info] of missingStoredProducts.entries()) {
      shortageCount++;
      requirements.push({
        source: 'stored_stock',
        itemId: `missing-output-${prodId}`,
        itemName: `${info.name} (Stock Almacenado)`,
        itemUnit: info.unit,
        itemCategory: 'Elaborado',
        needed: round2(info.needed),
        available: 0,
        remaining: 0,
        shortage: round2(info.needed),
        isShort: true
      });
    }

    requirements.sort((a, b) => a.itemName.localeCompare(b.itemName));

    return {
      requirements,
      hasShortage: shortageCount > 0,
      shortageCount
    };
  }

  private mapPrismaDispatch(d: any): DispatchOrderDetail {
    return {
      id: d.id,
      date: d.date,
      reference: d.reference || undefined,
      notes: d.notes || undefined,
      sourceProductionOrderId: d.sourceProductionOrderId || undefined,
      createdById: d.createdById || undefined,
      createdByName: d.createdBy?.name || d.createdByName || undefined,
      createdByUsername: d.createdBy?.username || undefined,
      createdAt: d.createdAt.toISOString(),
      items: d.items.map((it: any) => ({
        productId: it.productId,
        productName: it.product.name,
        quantity: round2(it.quantity),
        unit: it.unit
      })),
      consumptions: d.consumptions.map((c: any) => {
        if (c.storedStock) {
          return {
            source: 'stored_stock' as IngredientSource,
            itemId: c.storedStockId,
            itemName: c.storedStock.product?.name || '(Elaborado)',
            itemUnit: c.storedStock.unit,
            itemCategory: 'Elaborado',
            quantity: round2(c.quantity)
          };
        }
        return {
          source: 'item' as IngredientSource,
          itemId: c.itemId,
          itemName: c.item?.name || '(Insumo)',
          itemUnit: c.item?.unit || '',
          itemCategory: c.item?.category,
          quantity: round2(c.quantity)
        };
      })
    };
  }

  public async createDispatch(dto: CreateDispatchOrderDTO): Promise<DispatchOrderDetail> {
    const products = await this.getAllProducts();
    const prodMap = new Map(products.map(p => [p.id, p]));

    for (const line of dto.items) {
      const product = prodMap.get(line.productId);
      if (!product) {
        throw new Error(`Producto '${line.productId}' no encontrado`);
      }
      if (product.type === 'base' && !product.sellableDirectly) {
        throw new Error(
          `El producto '${product.name}' es una base interna y no se despacha directamente.`
        );
      }
    }

    const calc = await this.calculateDispatchNeeds(dto.items);
    if (calc.hasShortage && !dto.force) {
      throw new Error(
        `Faltan ${calc.shortageCount} elemento(s) entre stock almacenado e insumos para este despacho. Marca 'Registrar de todos modos' si deseas continuar.`
      );
    }

    const prisma = getPrisma();
    if (prisma) {
      const createdDispatch = await prisma.$transaction(async tx => {
        const dispatch = await tx.dispatchOrder.create({
          data: {
            date: dto.date,
            reference: dto.reference || null,
            notes: dto.notes || null,
            createdById: dto.createdById || null,
            createdByName: dto.createdByName || null,
            items: {
              create: dto.items.map(l => {
                const product = prodMap.get(l.productId)!;
                return {
                  productId: product.id,
                  quantity: round2(l.quantity),
                  unit: product.yieldUnit
                };
              })
            }
          }
        });

        for (const req of calc.requirements) {
          if (req.itemId.startsWith('missing-output-')) continue;

          if (req.source === 'stored_stock') {
            const currentSs = await tx.storedStock.findUnique({ where: { id: req.itemId } });
            if (!currentSs) continue;

            const currentAvailable = currentSs.quantity;
            const discount = round2(Math.min(currentAvailable, req.needed));
            const newQty = round2(Math.max(0, currentAvailable - req.needed));

            await tx.storedStock.update({
              where: { id: req.itemId },
              data: { quantity: newQty }
            });

            await tx.storedStockMovement.create({
              data: {
                storedStockId: req.itemId,
                type: 'out',
                amount: discount,
                previousQuantity: round2(currentAvailable),
                newQuantity: newQty,
                reason: `Despacho (${dto.date})${dto.reference ? ` · ${dto.reference}` : ''}`
              }
            });

            await tx.dispatchOrderConsumption.create({
              data: {
                dispatchId: dispatch.id,
                storedStockId: req.itemId,
                quantity: discount
              }
            });
          } else {
            const currentItem = await tx.item.findUnique({ where: { id: req.itemId } });
            if (!currentItem) continue;

            const currentAvailable = currentItem.quantity;
            const discount = round2(Math.min(currentAvailable, req.needed));
            const newQty = round2(Math.max(0, currentAvailable - req.needed));

            await tx.item.update({
              where: { id: req.itemId },
              data: { quantity: newQty }
            });

            await tx.stockMovement.create({
              data: {
                itemId: req.itemId,
                type: 'out',
                amount: discount,
                previousQuantity: round2(currentAvailable),
                newQuantity: newQty,
                reason: `Despacho (${dto.date})${dto.reference ? ` · ${dto.reference}` : ''}`
              }
            });

            await tx.dispatchOrderConsumption.create({
              data: {
                dispatchId: dispatch.id,
                itemId: req.itemId,
                quantity: discount
              }
            });
          }
        }

        return dispatch;
      });

      const full = await prisma.dispatchOrder.findUnique({
        where: { id: createdDispatch.id },
        include: {
          createdBy: { select: { id: true, name: true, username: true } },
          items: { include: { product: true } },
          consumptions: {
            include: {
              item: true,
              storedStock: { include: { product: { select: { name: true } } } }
            }
          }
        }
      });
      return this.mapPrismaDispatch(full);
    }

    // Fallback en memoria
    const dispatchId = `disp-${Date.now()}`;
    const consumptions: DispatchOrderDetail['consumptions'] = [];

    for (const req of calc.requirements) {
      if (req.itemId.startsWith('missing-output-')) continue;
      const discount = Math.min(req.available, req.needed);
      if (req.source === 'stored_stock') {
        await this.adjustStoredStock(req.itemId, {
          type: 'out',
          amount: req.needed,
          reason: `Despacho (${dto.date})`
        });
      } else {
        await inventoryService.adjustStock(req.itemId, {
          type: 'out',
          amount: req.needed,
          reason: `Despacho (${dto.date})`
        });
      }
      consumptions.push({
        source: req.source,
        itemId: req.itemId,
        itemName: req.itemName,
        itemUnit: req.itemUnit,
        itemCategory: req.itemCategory,
        quantity: round2(discount)
      });
    }

    const detail: DispatchOrderDetail = {
      id: dispatchId,
      date: dto.date,
      reference: dto.reference,
      notes: dto.notes,
      createdById: dto.createdById,
      createdByName: dto.createdByName,
      createdAt: new Date().toISOString(),
      items: dto.items.map(l => {
        const p = prodMap.get(l.productId)!;
        return {
          productId: p.id,
          productName: p.name,
          quantity: round2(l.quantity),
          unit: p.yieldUnit
        };
      }),
      consumptions
    };

    this.memoryDispatches.set(dispatchId, detail);
    return detail;
  }

  private buildDailyDispatchSummaries(dispatches: DispatchOrderDetail[]): DailyDispatchSummary[] {
    const dayMap = new Map<string, DispatchOrderDetail[]>();
    for (const d of dispatches) {
      const list = dayMap.get(d.date) || [];
      list.push(d);
      dayMap.set(d.date, list);
    }

    const sortedDates = Array.from(dayMap.keys()).sort((a, b) => b.localeCompare(a));

    return sortedDates.map(date => {
      const dayDispatches = dayMap.get(date)!;
      const productAgg = new Map<
        string,
        { productId: string; productName: string; totalQuantity: number; unit: string }
      >();
      const consumptionAgg = new Map<
        string,
        { itemId: string; itemName: string; itemUnit: string; itemCategory?: string; totalConsumed: number }
      >();

      for (const d of dayDispatches) {
        for (const it of d.items) {
          const prev = productAgg.get(it.productId);
          if (prev) {
            prev.totalQuantity = round2(prev.totalQuantity + it.quantity);
          } else {
            productAgg.set(it.productId, {
              productId: it.productId,
              productName: it.productName,
              totalQuantity: round2(it.quantity),
              unit: it.unit
            });
          }
        }

        for (const c of d.consumptions) {
          const prev = consumptionAgg.get(c.itemId);
          if (prev) {
            prev.totalConsumed = round2(prev.totalConsumed + c.quantity);
          } else {
            consumptionAgg.set(c.itemId, {
              itemId: c.itemId,
              itemName: c.itemName,
              itemUnit: c.itemUnit,
              itemCategory: c.itemCategory,
              totalConsumed: round2(c.quantity)
            });
          }
        }
      }

      return {
        date,
        dispatchesCount: dayDispatches.length,
        productsSummary: Array.from(productAgg.values()).sort((a, b) =>
          a.productName.localeCompare(b.productName)
        ),
        consumptionsSummary: Array.from(consumptionAgg.values()).sort((a, b) =>
          a.itemName.localeCompare(b.itemName)
        ),
        dispatches: dayDispatches
      };
    });
  }

  public async getDailyDispatchesSummary(options?: {
    page?: number;
    limit?: number;
    date?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<PaginatedDailyDispatchesResult> {
    const page = Math.max(1, options?.page ?? 1);
    const limit = Math.min(50, Math.max(1, options?.limit ?? 5));
    const prisma = getPrisma();

    if (prisma) {
      const where: any = {};
      if (options?.date) {
        where.date = options.date;
      } else if (options?.fromDate || options?.toDate) {
        where.date = {};
        if (options.fromDate) where.date.gte = options.fromDate;
        if (options.toDate) where.date.lte = options.toDate;
      }

      const [groupedDates, totalDispatches] = await Promise.all([
        prisma.dispatchOrder.groupBy({
          by: ['date'],
          where,
          orderBy: { date: 'desc' }
        }),
        prisma.dispatchOrder.count({ where })
      ]);

      const totalDays = groupedDates.length;
      const totalPages = Math.max(1, Math.ceil(totalDays / limit));
      const safePage = Math.min(page, totalPages);
      const startIndex = (safePage - 1) * limit;
      const targetDates = groupedDates.slice(startIndex, startIndex + limit).map(g => g.date);

      if (targetDates.length === 0) {
        return {
          days: [],
          pagination: { page: safePage, limit, totalDays, totalPages, totalDispatches }
        };
      }

      const pageDispatches = await prisma.dispatchOrder.findMany({
        where: { ...where, date: { in: targetDates } },
        include: {
          createdBy: { select: { id: true, name: true, username: true } },
          items: { include: { product: true } },
          consumptions: {
            include: {
              item: true,
              storedStock: { include: { product: { select: { name: true } } } }
            }
          }
        },
        orderBy: [{ date: 'desc' }, { createdAt: 'desc' }]
      });

      const mapped = pageDispatches.map(d => this.mapPrismaDispatch(d));

      return {
        days: this.buildDailyDispatchSummaries(mapped),
        pagination: {
          page: safePage,
          limit,
          totalDays,
          totalPages,
          totalDispatches
        }
      };
    }

    // Fallback en memoria
    let all = Array.from(this.memoryDispatches.values()).sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
    );
    if (options?.date) {
      all = all.filter(d => d.date === options.date);
    } else {
      if (options?.fromDate) all = all.filter(d => d.date >= options.fromDate!);
      if (options?.toDate) all = all.filter(d => d.date <= options.toDate!);
    }

    const allDays = this.buildDailyDispatchSummaries(all);
    const totalDays = allDays.length;
    const totalPages = Math.max(1, Math.ceil(totalDays / limit));
    const safePage = Math.min(page, totalPages);
    const startIndex = (safePage - 1) * limit;

    return {
      days: allDays.slice(startIndex, startIndex + limit),
      pagination: {
        page: safePage,
        limit,
        totalDays,
        totalPages,
        totalDispatches: all.length
      }
    };
  }

  public async undoDispatch(dispatchId: string): Promise<boolean> {
    const prisma = getPrisma();

    if (prisma) {
      const dispatch = await prisma.dispatchOrder.findUnique({
        where: { id: dispatchId },
        include: { consumptions: true }
      });

      if (!dispatch) return false;

      if (dispatch.sourceProductionOrderId) {
        throw new Error(
          'Este despacho se generó automáticamente desde una tanda de producción. Anula la tanda de producción para revertirlo.'
        );
      }

      await prisma.$transaction(async tx => {
        for (const c of dispatch.consumptions) {
          if (c.storedStockId) {
            const ss = await tx.storedStock.findUnique({ where: { id: c.storedStockId } });
            if (ss) {
              const restoredQty = round2(ss.quantity + c.quantity);
              await tx.storedStock.update({
                where: { id: c.storedStockId },
                data: { quantity: restoredQty }
              });

              await tx.storedStockMovement.create({
                data: {
                  storedStockId: c.storedStockId,
                  type: 'in',
                  amount: round2(c.quantity),
                  previousQuantity: round2(ss.quantity),
                  newQuantity: restoredQty,
                  reason: `Anulación de despacho (${dispatch.date})`
                }
              });
            }
          } else if (c.itemId) {
            const item = await tx.item.findUnique({ where: { id: c.itemId } });
            if (item) {
              const restoredQty = round2(item.quantity + c.quantity);
              await tx.item.update({
                where: { id: c.itemId },
                data: { quantity: restoredQty }
              });

              await tx.stockMovement.create({
                data: {
                  itemId: c.itemId,
                  type: 'in',
                  amount: round2(c.quantity),
                  previousQuantity: round2(item.quantity),
                  newQuantity: restoredQty,
                  reason: `Anulación de despacho (${dispatch.date})`
                }
              });
            }
          }
        }

        await tx.dispatchOrder.delete({
          where: { id: dispatchId }
        });
      });

      return true;
    }

    const dispatch = this.memoryDispatches.get(dispatchId);
    if (!dispatch) return false;

    if (dispatch.sourceProductionOrderId) {
      throw new Error(
        'Este despacho se generó automáticamente desde una tanda de producción. Anula la tanda de producción para revertirlo.'
      );
    }

    for (const c of dispatch.consumptions) {
      if (c.source === 'stored_stock' || this.memoryStoredStock.has(c.itemId)) {
        await this.adjustStoredStock(c.itemId, {
          type: 'in',
          amount: c.quantity,
          reason: `Anulación de despacho (${dispatch.date})`
        });
      } else {
        await inventoryService.adjustStock(c.itemId, {
          type: 'in',
          amount: c.quantity,
          reason: `Anulación de despacho (${dispatch.date})`
        });
      }
    }

    return this.memoryDispatches.delete(dispatchId);
  }
}

export const productsService = new ProductsService();

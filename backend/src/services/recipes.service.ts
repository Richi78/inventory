import { Prisma } from '@prisma/client';
import type {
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
  PaginatedDailyDispatchesResult,
  DispatchReportProductRow,
  DispatchReportUnitTotal,
  DispatchReportConsumptionRow,
  DispatchReportResult
} from '../types/products.js';
import { inventoryService } from './inventory.service.js';
import { getPrisma } from '../db/index.js';
import { productsMemoryStore, round2, type MemoryProduct } from './productsStore.shared.js';
import { AppError } from '../utils/AppError.js';

export class RecipesService {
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

    return Array.from(productsMemoryStore.memoryProducts.values()).map(p =>
      this.mapMemoryProduct(p, itemMap)
    );
  }

  private mapMemoryProduct(p: MemoryProduct, itemMap: Map<string, any>): ProductDetail {
    const ss = p.storedStockId ? productsMemoryStore.memoryStoredStock.get(p.storedStockId) : undefined;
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
          const stored = productsMemoryStore.memoryStoredStock.get(ing.storedStockId);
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
  }

  public async getProductsByIds(ids: string[]): Promise<ProductDetail[]> {
    const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
    if (uniqueIds.length === 0) return [];

    const prisma = getPrisma();
    if (prisma) {
      const prods = await prisma.product.findMany({
        where: { id: { in: uniqueIds } },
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

      return prods.map(p => this.mapPrismaProduct(p));
    }

    const items = await inventoryService.getAll();
    const itemMap = new Map(items.map(i => [i.id, i]));
    const result: ProductDetail[] = [];
    for (const id of uniqueIds) {
      const p = productsMemoryStore.memoryProducts.get(id);
      if (p) result.push(this.mapMemoryProduct(p, itemMap));
    }
    return result;
  }

  public async getProductById(id: string): Promise<ProductDetail | undefined> {
    const prisma = getPrisma();
    if (prisma) {
      const prod = await prisma.product.findUnique({
        where: { id },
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
      return prod ? this.mapPrismaProduct(prod) : undefined;
    }

    const all = await this.getAllProducts();
    return all.find(p => p.id === id);
  }

  public async createProduct(dto: CreateProductDTO): Promise<ProductDetail> {
    const prisma = getPrisma();
    const type: ProductType = dto.type === 'dispatch' ? 'dispatch' : 'base';
    const sellableDirectly = type === 'base' ? dto.sellableDirectly ?? true : false;

    if (prisma) {
      let created: any;
      try {
        created = await prisma.$transaction(async tx => {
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
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
          throw new AppError('Uno o más insumos o elaborados seleccionados no existen.', 400);
        }
        throw error;
      }

      return this.mapPrismaProduct(created);
    }

    // Fallback en memoria
    const id = `prod-${Date.now()}`;
    let storedStockId: string | null = null;
    if (type === 'base') {
      storedStockId = `ss-${Date.now()}`;
      const now = new Date().toISOString();
      productsMemoryStore.memoryStoredStock.set(storedStockId, {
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

    productsMemoryStore.memoryProducts.set(id, newProd);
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
          const currentSs = await tx.storedStock.findUnique({ where: { id: existing.storedStockId } });
          if (currentSs && currentSs.quantity > 0) {
            throw new Error(
              `No se puede cambiar '${existing.name}' a producto de despacho porque aún tiene ${round2(currentSs.quantity)} ${currentSs.unit} en Stock Almacenado.`
            );
          }

          const [usedInRecipes, movementsCount, prodConsCount, dispConsCount] = await Promise.all([
            tx.productIngredient.count({
              where: { storedStockId: existing.storedStockId, productId: { not: id } }
            }),
            tx.storedStockMovement.count({ where: { storedStockId: existing.storedStockId } }),
            tx.productionOrderConsumption.count({ where: { storedStockId: existing.storedStockId } }),
            tx.dispatchOrderConsumption.count({ where: { storedStockId: existing.storedStockId } })
          ]);

          if (usedInRecipes > 0) {
            throw new Error(
              `No se puede cambiar '${existing.name}' a producto de despacho porque otras recetas la usan como ingrediente base.`
            );
          }
          if (movementsCount > 0 || prodConsCount > 0 || dispConsCount > 0) {
            throw new Error(
              `No se puede cambiar '${existing.name}' a producto de despacho porque ya tiene historial de movimientos o consumos. Crea una nueva receta de despacho.`
            );
          }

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
      }).catch(error => {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
          throw new AppError('Uno o más insumos o elaborados seleccionados no existen.', 400);
        }
        throw error;
      });

      return this.getProductById(id);
    }

    // Fallback en memoria
    const existing = productsMemoryStore.memoryProducts.get(id);
    if (!existing) return undefined;

    const nextType: ProductType = dto.type ?? existing.type;
    if (dto.ingredients) {
      this.validateNoCircularIngredients(
        Array.from(productsMemoryStore.memoryProducts.values()),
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
        productsMemoryStore.memoryStoredStock.set(ssId, {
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
        const ss = productsMemoryStore.memoryStoredStock.get(existing.storedStockId);
        if (ss) {
          ss.productName = existing.name;
          ss.sellableDirectly = existing.sellableDirectly;
          ss.unit = existing.yieldUnit;
          ss.updatedAt = new Date().toISOString();
        }
      }
    } else if (existing.storedStockId) {
      const ss = productsMemoryStore.memoryStoredStock.get(existing.storedStockId);
      if (ss && ss.quantity > 0) {
        throw new Error(
          `No se puede cambiar '${existing.name}' a producto de despacho porque aún tiene ${round2(ss.quantity)} ${ss.unit} en Stock Almacenado.`
        );
      }
      for (const other of productsMemoryStore.memoryProducts.values()) {
        if (other.id !== id && other.ingredients.some(ing => ing.storedStockId === existing.storedStockId)) {
          throw new Error(
            `No se puede cambiar '${existing.name}' a producto de despacho porque otras recetas la usan como ingrediente base.`
          );
        }
      }
      productsMemoryStore.memoryStoredStock.delete(existing.storedStockId);
      existing.storedStockId = null;
    }

    productsMemoryStore.memoryProducts.set(id, existing);
    return this.getProductById(id);
  }

  public async deleteProduct(id: string): Promise<boolean> {
    const prisma = getPrisma();

    if (prisma) {
      const existing = await prisma.product.findUnique({
        where: { id },
        include: { storedStock: true }
      });
      if (!existing) return false;

      const [orderItemsCount, dispatchItemsCount] = await Promise.all([
        prisma.productionOrderItem.count({ where: { productId: id } }),
        prisma.dispatchOrderItem.count({ where: { productId: id } })
      ]);

      if (orderItemsCount > 0 || dispatchItemsCount > 0) {
        throw new Error(
          `No se puede eliminar '${existing.name}' porque tiene historial de producción o despachos.`
        );
      }

      if (existing.storedStock) {
        const ssId = existing.storedStock.id;
        const [usedInRecipes, movementsCount, prodConsCount, dispConsCount] = await Promise.all([
          prisma.productIngredient.count({ where: { storedStockId: ssId } }),
          prisma.storedStockMovement.count({ where: { storedStockId: ssId } }),
          prisma.productionOrderConsumption.count({ where: { storedStockId: ssId } }),
          prisma.dispatchOrderConsumption.count({ where: { storedStockId: ssId } })
        ]);
        if (usedInRecipes > 0) {
          throw new Error(
            `No se puede eliminar '${existing.name}' porque otras recetas la usan como ingrediente base.`
          );
        }
        if (movementsCount > 0 || prodConsCount > 0 || dispConsCount > 0 || existing.storedStock.quantity > 0) {
          throw new Error(
            `No se puede eliminar '${existing.name}' porque tiene stock o movimientos registrados en Stock Almacenado.`
          );
        }
      }

      try {
        await prisma.$transaction(async tx => {
          if (existing.storedStock) {
            await tx.storedStock.delete({ where: { id: existing.storedStock.id } });
          }
          await tx.product.delete({ where: { id } });
        });
        return true;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
          if (error.code === 'P2025') {
            return false;
          }
          if (error.code === 'P2003') {
            throw new AppError(
              `No se puede eliminar '${existing.name}' porque está siendo utilizada en otras recetas o registros históricos.`,
              400
            );
          }
        }
        throw error;
      }
    }

    const existingMem = productsMemoryStore.memoryProducts.get(id);
    if (!existingMem) return false;
    if (existingMem.storedStockId) {
      for (const other of productsMemoryStore.memoryProducts.values()) {
        if (other.id !== id && other.ingredients.some(ing => ing.storedStockId === existingMem.storedStockId)) {
          throw new Error(
            `No se puede eliminar '${existingMem.name}' porque otras recetas la usan como ingrediente base.`
          );
        }
      }
      productsMemoryStore.memoryStoredStock.delete(existingMem.storedStockId);
    }
    return productsMemoryStore.memoryProducts.delete(id);
  }

  // --------------------------------------------------------------------------
  // ORDEN DEL DÍA / PRODUCCIÓN
  // --------------------------------------------------------------------------
}

export const recipesService = new RecipesService();

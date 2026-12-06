import {
  ProductType,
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

interface MemoryProduct extends Omit<SeedProduct, 'outputItemId'> {
  type: ProductType;
  sellableDirectly: boolean;
  outputItemId: string | null;
}

class ProductsService {
  private memoryProducts: Map<string, MemoryProduct> = new Map();
  private memoryOrders: Map<string, ProductionOrderDetail> = new Map();
  private memoryDispatches: Map<string, DispatchOrderDetail> = new Map();

  constructor() {
    for (const p of seedProducts) {
      this.memoryProducts.set(p.id, {
        ...p,
        type: p.type,
        sellableDirectly: p.sellableDirectly,
        outputItemId: p.outputItemId ?? null
      });
    }
  }

  private validateNoCircularIngredients(
    allProducts: Array<{ id: string; outputItemId?: string | null; ingredients: Array<{ itemId: string }> }>,
    targetOutputItemId: string | null | undefined,
    ingredientItemIds: string[]
  ): void {
    if (!targetOutputItemId) return;

    const outputToProduct = new Map<string, { id: string; ingredients: Array<{ itemId: string }> }>();
    for (const prod of allProducts) {
      if (prod.outputItemId) {
        outputToProduct.set(prod.outputItemId, prod);
      }
    }

    const visited = new Set<string>();
    const stack = [...ingredientItemIds];

    while (stack.length > 0) {
      const itemId = stack.pop()!;
      if (itemId === targetOutputItemId) {
        throw new Error('Dependencia circular detectada: una receta no puede usarse a sí misma como ingrediente.');
      }
      if (visited.has(itemId)) continue;
      visited.add(itemId);

      const upstreamProduct = outputToProduct.get(itemId);
      if (upstreamProduct) {
        for (const ing of upstreamProduct.ingredients) {
          stack.push(ing.itemId);
        }
      }
    }
  }

  private async ensureOutputItemPrisma(
    tx: any,
    product: { id: string; name: string; yieldUnit: string; outputItemId?: string | null }
  ): Promise<string> {
    if (product.outputItemId) {
      const existingItem = await tx.item.findUnique({ where: { id: product.outputItemId } });
      if (existingItem) {
        return existingItem.id;
      }
    }

    const createdItem = await tx.item.create({
      data: {
        name: product.name,
        category: 'Elaborado',
        quantity: 0,
        unit: product.yieldUnit,
        minThreshold: 0,
        maxThreshold: 0
      }
    });

    await tx.product.update({
      where: { id: product.id },
      data: { outputItemId: createdItem.id }
    });

    return createdItem.id;
  }

  // --------------------------------------------------------------------------
  // PRODUCTOS (RECETAS)
  // --------------------------------------------------------------------------

  public async getAllProducts(): Promise<ProductDetail[]> {
    const prisma = getPrisma();

    if (prisma) {
      const prods = await prisma.product.findMany({
        include: {
          outputItem: true,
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
        type: (p.type === 'dispatch' ? 'dispatch' : 'base') as ProductType,
        sellableDirectly: p.type === 'dispatch' ? false : Boolean(p.sellableDirectly),
        outputItemId: p.outputItemId ?? null,
        storedStock: p.outputItem ? round2(p.outputItem.quantity) : undefined,
        yieldQuantity: p.yieldQuantity,
        yieldUnit: p.yieldUnit,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
        ingredients: p.ingredients.map(ing => ({
          id: ing.id,
          itemId: ing.itemId,
          itemName: ing.item.name,
          itemUnit: ing.item.unit,
          itemCategory: ing.item.category,
          quantity: ing.quantity
        }))
      }));
    }

    // Fallback en memoria
    const items = await inventoryService.getAll();
    const itemMap = new Map(items.map(i => [i.id, i]));

    return Array.from(this.memoryProducts.values()).map(p => {
      const outItem = p.outputItemId ? itemMap.get(p.outputItemId) : undefined;
      return {
        id: p.id,
        name: p.name,
        type: p.type,
        sellableDirectly: p.type === 'dispatch' ? false : p.sellableDirectly,
        outputItemId: p.outputItemId,
        storedStock: outItem ? round2(outItem.quantity) : undefined,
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
        let outputItemId: string | null = null;
        if (type === 'base') {
          const createdItem = await tx.item.create({
            data: {
              name: dto.name.trim(),
              category: 'Elaborado',
              quantity: 0,
              unit: dto.yieldUnit.trim(),
              minThreshold: 0,
              maxThreshold: 0
            }
          });
          outputItemId = createdItem.id;
        }

        return tx.product.create({
          data: {
            name: dto.name.trim(),
            type,
            sellableDirectly,
            outputItemId,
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
            outputItem: true,
            ingredients: {
              include: { item: true }
            }
          }
        });
      });

      return {
        id: created.id,
        name: created.name,
        type: (created.type === 'dispatch' ? 'dispatch' : 'base') as ProductType,
        sellableDirectly: created.type === 'dispatch' ? false : Boolean(created.sellableDirectly),
        outputItemId: created.outputItemId ?? null,
        storedStock: created.outputItem ? round2(created.outputItem.quantity) : undefined,
        yieldQuantity: created.yieldQuantity,
        yieldUnit: created.yieldUnit,
        createdAt: created.createdAt.toISOString(),
        updatedAt: created.updatedAt.toISOString(),
        ingredients: created.ingredients.map(ing => ({
          id: ing.id,
          itemId: ing.itemId,
          itemName: ing.item.name,
          itemUnit: ing.item.unit,
          itemCategory: ing.item.category,
          quantity: ing.quantity
        }))
      };
    }

    // Fallback en memoria
    const id = `prod-${Date.now()}`;
    let outputItemId: string | null = null;
    if (type === 'base') {
      const createdItem = await inventoryService.create({
        name: dto.name.trim(),
        category: 'Elaborado',
        quantity: 0,
        unit: dto.yieldUnit.trim(),
        minThreshold: 0,
        maxThreshold: 0
      });
      outputItemId = createdItem.id;
    }

    const newProd: MemoryProduct = {
      id,
      name: dto.name.trim(),
      type,
      sellableDirectly,
      outputItemId,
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
          nextType === 'base' ? existing.outputItemId : null,
          dto.ingredients.map(i => i.itemId)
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
          if (!existing.outputItemId) {
            const createdItem = await tx.item.create({
              data: {
                name: (dto.name ?? existing.name).trim(),
                category: 'Elaborado',
                quantity: 0,
                unit: (dto.yieldUnit ?? existing.yieldUnit).trim(),
                minThreshold: 0,
                maxThreshold: 0
              }
            });
            updateData.outputItemId = createdItem.id;
          } else if (dto.name !== undefined || dto.yieldUnit !== undefined) {
            await tx.item.update({
              where: { id: existing.outputItemId },
              data: {
                ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
                ...(dto.yieldUnit !== undefined ? { unit: dto.yieldUnit.trim() } : {})
              }
            });
          }
        } else if (existing.outputItemId) {
          updateData.outputItemId = null;
        }

        if (dto.ingredients) {
          await tx.productIngredient.deleteMany({ where: { productId: id } });
          updateData.ingredients = {
            create: dto.ingredients.map(ing => ({
              itemId: ing.itemId,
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
        nextType === 'base' ? existing.outputItemId : null,
        dto.ingredients.map(i => i.itemId)
      );
    }

    existing.type = nextType;
    existing.sellableDirectly =
      nextType === 'dispatch' ? false : dto.sellableDirectly ?? existing.sellableDirectly;
    if (dto.name !== undefined) existing.name = dto.name.trim();
    if (dto.yieldQuantity !== undefined) existing.yieldQuantity = dto.yieldQuantity;
    if (dto.yieldUnit !== undefined) existing.yieldUnit = dto.yieldUnit.trim();
    if (dto.ingredients !== undefined) existing.ingredients = dto.ingredients.map(i => ({ ...i }));

    if (nextType === 'base' && !existing.outputItemId) {
      const createdItem = await inventoryService.create({
        name: existing.name,
        category: 'Elaborado',
        quantity: 0,
        unit: existing.yieldUnit,
        minThreshold: 0,
        maxThreshold: 0
      });
      existing.outputItemId = createdItem.id;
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
        itemCategory: it?.category,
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

        // 2. Descontar insumos/ingredientes y registrar consumos
        for (const req of calc.requirements) {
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

        // 3. Sumar lo almacenado al Stock Almacenado (Item 'Elaborado')
        for (const l of normalizedLines) {
          if (l.storedQuantity <= 0) continue;
          const outputItemId = await this.ensureOutputItemPrisma(tx, l.product);
          const outItem = await tx.item.findUnique({ where: { id: outputItemId } });
          const prevQty = outItem ? outItem.quantity : 0;
          const nextQty = round2(prevQty + l.storedQuantity);

          await tx.item.update({
            where: { id: outputItemId },
            data: { quantity: nextQty }
          });

          await tx.stockMovement.create({
            data: {
              itemId: outputItemId,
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

    for (const l of normalizedLines) {
      if (l.storedQuantity > 0 && l.product.outputItemId) {
        await inventoryService.adjustStock(l.product.outputItemId, {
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
      consumptions: o.consumptions.map((c: any) => ({
        itemId: c.itemId,
        itemName: c.item.name,
        itemUnit: c.item.unit,
        quantity: round2(c.quantity)
      }))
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
            include: { item: true }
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
          consumptions: { include: { item: true } }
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
          select: { id: true, outputItem: { select: { quantity: true } } }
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
          p.outputItem ? round2(p.outputItem.quantity) : null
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
          items: { include: { product: true } },
          consumptions: true,
          linkedDispatches: true
        }
      });

      if (!order) return false;

      // Devolver los insumos al inventario y revertir el stock almacenado producido en una transacción
      await prisma.$transaction(async tx => {
        for (const c of order.consumptions) {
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

        for (const it of order.items) {
          if (it.storedQuantity > 0 && it.product.outputItemId) {
            const outItem = await tx.item.findUnique({ where: { id: it.product.outputItemId } });
            if (outItem) {
              const nextQty = round2(Math.max(0, outItem.quantity - it.storedQuantity));
              const deducted = round2(Math.min(outItem.quantity, it.storedQuantity));
              await tx.item.update({
                where: { id: outItem.id },
                data: { quantity: nextQty }
              });

              await tx.stockMovement.create({
                data: {
                  itemId: outItem.id,
                  type: 'out',
                  amount: deducted,
                  previousQuantity: round2(outItem.quantity),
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
      await inventoryService.adjustStock(c.itemId, {
        type: 'in',
        amount: c.quantity,
        reason: `Anulación de orden (${order.date})`
      });
    }

    for (const it of order.items) {
      const prod = this.memoryProducts.get(it.productId);
      if (it.storedQuantity > 0 && prod?.outputItemId) {
        await inventoryService.adjustStock(prod.outputItemId, {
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
    const inventory = await inventoryService.getAll();
    const inventoryMap = new Map(inventory.map(i => [i.id, i]));

    const neededMap = new Map<string, number>();
    const missingOutputProducts = new Map<string, { name: string; unit: string; needed: number }>();

    for (const line of items) {
      if (line.quantity <= 0) continue;
      const product = prodMap.get(line.productId);
      if (!product) continue;

      if (product.type === 'dispatch') {
        const factor = product.yieldQuantity > 0 ? line.quantity / product.yieldQuantity : line.quantity;
        for (const ing of product.ingredients) {
          const currentNeeded = neededMap.get(ing.itemId) || 0;
          neededMap.set(ing.itemId, currentNeeded + ing.quantity * factor);
        }
      } else {
        if (!product.sellableDirectly) {
          throw new Error(
            `El producto '${product.name}' es una base interna y no se despacha directamente.`
          );
        }
        if (product.outputItemId && inventoryMap.has(product.outputItemId)) {
          const currentNeeded = neededMap.get(product.outputItemId) || 0;
          neededMap.set(product.outputItemId, currentNeeded + line.quantity);
        } else {
          const prev = missingOutputProducts.get(product.id);
          missingOutputProducts.set(product.id, {
            name: product.name,
            unit: product.yieldUnit,
            needed: round2((prev?.needed ?? 0) + line.quantity)
          });
        }
      }
    }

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
        itemCategory: it?.category,
        needed: round2(needed),
        available: round2(available),
        remaining: round2(remaining),
        shortage: round2(shortage),
        isShort
      });
    }

    for (const [prodId, info] of missingOutputProducts.entries()) {
      shortageCount++;
      requirements.push({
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
      consumptions: d.consumptions.map((c: any) => ({
        itemId: c.itemId,
        itemName: c.item.name,
        itemUnit: c.item.unit,
        itemCategory: c.item.category,
        quantity: round2(c.quantity)
      }))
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

        return dispatch;
      });

      const full = await prisma.dispatchOrder.findUnique({
        where: { id: createdDispatch.id },
        include: {
          createdBy: { select: { id: true, name: true, username: true } },
          items: { include: { product: true } },
          consumptions: { include: { item: true } }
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
      await inventoryService.adjustStock(req.itemId, {
        type: 'out',
        amount: req.needed,
        reason: `Despacho (${dto.date})`
      });
      consumptions.push({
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
          consumptions: { include: { item: true } }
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
      await inventoryService.adjustStock(c.itemId, {
        type: 'in',
        amount: c.quantity,
        reason: `Anulación de despacho (${dispatch.date})`
      });
    }

    return this.memoryDispatches.delete(dispatchId);
  }
}

export const productsService = new ProductsService();

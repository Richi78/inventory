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
import { productsMemoryStore, round2, lockStockRows, bulkUpdateStockQuantities } from './productsStore.shared.js';
import { recipesService } from './recipes.service.js';
import { storedStockService } from './storedStock.service.js';
import { AppError } from '../utils/AppError.js';

export class OrdersService {
  public async calculateNeeds(
    items: Array<{ productId: string; recipesCount: number }>
  ): Promise<OrderCalculationResult> {
    const products = await recipesService.getProductsByIds(items.map(i => i.productId));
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
      inventoryService.getByIds(Array.from(neededItemMap.keys())),
      storedStockService.getStoredStockByIds(Array.from(neededStoredMap.keys()))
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
    const products = await recipesService.getProductsByIds(dto.items.map(i => i.productId));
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
          throw new AppError('No tienes permiso (dispatch:create) para despachar productos en el momento.', 403);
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
      // Transacción atómica en PostgreSQL con bloqueo de filas (FOR UPDATE) y escritura en bloque
      const createdOrder = await prisma.$transaction(async tx => {
        const producedProductsMap = new Map<
          string,
          { id: string; name: string; yieldUnit: string }
        >();
        for (const l of normalizedLines) {
          if (l.storedQuantity > 0) {
            producedProductsMap.set(l.product.id, {
              id: l.product.id,
              name: l.product.name,
              yieldUnit: l.product.yieldUnit
            });
          }
        }

        const producedProductIds = Array.from(producedProductsMap.keys());
        const producedStoredIdByProductId = new Map<string, string>();
        if (producedProductIds.length > 0) {
          const existingStored = await tx.storedStock.findMany({
            where: { productId: { in: producedProductIds } },
            select: { id: true, productId: true }
          });
          for (const row of existingStored) {
            producedStoredIdByProductId.set(row.productId, row.id);
          }

          const missingProducts = producedProductIds
            .filter(pid => !producedStoredIdByProductId.has(pid))
            .map(pid => producedProductsMap.get(pid)!);

          if (missingProducts.length > 0) {
            await tx.storedStock.createMany({
              data: missingProducts.map(p => ({
                productId: p.id,
                quantity: 0,
                unit: p.yieldUnit
              })),
              skipDuplicates: true
            });
            const refreshedStored = await tx.storedStock.findMany({
              where: { productId: { in: producedProductIds } },
              select: { id: true, productId: true }
            });
            for (const row of refreshedStored) {
              producedStoredIdByProductId.set(row.productId, row.id);
            }
          }
        }

        const reqItemIds = calc.requirements
          .filter(r => r.source !== 'stored_stock')
          .map(r => r.itemId);
        const reqStoredIds = calc.requirements
          .filter(r => r.source === 'stored_stock')
          .map(r => r.itemId);
        const allStoredToLock = [
          ...reqStoredIds,
          ...Array.from(producedStoredIdByProductId.values())
        ];

        const [lockedItems, lockedStored] = await Promise.all([
          lockStockRows(tx, 'items', reqItemIds),
          lockStockRows(tx, 'stored_stock', allStoredToLock)
        ]);

        if (!dto.force) {
          let txShortages = 0;
          for (const req of calc.requirements) {
            const available =
              req.source === 'stored_stock'
                ? lockedStored.get(req.itemId) ?? 0
                : lockedItems.get(req.itemId) ?? 0;
            if (req.needed > available) {
              txShortages++;
            }
          }
          if (txShortages > 0) {
            throw new AppError(
              `Faltan ${txShortages} insumo(s) en inventario para completar la orden. Marca 'Registrar de todos modos' si deseas continuar.`,
              400
            );
          }
        }

        // 1. Crear Orden de Producción con snapshot de rendimiento vigente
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
                yieldQuantity: l.product.yieldQuantity,
                yieldUnit: l.product.yieldUnit,
                usableYield: l.usableYield,
                storedQuantity: l.storedQuantity,
                dispatchedQuantity: l.dispatchedQuantity
              }))
            }
          }
        });

        const itemUpdates = new Map<string, number>();
        const storedUpdates = new Map<string, number>();
        const stockMovementsData: Prisma.StockMovementCreateManyInput[] = [];
        const storedMovementsData: Prisma.StoredStockMovementCreateManyInput[] = [];
        const consumptionsData: Prisma.ProductionOrderConsumptionCreateManyInput[] = [];

        // 2. Descontar insumos o bases almacenadas consumidas usando saldos bloqueados
        for (const req of calc.requirements) {
          if (req.source === 'stored_stock') {
            if (!lockedStored.has(req.itemId)) continue;
            const currentAvailable = lockedStored.get(req.itemId)!;
            const discount = round2(Math.min(currentAvailable, req.needed));
            const newQty = round2(Math.max(0, currentAvailable - req.needed));
            lockedStored.set(req.itemId, newQty);
            storedUpdates.set(req.itemId, newQty);

            storedMovementsData.push({
              storedStockId: req.itemId,
              type: 'out',
              amount: discount,
              previousQuantity: round2(currentAvailable),
              newQuantity: newQty,
              reason: `Horneado del día (${dto.date}) · ${outcome}`
            });

            consumptionsData.push({
              orderId: order.id,
              storedStockId: req.itemId,
              quantity: discount
            });
          } else {
            if (!lockedItems.has(req.itemId)) continue;
            const currentAvailable = lockedItems.get(req.itemId)!;
            const discount = round2(Math.min(currentAvailable, req.needed));
            const newQty = round2(Math.max(0, currentAvailable - req.needed));
            lockedItems.set(req.itemId, newQty);
            itemUpdates.set(req.itemId, newQty);

            stockMovementsData.push({
              itemId: req.itemId,
              type: 'out',
              amount: discount,
              previousQuantity: round2(currentAvailable),
              newQuantity: newQty,
              reason: `Horneado del día (${dto.date}) · ${outcome}`
            });

            consumptionsData.push({
              orderId: order.id,
              itemId: req.itemId,
              quantity: discount
            });
          }
        }

        // 3. Sumar lo almacenado a la tabla StoredStock (filas ya bloqueadas con FOR UPDATE)
        for (const l of normalizedLines) {
          if (l.storedQuantity <= 0) continue;
          const ssId = producedStoredIdByProductId.get(l.product.id);
          if (!ssId) continue;

          const prevQty = lockedStored.get(ssId) ?? 0;
          const nextQty = round2(prevQty + l.storedQuantity);
          lockedStored.set(ssId, nextQty);
          storedUpdates.set(ssId, nextQty);

          storedMovementsData.push({
            storedStockId: ssId,
            type: 'in',
            amount: l.storedQuantity,
            previousQuantity: round2(prevQty),
            newQuantity: nextQty,
            reason: `Producción (${dto.date}): ${l.product.name}`
          });
        }

        const batchOps: Array<Promise<unknown>> = [
          bulkUpdateStockQuantities(tx, 'items', itemUpdates),
          bulkUpdateStockQuantities(tx, 'stored_stock', storedUpdates)
        ];
        if (stockMovementsData.length > 0) {
          batchOps.push(tx.stockMovement.createMany({ data: stockMovementsData }));
        }
        if (storedMovementsData.length > 0) {
          batchOps.push(tx.storedStockMovement.createMany({ data: storedMovementsData }));
        }
        if (consumptionsData.length > 0) {
          batchOps.push(tx.productionOrderConsumption.createMany({ data: consumptionsData }));
        }
        await Promise.all(batchOps);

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
        await storedStockService.adjustStoredStock(req.itemId, {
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
        await storedStockService.adjustStoredStock(l.product.storedStockId, {
          type: 'in',
          amount: l.storedQuantity,
          reason: `Producción (${dto.date}): ${l.product.name}`
        });
      }
    }

    const immediateDispatches = normalizedLines.filter(l => l.dispatchedQuantity > 0);
    if (immediateDispatches.length > 0) {
      const dispatchId = `disp-${Date.now()}`;
      productsMemoryStore.memoryDispatches.set(dispatchId, {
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

    productsMemoryStore.memoryOrders.set(orderId, orderDetail);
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
        const unitYield = it.yieldQuantity ?? it.product.yieldQuantity;
        const yieldUnit = it.yieldUnit ?? it.product.yieldUnit;
        const yieldTotal = round2(unitYield * it.recipesCount);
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
          yieldUnit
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

    return Array.from(productsMemoryStore.memoryOrders.values()).sort(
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

      const sqlConditions: Prisma.Sql[] = [];
      if (options?.date) {
        sqlConditions.push(Prisma.sql`date = ${options.date}`);
      } else {
        if (options?.fromDate) sqlConditions.push(Prisma.sql`date >= ${options.fromDate}`);
        if (options?.toDate) sqlConditions.push(Prisma.sql`date <= ${options.toDate}`);
      }
      if (options?.outcome) {
        sqlConditions.push(Prisma.sql`outcome = ${options.outcome}`);
      }
      const whereSql =
        sqlConditions.length > 0
          ? Prisma.sql`WHERE ${Prisma.join(sqlConditions, ' AND ')}`
          : Prisma.empty;

      const [distinctDaysRows, totalOrders] = await Promise.all([
        prisma.$queryRaw<Array<{ count: number }>>(
          Prisma.sql`SELECT COUNT(DISTINCT date)::int AS count FROM production_orders ${whereSql}`
        ),
        prisma.productionOrder.count({ where })
      ]);

      const totalDays = Number(distinctDaysRows[0]?.count ?? 0);
      const totalPages = Math.max(1, Math.ceil(totalDays / limit));
      const safePage = Math.min(page, totalPages);
      const startIndex = (safePage - 1) * limit;

      if (totalDays === 0) {
        return {
          days: [],
          pagination: { page: safePage, limit, totalDays, totalPages, totalOrders }
        };
      }

      const pagedDates = await prisma.productionOrder.groupBy({
        by: ['date'],
        where,
        orderBy: { date: 'desc' },
        take: limit,
        skip: startIndex
      });
      const targetDates = pagedDates.map(g => g.date);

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
    directDispatchedByProduct: Map<string, number> = new Map(),
    assemblyConsumedByProduct: Map<string, number> = new Map(),
    storedStockByProduct: Map<string, number | null> = new Map(),
    baseProductMeta: Map<string, { name: string; yieldUnit: string }> = new Map()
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
          const directDispatched = round2(directDispatchedByProduct.get(it.productId) ?? 0);
          const assemblyConsumed = round2(assemblyConsumedByProduct.get(it.productId) ?? 0);
          productAgg.set(it.productId, {
            productId: it.productId,
            productName: it.productName,
            yieldUnit: it.yieldUnit,
            batchesCount: 1,
            orderIds: new Set([ord.id]),
            totalRecipes: round2(it.recipesCount),
            totalExpectedYield: round2(it.yieldTotal),
            totalUsableYield: round2(it.usableYield),
            directDispatched,
            assemblyConsumed,
            totalDispatched: round2(directDispatched + assemblyConsumed),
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

    // Incluir productos base que tuvieron salidas en el período aunque no se hayan horneado en esas fechas
    if (!range.outcome) {
      for (const [productId, meta] of baseProductMeta.entries()) {
        if (productAgg.has(productId)) continue;
        const directDispatched = round2(directDispatchedByProduct.get(productId) ?? 0);
        const assemblyConsumed = round2(assemblyConsumedByProduct.get(productId) ?? 0);
        const totalDispatched = round2(directDispatched + assemblyConsumed);
        if (totalDispatched <= 0) continue;

        productAgg.set(productId, {
          productId,
          productName: meta.name,
          yieldUnit: meta.yieldUnit,
          batchesCount: 0,
          orderIds: new Set(),
          totalRecipes: 0,
          totalExpectedYield: 0,
          totalUsableYield: 0,
          directDispatched,
          assemblyConsumed,
          totalDispatched,
          currentStoredStock: storedStockByProduct.get(productId) ?? null,
          totalLoss: 0,
          totalExtra: 0,
          efficiencyPct: 100
        });
      }
    }

    const products: ProductionReportProductRow[] = Array.from(productAgg.values())
      .map(({ orderIds: _omit, ...row }) => row)
      .sort(
        (a, b) =>
          b.totalRecipes - a.totalRecipes ||
          b.totalDispatched - a.totalDispatched ||
          a.productName.localeCompare(b.productName)
      );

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

      const [dispatchItems, dispatchStoredConsumptions, allProducts] = await Promise.all([
        prisma.dispatchOrderItem.findMany({
          where: dispatchWhere,
          select: { productId: true, quantity: true }
        }),
        prisma.dispatchOrderConsumption.findMany({
          where: {
            ...dispatchWhere,
            storedStockId: { not: null },
            purpose: 'assembly'
          },
          select: {
            quantity: true,
            storedStock: { select: { productId: true } }
          }
        }),
        prisma.product.findMany({
          select: {
            id: true,
            name: true,
            type: true,
            yieldUnit: true,
            storedStock: { select: { quantity: true } }
          }
        })
      ]);

      const directDispatchedByProduct = new Map<string, number>();
      for (const di of dispatchItems) {
        directDispatchedByProduct.set(
          di.productId,
          round2((directDispatchedByProduct.get(di.productId) ?? 0) + di.quantity)
        );
      }

      const assemblyConsumedByProduct = new Map<string, number>();
      for (const dc of dispatchStoredConsumptions) {
        const baseProductId = dc.storedStock?.productId;
        if (!baseProductId) continue;
        assemblyConsumedByProduct.set(
          baseProductId,
          round2((assemblyConsumedByProduct.get(baseProductId) ?? 0) + dc.quantity)
        );
      }

      const storedStockByProduct = new Map<string, number | null>();
      const baseProductMeta = new Map<string, { name: string; yieldUnit: string }>();
      for (const p of allProducts) {
        storedStockByProduct.set(
          p.id,
          p.storedStock ? round2(p.storedStock.quantity) : null
        );
        if (p.type === 'base') {
          baseProductMeta.set(p.id, { name: p.name, yieldUnit: p.yieldUnit });
        }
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
          const unitYield = it.yieldQuantity ?? it.product.yieldQuantity;
          const yieldUnit = it.yieldUnit ?? it.product.yieldUnit;
          const yieldTotal = round2(unitYield * it.recipesCount);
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
            yieldUnit
          };
        })
      }));

      return this.buildProductionReport(
        mapped,
        { fromDate, toDate, outcome },
        directDispatchedByProduct,
        assemblyConsumedByProduct,
        storedStockByProduct,
        baseProductMeta
      );
    }

    // Fallback en memoria
    let allOrders = await this.getAllOrders();
    if (fromDate) allOrders = allOrders.filter(o => o.date >= fromDate);
    if (toDate) allOrders = allOrders.filter(o => o.date <= toDate);
    if (outcome) allOrders = allOrders.filter(o => o.outcome === outcome);

    const directDispatchedByProduct = new Map<string, number>();
    const assemblyConsumedByProduct = new Map<string, number>();
    for (const d of productsMemoryStore.memoryDispatches.values()) {
      if (fromDate && d.date < fromDate) continue;
      if (toDate && d.date > toDate) continue;
      for (const it of d.items) {
        directDispatchedByProduct.set(
          it.productId,
          round2((directDispatchedByProduct.get(it.productId) ?? 0) + it.quantity)
        );
      }
      for (const c of d.consumptions) {
        if (c.source === 'stored_stock' && c.purpose !== 'direct') {
          const st = productsMemoryStore.memoryStoredStock.get(c.itemId);
          if (st) {
            assemblyConsumedByProduct.set(
              st.productId,
              round2((assemblyConsumedByProduct.get(st.productId) ?? 0) + c.quantity)
            );
          }
        }
      }
    }

    const storedStockByProduct = new Map<string, number | null>();
    const baseProductMeta = new Map<string, { name: string; yieldUnit: string }>();
    const prods = await recipesService.getAllProducts();
    for (const p of prods) {
      storedStockByProduct.set(p.id, p.storedStock ?? null);
      if (p.type === 'base') {
        baseProductMeta.set(p.id, { name: p.name, yieldUnit: p.yieldUnit });
      }
    }

    return this.buildProductionReport(
      allOrders,
      { fromDate, toDate, outcome },
      directDispatchedByProduct,
      assemblyConsumedByProduct,
      storedStockByProduct,
      baseProductMeta
    );
  }

  public async getOrderById(id: string): Promise<ProductionOrderDetail | undefined> {
    const prisma = getPrisma();
    if (prisma) {
      const order = await prisma.productionOrder.findUnique({
        where: { id },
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
      return order ? this.mapPrismaOrder(order) : undefined;
    }
    return productsMemoryStore.memoryOrders.get(id);
  }

  public async undoOrder(
    orderId: string,
    options?: { canUndoDispatch?: boolean }
  ): Promise<boolean> {
    const prisma = getPrisma();

    if (prisma) {
      // Devolver los insumos/bases consumidas y revertir el stock almacenado producido en una transacción
      return prisma.$transaction(async tx => {
        const lockedOrder = await tx.$queryRaw<Array<{ id: string }>>(
          Prisma.sql`SELECT id FROM production_orders WHERE id = ${orderId} FOR UPDATE`
        );
        if (lockedOrder.length === 0) return false;

        const order = await tx.productionOrder.findUnique({
          where: { id: orderId },
          include: {
            items: { include: { product: { include: { storedStock: true } } } },
            consumptions: true,
            linkedDispatches: true
          }
        });

        if (!order) return false;

        if (order.linkedDispatches.length > 0 && options?.canUndoDispatch === false) {
          throw new AppError(
            'Esta tanda incluye un despacho inmediato; necesitas el permiso dispatch:undo para anularla.',
            403
          );
        }

        const storedToLock: string[] = [];
        const itemsToLock: string[] = [];
        for (const c of order.consumptions) {
          if (c.storedStockId) storedToLock.push(c.storedStockId);
          else if (c.itemId) itemsToLock.push(c.itemId);
        }
        for (const it of order.items) {
          const ssId = it.product.storedStock?.id;
          if (it.storedQuantity > 0 && ssId) storedToLock.push(ssId);
        }

        const [lockedItems, lockedStored] = await Promise.all([
          lockStockRows(tx, 'items', itemsToLock),
          lockStockRows(tx, 'stored_stock', storedToLock)
        ]);

        // Agregar por storedStockId para validar correctamente incluso si hay líneas duplicadas del mismo producto
        const requiredStoredRevert = new Map<string, { total: number; productName: string }>();
        for (const it of order.items) {
          const ssId = it.product.storedStock?.id;
          if (it.storedQuantity > 0 && ssId) {
            const prev = requiredStoredRevert.get(ssId);
            requiredStoredRevert.set(ssId, {
              total: round2((prev?.total ?? 0) + it.storedQuantity),
              productName: it.product.name
            });
          }
        }

        // Verificar antes de revertir que el stock producido no haya sido ya despachado/retirado
        for (const [ssId, entry] of requiredStoredRevert.entries()) {
          if (lockedStored.has(ssId)) {
            const available = lockedStored.get(ssId)!;
            if (available + 0.0001 < entry.total) {
              throw new AppError(
                `No se puede anular la tanda porque parte del stock producido de '${entry.productName}' ya fue despachado o retirado (disponible: ${round2(available)}, requerido para revertir: ${round2(entry.total)}). Anula primero los despachos relacionados.`,
                400
              );
            }
          }
        }

        const itemUpdates = new Map<string, number>();
        const storedUpdates = new Map<string, number>();
        const stockMovementsData: Prisma.StockMovementCreateManyInput[] = [];
        const storedMovementsData: Prisma.StoredStockMovementCreateManyInput[] = [];

        for (const c of order.consumptions) {
          if (c.storedStockId && lockedStored.has(c.storedStockId)) {
            const prevQty = lockedStored.get(c.storedStockId)!;
            const restoredQty = round2(prevQty + c.quantity);
            lockedStored.set(c.storedStockId, restoredQty);
            storedUpdates.set(c.storedStockId, restoredQty);

            storedMovementsData.push({
              storedStockId: c.storedStockId,
              type: 'in',
              amount: round2(c.quantity),
              previousQuantity: round2(prevQty),
              newQuantity: restoredQty,
              reason: `Anulación de orden (${order.date})`
            });
          } else if (c.itemId && lockedItems.has(c.itemId)) {
            const prevQty = lockedItems.get(c.itemId)!;
            const restoredQty = round2(prevQty + c.quantity);
            lockedItems.set(c.itemId, restoredQty);
            itemUpdates.set(c.itemId, restoredQty);

            stockMovementsData.push({
              itemId: c.itemId,
              type: 'in',
              amount: round2(c.quantity),
              previousQuantity: round2(prevQty),
              newQuantity: restoredQty,
              reason: `Anulación de orden (${order.date})`
            });
          }
        }

        for (const it of order.items) {
          const ssId = it.product.storedStock?.id;
          if (it.storedQuantity > 0 && ssId && lockedStored.has(ssId)) {
            const prevQty = lockedStored.get(ssId)!;
            const nextQty = round2(Math.max(0, prevQty - it.storedQuantity));
            lockedStored.set(ssId, nextQty);
            storedUpdates.set(ssId, nextQty);

            storedMovementsData.push({
              storedStockId: ssId,
              type: 'out',
              amount: round2(it.storedQuantity),
              previousQuantity: round2(prevQty),
              newQuantity: nextQty,
              reason: `Anulación de producción (${order.date}): ${it.product.name}`
            });
          }
        }

        const batchOps: Array<Promise<unknown>> = [
          bulkUpdateStockQuantities(tx, 'items', itemUpdates),
          bulkUpdateStockQuantities(tx, 'stored_stock', storedUpdates)
        ];
        if (stockMovementsData.length > 0) {
          batchOps.push(tx.stockMovement.createMany({ data: stockMovementsData }));
        }
        if (storedMovementsData.length > 0) {
          batchOps.push(tx.storedStockMovement.createMany({ data: storedMovementsData }));
        }
        await Promise.all(batchOps);

        if (order.linkedDispatches.length > 0) {
          await tx.dispatchOrder.deleteMany({
            where: { sourceProductionOrderId: orderId }
          });
        }

        // Eliminar orden (consumptions e items se eliminan por cascade)
        await tx.productionOrder.delete({
          where: { id: orderId }
        });

        return true;
      });
    }

    // Fallback en memoria
    const order = productsMemoryStore.memoryOrders.get(orderId);
    if (!order) return false;

    const hasLinkedDispatch = Array.from(productsMemoryStore.memoryDispatches.values()).some(
      d => d.sourceProductionOrderId === orderId
    );
    if (hasLinkedDispatch && options?.canUndoDispatch === false) {
      throw new AppError(
        'Esta tanda incluye un despacho inmediato; necesitas el permiso dispatch:undo para anularla.',
        403
      );
    }

    const requiredStoredRevertMem = new Map<string, { total: number; productName: string }>();
    for (const it of order.items) {
      const prod = productsMemoryStore.memoryProducts.get(it.productId);
      if (it.storedQuantity > 0 && prod?.storedStockId) {
        const prev = requiredStoredRevertMem.get(prod.storedStockId);
        requiredStoredRevertMem.set(prod.storedStockId, {
          total: round2((prev?.total ?? 0) + it.storedQuantity),
          productName: it.productName
        });
      }
    }
    for (const [ssId, entry] of requiredStoredRevertMem.entries()) {
      const ss = productsMemoryStore.memoryStoredStock.get(ssId);
      const available = ss ? ss.quantity : 0;
      if (available + 0.0001 < entry.total) {
        throw new AppError(
          `No se puede anular la tanda porque parte del stock producido de '${entry.productName}' ya fue despachado o retirado.`,
          400
        );
      }
    }

    for (const c of order.consumptions) {
      if (productsMemoryStore.memoryStoredStock.has(c.itemId)) {
        await storedStockService.adjustStoredStock(c.itemId, {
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
      const prod = productsMemoryStore.memoryProducts.get(it.productId);
      if (it.storedQuantity > 0 && prod?.storedStockId) {
        await storedStockService.adjustStoredStock(prod.storedStockId, {
          type: 'out',
          amount: it.storedQuantity,
          reason: `Anulación de producción (${order.date}): ${it.productName}`
        });
      }
    }

    for (const [dId, d] of productsMemoryStore.memoryDispatches.entries()) {
      if (d.sourceProductionOrderId === orderId) {
        productsMemoryStore.memoryDispatches.delete(dId);
      }
    }

    return productsMemoryStore.memoryOrders.delete(orderId);
  }

  // --------------------------------------------------------------------------
  // DESPACHOS / PEDIDOS
  // --------------------------------------------------------------------------
}

export const ordersService = new OrdersService();

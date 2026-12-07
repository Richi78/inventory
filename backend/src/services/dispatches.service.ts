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

export class DispatchesService {
  public async calculateDispatchNeeds(
    items: Array<{ productId: string; quantity: number }>
  ): Promise<OrderCalculationResult> {
    const products = await recipesService.getProductsByIds(items.map(i => i.productId));
    const prodMap = new Map(products.map(p => [p.id, p]));

    const neededItemMap = new Map<string, number>();
    const candidateStoredIds = new Set<string>();

    for (const line of items) {
      if (line.quantity <= 0) continue;
      const product = prodMap.get(line.productId);
      if (!product) continue;

      if (product.type === 'dispatch') {
        const factor = product.yieldQuantity > 0 ? line.quantity / product.yieldQuantity : line.quantity;
        for (const ing of product.ingredients) {
          if (ing.source === 'stored_stock' && ing.storedStockId) {
            candidateStoredIds.add(ing.storedStockId);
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
        if (product.storedStockId) {
          candidateStoredIds.add(product.storedStockId);
        }
      }
    }

    const [inventory, storedList] = await Promise.all([
      inventoryService.getByIds(Array.from(neededItemMap.keys())),
      storedStockService.getStoredStockByIds(Array.from(candidateStoredIds))
    ]);
    const inventoryMap = new Map(inventory.map(i => [i.id, i]));
    const storedMap = new Map(storedList.map(s => [s.id, s]));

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
          }
        }
      } else {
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
            purpose: c.purpose === 'direct' ? ('direct' as const) : ('assembly' as const),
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
    const products = await recipesService.getProductsByIds(dto.items.map(i => i.productId));
    const prodMap = new Map(products.map(p => [p.id, p]));

    const directStoredNeeded = new Map<string, number>();
    const assemblyStoredNeeded = new Map<string, number>();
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
      if (line.quantity <= 0) continue;
      if (product.type === 'base' && product.storedStockId) {
        directStoredNeeded.set(
          product.storedStockId,
          round2((directStoredNeeded.get(product.storedStockId) ?? 0) + line.quantity)
        );
      } else if (product.type === 'dispatch') {
        const factor = product.yieldQuantity > 0 ? line.quantity / product.yieldQuantity : line.quantity;
        for (const ing of product.ingredients) {
          if (ing.source === 'stored_stock' && ing.storedStockId) {
            assemblyStoredNeeded.set(
              ing.storedStockId,
              round2((assemblyStoredNeeded.get(ing.storedStockId) ?? 0) + ing.quantity * factor)
            );
          }
        }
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
        const reqItemIds = calc.requirements
          .filter(r => !r.itemId.startsWith('missing-output-') && r.source !== 'stored_stock')
          .map(r => r.itemId);
        const reqStoredIds = calc.requirements
          .filter(r => !r.itemId.startsWith('missing-output-') && r.source === 'stored_stock')
          .map(r => r.itemId);

        const [lockedItems, lockedStored] = await Promise.all([
          lockStockRows(tx, 'items', reqItemIds),
          lockStockRows(tx, 'stored_stock', reqStoredIds)
        ]);

        if (!dto.force) {
          let txShortages = 0;
          for (const req of calc.requirements) {
            if (req.itemId.startsWith('missing-output-')) {
              txShortages++;
              continue;
            }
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
              `Faltan ${txShortages} elemento(s) entre stock almacenado e insumos para este despacho. Marca 'Registrar de todos modos' si deseas continuar.`,
              400
            );
          }
        }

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

        const itemUpdates = new Map<string, number>();
        const storedUpdates = new Map<string, number>();
        const stockMovementsData: Prisma.StockMovementCreateManyInput[] = [];
        const storedMovementsData: Prisma.StoredStockMovementCreateManyInput[] = [];
        const consumptionsData: Prisma.DispatchOrderConsumptionCreateManyInput[] = [];

        for (const req of calc.requirements) {
          if (req.itemId.startsWith('missing-output-')) continue;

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
              reason: `Despacho (${dto.date})${dto.reference ? ` · ${dto.reference}` : ''}`
            });

            const directTarget = directStoredNeeded.get(req.itemId) ?? 0;
            const directDiscount = round2(Math.min(discount, directTarget));
            const assemblyDiscount = round2(Math.max(0, discount - directDiscount));

            if (directDiscount > 0) {
              consumptionsData.push({
                dispatchId: dispatch.id,
                storedStockId: req.itemId,
                purpose: 'direct',
                quantity: directDiscount
              });
            }
            if (assemblyDiscount > 0 || (directDiscount === 0 && discount === 0)) {
              consumptionsData.push({
                dispatchId: dispatch.id,
                storedStockId: req.itemId,
                purpose: 'assembly',
                quantity: assemblyDiscount
              });
            }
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
              reason: `Despacho (${dto.date})${dto.reference ? ` · ${dto.reference}` : ''}`
            });

            consumptionsData.push({
              dispatchId: dispatch.id,
              itemId: req.itemId,
              quantity: discount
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
        if (consumptionsData.length > 0) {
          batchOps.push(tx.dispatchOrderConsumption.createMany({ data: consumptionsData }));
        }
        await Promise.all(batchOps);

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
        await storedStockService.adjustStoredStock(req.itemId, {
          type: 'out',
          amount: req.needed,
          reason: `Despacho (${dto.date})`
        });
        const directTarget = directStoredNeeded.get(req.itemId) ?? 0;
        const directDiscount = round2(Math.min(discount, directTarget));
        const assemblyDiscount = round2(Math.max(0, discount - directDiscount));
        if (directDiscount > 0) {
          consumptions.push({
            source: req.source,
            purpose: 'direct',
            itemId: req.itemId,
            itemName: req.itemName,
            itemUnit: req.itemUnit,
            itemCategory: req.itemCategory,
            quantity: directDiscount
          });
        }
        if (assemblyDiscount > 0 || (directDiscount === 0 && discount === 0)) {
          consumptions.push({
            source: req.source,
            purpose: 'assembly',
            itemId: req.itemId,
            itemName: req.itemName,
            itemUnit: req.itemUnit,
            itemCategory: req.itemCategory,
            quantity: assemblyDiscount
          });
        }
      } else {
        await inventoryService.adjustStock(req.itemId, {
          type: 'out',
          amount: req.needed,
          reason: `Despacho (${dto.date})`
        });
        consumptions.push({
          source: req.source,
          itemId: req.itemId,
          itemName: req.itemName,
          itemUnit: req.itemUnit,
          itemCategory: req.itemCategory,
          quantity: round2(discount)
        });
      }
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

    productsMemoryStore.memoryDispatches.set(dispatchId, detail);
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

      const sqlConditions: Prisma.Sql[] = [];
      if (options?.date) {
        sqlConditions.push(Prisma.sql`date = ${options.date}`);
      } else {
        if (options?.fromDate) sqlConditions.push(Prisma.sql`date >= ${options.fromDate}`);
        if (options?.toDate) sqlConditions.push(Prisma.sql`date <= ${options.toDate}`);
      }
      const whereSql =
        sqlConditions.length > 0
          ? Prisma.sql`WHERE ${Prisma.join(sqlConditions, ' AND ')}`
          : Prisma.empty;

      const [distinctDaysRows, totalDispatches] = await Promise.all([
        prisma.$queryRaw<Array<{ count: number }>>(
          Prisma.sql`SELECT COUNT(DISTINCT date)::int AS count FROM dispatch_orders ${whereSql}`
        ),
        prisma.dispatchOrder.count({ where })
      ]);

      const totalDays = Number(distinctDaysRows[0]?.count ?? 0);
      const totalPages = Math.max(1, Math.ceil(totalDays / limit));
      const safePage = Math.min(page, totalPages);
      const startIndex = (safePage - 1) * limit;

      if (totalDays === 0) {
        return {
          days: [],
          pagination: { page: safePage, limit, totalDays, totalPages, totalDispatches }
        };
      }

      const pagedDates = await prisma.dispatchOrder.groupBy({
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
    let all = Array.from(productsMemoryStore.memoryDispatches.values()).sort(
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
      return prisma.$transaction(async tx => {
        const lockedDispatch = await tx.$queryRaw<Array<{ id: string }>>(
          Prisma.sql`SELECT id FROM dispatch_orders WHERE id = ${dispatchId} FOR UPDATE`
        );
        if (lockedDispatch.length === 0) return false;

        const dispatch = await tx.dispatchOrder.findUnique({
          where: { id: dispatchId },
          include: { consumptions: true }
        });

        if (!dispatch) return false;

        if (dispatch.sourceProductionOrderId) {
          throw new Error(
            'Este despacho se generó automáticamente desde una tanda de producción. Anula la tanda de producción para revertirlo.'
          );
        }

        const itemsToLock: string[] = [];
        const storedToLock: string[] = [];
        for (const c of dispatch.consumptions) {
          if (c.storedStockId) storedToLock.push(c.storedStockId);
          else if (c.itemId) itemsToLock.push(c.itemId);
        }

        const [lockedItems, lockedStored] = await Promise.all([
          lockStockRows(tx, 'items', itemsToLock),
          lockStockRows(tx, 'stored_stock', storedToLock)
        ]);

        const itemUpdates = new Map<string, number>();
        const storedUpdates = new Map<string, number>();
        const stockMovementsData: Prisma.StockMovementCreateManyInput[] = [];
        const storedMovementsData: Prisma.StoredStockMovementCreateManyInput[] = [];

        for (const c of dispatch.consumptions) {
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
              reason: `Anulación de despacho (${dispatch.date})`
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
              reason: `Anulación de despacho (${dispatch.date})`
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

        await tx.dispatchOrder.delete({
          where: { id: dispatchId }
        });

        return true;
      });
    }

    const dispatch = productsMemoryStore.memoryDispatches.get(dispatchId);
    if (!dispatch) return false;

    if (dispatch.sourceProductionOrderId) {
      throw new Error(
        'Este despacho se generó automáticamente desde una tanda de producción. Anula la tanda de producción para revertirlo.'
      );
    }

    for (const c of dispatch.consumptions) {
      if (c.source === 'stored_stock' || productsMemoryStore.memoryStoredStock.has(c.itemId)) {
        await storedStockService.adjustStoredStock(c.itemId, {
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

    return productsMemoryStore.memoryDispatches.delete(dispatchId);
  }

  public async getDispatchReport(options?: {
    fromDate?: string;
    toDate?: string;
  }): Promise<DispatchReportResult> {
    const fromDate = options?.fromDate || undefined;
    const toDate = options?.toDate || undefined;
    const prisma = getPrisma();

    let dispatches: DispatchOrderDetail[] = [];
    const productTypeById = new Map<string, ProductType>();

    if (prisma) {
      const where: any = {};
      if (fromDate || toDate) {
        where.date = {};
        if (fromDate) where.date.gte = fromDate;
        if (toDate) where.date.lte = toDate;
      }

      const [rows, prods] = await Promise.all([
        prisma.dispatchOrder.findMany({
          where,
          include: {
            createdBy: { select: { id: true, name: true, username: true } },
            items: { include: { product: true } },
            consumptions: {
              include: {
                item: true,
                storedStock: { include: { product: true } }
              }
            }
          },
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }]
        }),
        prisma.product.findMany({
          select: { id: true, type: true }
        })
      ]);

      for (const p of prods) {
        productTypeById.set(p.id, p.type === 'dispatch' ? 'dispatch' : 'base');
      }
      dispatches = rows.map(r => this.mapPrismaDispatch(r));
    } else {
      for (const p of productsMemoryStore.memoryProducts.values()) {
        productTypeById.set(p.id, p.type);
      }
      dispatches = Array.from(productsMemoryStore.memoryDispatches.values())
        .filter(d => {
          if (fromDate && d.date < fromDate) return false;
          if (toDate && d.date > toDate) return false;
          return true;
        })
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    }

    const daysSet = new Set<string>();
    const productAgg = new Map<string, DispatchReportProductRow & { dispatchIds: Set<string> }>();
    const unitAgg = new Map<string, DispatchReportUnitTotal>();
    const consumptionAgg = new Map<string, DispatchReportConsumptionRow>();

    for (const d of dispatches) {
      daysSet.add(d.date);

      for (const it of d.items) {
        const prevProd = productAgg.get(it.productId);
        if (prevProd) {
          prevProd.dispatchIds.add(d.id);
          prevProd.dispatchesCount = prevProd.dispatchIds.size;
          prevProd.totalQuantity = round2(prevProd.totalQuantity + it.quantity);
        } else {
          productAgg.set(it.productId, {
            productId: it.productId,
            productName: it.productName,
            productType: productTypeById.get(it.productId) ?? 'dispatch',
            dispatchesCount: 1,
            dispatchIds: new Set([d.id]),
            totalQuantity: round2(it.quantity),
            unit: it.unit
          });
        }

        const prevUnit = unitAgg.get(it.unit);
        if (prevUnit) {
          prevUnit.totalQuantity = round2(prevUnit.totalQuantity + it.quantity);
        } else {
          unitAgg.set(it.unit, {
            unit: it.unit,
            totalQuantity: round2(it.quantity)
          });
        }
      }

      for (const c of d.consumptions) {
        const source: IngredientSource = c.source === 'stored_stock' ? 'stored_stock' : 'item';
        const key = `${source}:${c.itemId}`;
        const prevCons = consumptionAgg.get(key);
        if (prevCons) {
          prevCons.totalConsumed = round2(prevCons.totalConsumed + c.quantity);
        } else {
          consumptionAgg.set(key, {
            source,
            itemId: c.itemId,
            itemName: c.itemName,
            itemUnit: c.itemUnit,
            itemCategory: c.itemCategory,
            totalConsumed: round2(c.quantity)
          });
        }
      }
    }

    const products: DispatchReportProductRow[] = Array.from(productAgg.values())
      .map(({ dispatchIds: _omit, ...row }) => row)
      .sort((a, b) => b.totalQuantity - a.totalQuantity || a.productName.localeCompare(b.productName));

    const unitTotals = Array.from(unitAgg.values()).sort((a, b) => a.unit.localeCompare(b.unit));

    const consumptions = Array.from(consumptionAgg.values()).sort((a, b) => {
      if (a.source !== b.source) return a.source === 'stored_stock' ? -1 : 1;
      return b.totalConsumed - a.totalConsumed || a.itemName.localeCompare(b.itemName);
    });

    return {
      range: { fromDate, toDate },
      totals: {
        daysCount: daysSet.size,
        dispatchesCount: dispatches.length,
        distinctProductsCount: products.length,
        unitTotals
      },
      products,
      consumptions,
      dispatches
    };
  }
}

export const dispatchesService = new DispatchesService();

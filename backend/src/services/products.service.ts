import {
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
  ProductionReportBatch
} from '../types/products.js';
import { seedProducts, SeedProduct } from '../data/seedProducts.js';
import { inventoryService } from './inventory.service.js';
import { getPrisma } from '../db/index.js';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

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
              create: dto.items.map(i => {
                const product = prodMap.get(i.productId);
                const expectedYield = round2((product?.yieldQuantity || 0) * i.recipesCount);
                const usableYield =
                  i.usableYield !== undefined && i.usableYield !== null
                    ? round2(i.usableYield)
                    : expectedYield;
                return {
                  productId: i.productId,
                  recipesCount: i.recipesCount,
                  usableYield
                };
              })
            }
          }
        });

        // 2. Descontar inventario y registrar consumos usando el stock más reciente dentro de la transacción
        for (const req of calc.requirements) {
          const currentItem = await tx.item.findUnique({ where: { id: req.itemId } });
          const currentAvailable = currentItem ? currentItem.quantity : req.available;
          const discount = round2(Math.min(currentAvailable, req.needed));
          const newQty = round2(Math.max(0, currentAvailable - req.needed));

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
              previousQuantity: round2(currentAvailable),
              newQuantity: newQty,
              reason: `Horneado del día (${dto.date}) · ${outcome}`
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
      outcome,
      tags,
      createdById: dto.createdById,
      createdByName: dto.createdByName,
      createdAt: new Date().toISOString(),
      items: dto.items.map(itemLine => {
        const p = prodMap.get(itemLine.productId);
        const yieldTotal = round2((p?.yieldQuantity || 0) * itemLine.recipesCount);
        const usableYield =
          itemLine.usableYield !== undefined && itemLine.usableYield !== null
            ? round2(itemLine.usableYield)
            : yieldTotal;
        return {
          productId: itemLine.productId,
          productName: p?.name || '(Producto eliminado)',
          recipesCount: itemLine.recipesCount,
          yieldTotal,
          usableYield,
          yieldUnit: p?.yieldUnit || 'unidades'
        };
      }),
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
    range: { fromDate?: string; toDate?: string; outcome?: string }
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
            yieldUnit: it.product.yieldUnit
          };
        })
      }));

      return this.buildProductionReport(mapped, { fromDate, toDate, outcome });
    }

    // Fallback en memoria
    let allOrders = await this.getAllOrders();
    if (fromDate) allOrders = allOrders.filter(o => o.date >= fromDate);
    if (toDate) allOrders = allOrders.filter(o => o.date <= toDate);
    if (outcome) allOrders = allOrders.filter(o => o.outcome === outcome);

    return this.buildProductionReport(allOrders, { fromDate, toDate, outcome });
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

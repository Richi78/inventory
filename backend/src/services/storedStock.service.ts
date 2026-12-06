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
import { getPrisma } from '../db/index.js';
import { productsMemoryStore, round2 } from './productsStore.shared.js';

export class StoredStockService {
  public async ensureStoredStockPrisma(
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

    return Array.from(productsMemoryStore.memoryStoredStock.values()).sort((a, b) =>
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

    const mem = productsMemoryStore.memoryStoredStock.get(id);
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
    productsMemoryStore.memoryStoredStock.set(id, mem);
    return { ...mem };
  }

  // --------------------------------------------------------------------------
  // PRODUCTOS (RECETAS)
  // --------------------------------------------------------------------------
}

export const storedStockService = new StoredStockService();

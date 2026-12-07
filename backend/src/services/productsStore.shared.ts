import { Prisma } from '@prisma/client';
import type {
  ProductType,
  StoredStockDetail,
  ProductionOrderDetail,
  DispatchOrderDetail
} from '../types/products.js';
import { seedProducts, SeedProduct } from '../data/seedProducts.js';

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Bloquea filas en orden determinístico (FOR UPDATE) dentro de una transacción
 * para evitar condiciones de carrera (TOCTOU) y deadlocks al descontar o revertir stock.
 */
export async function lockStockRows(
  tx: Prisma.TransactionClient,
  table: 'items' | 'stored_stock',
  ids: string[]
): Promise<Map<string, number>> {
  const uniqueSorted = Array.from(new Set(ids.filter(Boolean))).sort();
  const result = new Map<string, number>();
  if (uniqueSorted.length === 0) return result;

  const tableIdent = Prisma.raw(table);
  const rows = await tx.$queryRaw<Array<{ id: string; quantity: number }>>(
    Prisma.sql`SELECT id, quantity FROM ${tableIdent} WHERE id IN (${Prisma.join(uniqueSorted)}) ORDER BY id FOR UPDATE`
  );
  for (const row of rows) {
    result.set(row.id, Number(row.quantity));
  }
  return result;
}

/**
 * Actualiza en bloque las cantidades de múltiples filas en `items` o `stored_stock`
 * usando una sola sentencia `UPDATE ... FROM (VALUES ...)`.
 */
export async function bulkUpdateStockQuantities(
  tx: Prisma.TransactionClient,
  table: 'items' | 'stored_stock',
  updates: Map<string, number> | Array<{ id: string; quantity: number }>
): Promise<void> {
  const finalMap = new Map<string, number>();
  if (updates instanceof Map) {
    for (const [id, qty] of updates.entries()) {
      if (id) finalMap.set(id, round2(qty));
    }
  } else {
    for (const entry of updates) {
      if (entry.id) finalMap.set(entry.id, round2(entry.quantity));
    }
  }

  if (finalMap.size === 0) return;

  const tableIdent = Prisma.raw(table);
  const values = Array.from(finalMap.entries()).map(
    ([id, qty]) => Prisma.sql`(${id}::text, ${qty}::double precision)`
  );

  await tx.$executeRaw(
    Prisma.sql`UPDATE ${tableIdent} AS t SET quantity = v.quantity, updated_at = NOW() FROM (VALUES ${Prisma.join(values)}) AS v(id, quantity) WHERE t.id = v.id`
  );
}

export interface MemoryProduct extends Omit<SeedProduct, 'storedStockId'> {
  type: ProductType;
  sellableDirectly: boolean;
  storedStockId: string | null;
}

class ProductsMemoryStore {
  public readonly memoryProducts: Map<string, MemoryProduct> = new Map();
  public readonly memoryStoredStock: Map<string, StoredStockDetail> = new Map();
  public readonly memoryOrders: Map<string, ProductionOrderDetail> = new Map();
  public readonly memoryDispatches: Map<string, DispatchOrderDetail> = new Map();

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
}

export const productsMemoryStore = new ProductsMemoryStore();

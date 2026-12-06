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

export type InventoryCategory = 'Ingrediente' | 'Material' | 'Limpieza' | 'Otros' | 'Elaborado';

export type StockStatus = 'urgente' | 'suficiente' | 'abastecido';

export interface InventoryItem {
  id: string;
  name: string;
  category: InventoryCategory;
  quantity: number;
  unit: string;
  minThreshold: number;
  maxThreshold: number;
  status: StockStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CreateItemDTO {
  name: string;
  category: InventoryCategory;
  quantity?: number;
  unit: string;
  minThreshold?: number;
  maxThreshold?: number;
}

export interface UpdateItemDTO {
  name?: string;
  category?: InventoryCategory;
  quantity?: number;
  unit?: string;
  minThreshold?: number;
  maxThreshold?: number;
}

export interface StockAdjustmentDTO {
  type: 'in' | 'out' | 'set';
  amount: number;
  reason?: string;
}

export function calculateStatus(quantity: number, minThreshold: number, maxThreshold: number): StockStatus {
  if (quantity <= minThreshold) return 'urgente';
  if (quantity >= maxThreshold) return 'abastecido';
  return 'suficiente';
}

export interface PrismaItemModel {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  minThreshold: number;
  maxThreshold: number;
  createdAt: Date;
  updatedAt: Date;
}

export function mapPrismaItemToItem(row: PrismaItemModel): InventoryItem {
  const qty = Number(row.quantity);
  const min = Number(row.minThreshold);
  const max = Number(row.maxThreshold);

  return {
    id: row.id,
    name: row.name,
    category: row.category as InventoryCategory,
    quantity: qty,
    unit: row.unit,
    minThreshold: min,
    maxThreshold: max,
    status: calculateStatus(qty, min, max),
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt)
  };
}

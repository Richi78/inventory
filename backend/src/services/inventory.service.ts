import {
  InventoryItem,
  CreateItemDTO,
  UpdateItemDTO,
  StockAdjustmentDTO,
  calculateStatus,
  mapPrismaItemToItem
} from '../types/inventory.js';
import { seedItems } from '../data/seedItems.js';
import { getPrisma, isDatabaseConfigured } from '../db/index.js';

class InventoryService {
  private memoryItems: Map<string, InventoryItem> = new Map();
  private warnedStorage = false;

  constructor() {
    for (const item of seedItems) {
      this.memoryItems.set(item.id, { ...item });
    }
  }

  private logStorageMode(): void {
    if (!this.warnedStorage) {
      if (isDatabaseConfigured()) {
        console.log('⚡ [Database] Conectado a PostgreSQL (Supabase) mediante Prisma ORM.');
      } else {
        console.log('ℹ️  [Database] DATABASE_URL no configurada en .env. Usando almacén en memoria temporal.');
      }
      this.warnedStorage = true;
    }
  }

  public async getAll(filters?: { search?: string; category?: string; status?: string }): Promise<InventoryItem[]> {
    this.logStorageMode();
    const prisma = getPrisma();

    if (prisma) {
      const where: any = {};

      if (filters?.search) {
        where.name = {
          contains: filters.search.trim(),
          mode: 'insensitive'
        };
      }

      if (filters?.category) {
        where.category = filters.category;
      }

      const rows = await prisma.item.findMany({
        where,
        orderBy: { name: 'asc' }
      });

      let items = rows.map(mapPrismaItemToItem);

      if (filters?.status) {
        items = items.filter(item => item.status === filters.status);
      }

      return items;
    }

    // Fallback en memoria
    let result = Array.from(this.memoryItems.values());

    if (filters?.search) {
      const q = filters.search.toLowerCase().trim();
      result = result.filter(item => item.name.toLowerCase().includes(q));
    }

    if (filters?.category) {
      result = result.filter(item => item.category.toLowerCase() === filters.category!.toLowerCase());
    }

    if (filters?.status) {
      result = result.filter(item => item.status === filters.status);
    }

    return result.sort((a, b) => a.name.localeCompare(b.name));
  }

  public async getById(id: string): Promise<InventoryItem | undefined> {
    this.logStorageMode();
    const prisma = getPrisma();

    if (prisma) {
      const item = await prisma.item.findUnique({
        where: { id }
      });

      return item ? mapPrismaItemToItem(item) : undefined;
    }

    return this.memoryItems.get(id);
  }

  public async create(dto: CreateItemDTO): Promise<InventoryItem> {
    this.logStorageMode();
    const quantity = Math.max(0, dto.quantity ?? 0);
    const minThreshold = Math.max(0, dto.minThreshold ?? 0);
    const maxThreshold = Math.max(minThreshold, dto.maxThreshold ?? 0);
    const prisma = getPrisma();

    if (prisma) {
      const created = await prisma.item.create({
        data: {
          name: dto.name.trim(),
          category: dto.category,
          quantity,
          unit: dto.unit.trim(),
          minThreshold,
          maxThreshold
        }
      });

      return mapPrismaItemToItem(created);
    }

    // Fallback en memoria
    const id = `item-${Date.now()}`;
    const now = new Date().toISOString();
    const newItem: InventoryItem = {
      id,
      name: dto.name.trim(),
      category: dto.category,
      quantity,
      unit: dto.unit.trim(),
      minThreshold,
      maxThreshold,
      status: calculateStatus(quantity, minThreshold, maxThreshold),
      createdAt: now,
      updatedAt: now
    };

    this.memoryItems.set(id, newItem);
    return newItem;
  }

  public async update(id: string, dto: UpdateItemDTO): Promise<InventoryItem | undefined> {
    this.logStorageMode();
    const prisma = getPrisma();

    if (prisma) {
      const data: any = {};
      if (dto.name !== undefined) data.name = dto.name.trim();
      if (dto.category !== undefined) data.category = dto.category;
      if (dto.quantity !== undefined) data.quantity = Math.max(0, dto.quantity);
      if (dto.unit !== undefined) data.unit = dto.unit.trim();
      if (dto.minThreshold !== undefined) data.minThreshold = Math.max(0, dto.minThreshold);
      if (dto.maxThreshold !== undefined) data.maxThreshold = Math.max(0, dto.maxThreshold);

      try {
        const updated = await prisma.item.update({
          where: { id },
          data
        });
        return mapPrismaItemToItem(updated);
      } catch {
        return undefined;
      }
    }

    // Fallback en memoria
    const existing = this.memoryItems.get(id);
    if (!existing) return undefined;

    const quantity = dto.quantity !== undefined ? Math.max(0, dto.quantity) : existing.quantity;
    const minThreshold = dto.minThreshold !== undefined ? Math.max(0, dto.minThreshold) : existing.minThreshold;
    const maxThreshold = dto.maxThreshold !== undefined ? Math.max(minThreshold, dto.maxThreshold) : existing.maxThreshold;

    const updated: InventoryItem = {
      ...existing,
      name: dto.name?.trim() ?? existing.name,
      category: dto.category ?? existing.category,
      quantity,
      unit: dto.unit?.trim() ?? existing.unit,
      minThreshold,
      maxThreshold,
      status: calculateStatus(quantity, minThreshold, maxThreshold),
      updatedAt: new Date().toISOString()
    };

    this.memoryItems.set(id, updated);
    return updated;
  }

  public async adjustStock(id: string, dto: StockAdjustmentDTO): Promise<InventoryItem | undefined> {
    this.logStorageMode();
    const prisma = getPrisma();

    if (prisma) {
      const current = await this.getById(id);
      if (!current) return undefined;

      let newQuantity = current.quantity;
      if (dto.type === 'in') {
        newQuantity += Math.max(0, dto.amount);
      } else if (dto.type === 'out') {
        newQuantity = Math.max(0, newQuantity - Math.max(0, dto.amount));
      } else if (dto.type === 'set') {
        newQuantity = Math.max(0, dto.amount);
      }

      // Transacción atómica: actualizar item y registrar movimiento
      const [updatedItem] = await prisma.$transaction([
        prisma.item.update({
          where: { id },
          data: { quantity: newQuantity }
        }),
        prisma.stockMovement.create({
          data: {
            itemId: id,
            type: dto.type,
            amount: dto.amount,
            previousQuantity: current.quantity,
            newQuantity,
            reason: dto.reason || null
          }
        })
      ]);

      return mapPrismaItemToItem(updatedItem);
    }

    // Fallback en memoria
    const existing = this.memoryItems.get(id);
    if (!existing) return undefined;

    let newQuantity = existing.quantity;

    if (dto.type === 'in') {
      newQuantity += Math.max(0, dto.amount);
    } else if (dto.type === 'out') {
      newQuantity = Math.max(0, newQuantity - Math.max(0, dto.amount));
    } else if (dto.type === 'set') {
      newQuantity = Math.max(0, dto.amount);
    }

    const updated: InventoryItem = {
      ...existing,
      quantity: newQuantity,
      status: calculateStatus(newQuantity, existing.minThreshold, existing.maxThreshold),
      updatedAt: new Date().toISOString()
    };

    this.memoryItems.set(id, updated);
    return updated;
  }

  public async delete(id: string): Promise<boolean> {
    this.logStorageMode();
    const prisma = getPrisma();

    if (prisma) {
      try {
        await prisma.item.delete({
          where: { id }
        });
        return true;
      } catch {
        return false;
      }
    }

    return this.memoryItems.delete(id);
  }
}

export const inventoryService = new InventoryService();

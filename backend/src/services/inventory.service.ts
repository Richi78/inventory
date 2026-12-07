import { Prisma } from '@prisma/client';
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
import { AppError } from '../utils/AppError.js';
import { round2 } from './productsStore.shared.js';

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

  public async getByIds(ids: string[]): Promise<InventoryItem[]> {
    this.logStorageMode();
    const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
    if (uniqueIds.length === 0) return [];

    const prisma = getPrisma();
    if (prisma) {
      const rows = await prisma.item.findMany({
        where: { id: { in: uniqueIds } }
      });
      return rows.map(mapPrismaItemToItem);
    }

    const result: InventoryItem[] = [];
    for (const id of uniqueIds) {
      const item = this.memoryItems.get(id);
      if (item) result.push(item);
    }
    return result;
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
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
          return undefined;
        }
        throw error;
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
      const updatedItem = await prisma.$transaction(async tx => {
        const locked = await tx.$queryRaw<Array<{ id: string; quantity: number }>>`
          SELECT id, quantity FROM items WHERE id = ${id} FOR UPDATE
        `;
        if (locked.length === 0) return null;

        const prevQuantity = round2(locked[0].quantity);
        const amount = round2(Math.max(0, dto.amount));
        let newQuantity = prevQuantity;
        if (dto.type === 'in') {
          newQuantity = round2(prevQuantity + amount);
        } else if (dto.type === 'out') {
          newQuantity = round2(Math.max(0, prevQuantity - amount));
        } else if (dto.type === 'set') {
          newQuantity = amount;
        }

        const saved = await tx.item.update({
          where: { id },
          data: { quantity: newQuantity }
        });

        await tx.stockMovement.create({
          data: {
            itemId: id,
            type: dto.type,
            amount,
            previousQuantity: prevQuantity,
            newQuantity,
            reason: dto.reason || null
          }
        });

        return saved;
      });

      if (!updatedItem) return undefined;
      return mapPrismaItemToItem(updatedItem);
    }

    // Fallback en memoria
    const existing = this.memoryItems.get(id);
    if (!existing) return undefined;

    const amount = round2(Math.max(0, dto.amount));
    let newQuantity = round2(existing.quantity);

    if (dto.type === 'in') {
      newQuantity = round2(newQuantity + amount);
    } else if (dto.type === 'out') {
      newQuantity = round2(Math.max(0, newQuantity - amount));
    } else if (dto.type === 'set') {
      newQuantity = amount;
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
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
          if (error.code === 'P2025') {
            return false;
          }
          if (error.code === 'P2003') {
            throw new AppError(
              'No se puede eliminar este insumo porque está siendo utilizado en recetas, movimientos o historial de producción/despacho.',
              400
            );
          }
        }
        throw error;
      }
    }

    return this.memoryItems.delete(id);
  }
}

export const inventoryService = new InventoryService();

import { create } from 'zustand';
import type { InventoryItem, StockAdjustmentPayload } from '../types/index.js';
import type { ItemFormData } from '../validators/schemas.js';
import { api } from '../services/api.js';

interface InventoryState {
  items: InventoryItem[];
  loading: boolean;
  loaded: boolean;
  error: string | null;
  fetchItems: (options?: { force?: boolean }) => Promise<void>;
  createItem: (data: ItemFormData) => Promise<InventoryItem>;
  updateItem: (id: string, data: Partial<ItemFormData>) => Promise<InventoryItem>;
  adjustStock: (id: string, payload: StockAdjustmentPayload) => Promise<InventoryItem>;
  deleteItem: (id: string) => Promise<void>;
  reset: () => void;
}

let inflightFetch: Promise<void> | null = null;

export const useInventoryStore = create<InventoryState>((set, get) => ({
  items: [],
  loading: false,
  loaded: false,
  error: null,

  fetchItems: async options => {
    const force = Boolean(options?.force);
    const { loaded } = get();

    if (!force && loaded) {
      return;
    }

    if (inflightFetch && !force) {
      return inflightFetch;
    }

    if (!loaded) {
      set({ loading: true, error: null });
    } else {
      set({ error: null });
    }

    const requestPromise = api.items
      .getAll()
      .then(data => {
        set({ items: data, loaded: true, loading: false, error: null });
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : 'Error al cargar el inventario';
        set({ loading: false, error: message });
      })
      .finally(() => {
        if (inflightFetch === requestPromise) {
          inflightFetch = null;
        }
      });

    inflightFetch = requestPromise;
    return requestPromise;
  },

  createItem: async data => {
    const created = await api.items.create(data);
    set(state => ({
      items: [...state.items, created].sort((a, b) => a.name.localeCompare(b.name, 'es')),
      loaded: true,
      error: null
    }));
    return created;
  },

  updateItem: async (id, data) => {
    const updated = await api.items.update(id, data);
    set(state => ({
      items: state.items
        .map(item => (item.id === id ? updated : item))
        .sort((a, b) => a.name.localeCompare(b.name, 'es')),
      error: null
    }));
    return updated;
  },

  adjustStock: async (id, payload) => {
    const updated = await api.items.adjustStock(id, payload);
    set(state => ({
      items: state.items.map(item => (item.id === id ? updated : item)),
      error: null
    }));
    return updated;
  },

  deleteItem: async id => {
    await api.items.delete(id);
    set(state => ({
      items: state.items.filter(item => item.id !== id),
      error: null
    }));
  },

  reset: () => {
    inflightFetch = null;
    set({ items: [], loading: false, loaded: false, error: null });
  }
}));

import { create } from 'zustand';
import { api } from '../services/api.js';
import type { StoredStockItem, StoredStockAdjustmentPayload } from '../types/index.js';

interface StoredStockState {
  items: StoredStockItem[];
  loading: boolean;
  loaded: boolean;
  error: string | null;
  fetchStoredStock: (options?: { force?: boolean }) => Promise<void>;
  adjustStoredStock: (id: string, payload: StoredStockAdjustmentPayload) => Promise<StoredStockItem>;
  reset: () => void;
}

let activeFetchPromise: Promise<void> | null = null;
let fetchSequence = 0;

export const useStoredStockStore = create<StoredStockState>((set, get) => ({
  items: [],
  loading: false,
  loaded: false,
  error: null,

  fetchStoredStock: async (options) => {
    const force = options?.force ?? false;
    if (!force && get().loaded) {
      return;
    }

    if (!force && activeFetchPromise) {
      return activeFetchPromise;
    }

    const requestId = ++fetchSequence;
    const promise = (async () => {
      set((state) => ({
        loading: state.items.length === 0,
        error: null
      }));
      try {
        const data = await api.storedStock.getAll();
        if (requestId === fetchSequence) {
          set({ items: data, loaded: true, loading: false, error: null });
        }
      } catch (err) {
        if (requestId === fetchSequence) {
          const message = err instanceof Error ? err.message : 'Error al cargar stock almacenado';
          set({ error: message, loading: false });
        }
      } finally {
        if (requestId === fetchSequence) {
          activeFetchPromise = null;
        }
      }
    })();

    activeFetchPromise = promise;
    return promise;
  },

  adjustStoredStock: async (id, payload) => {
    const updated = await api.storedStock.adjust(id, payload);
    set((state) => ({
      items: state.items.map((item) => (item.id === id ? updated : item))
    }));
    return updated;
  },

  reset: () => {
    fetchSequence += 1;
    activeFetchPromise = null;
    set({
      items: [],
      loading: false,
      loaded: false,
      error: null
    });
  }
}));

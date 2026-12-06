import { create } from 'zustand';
import type { ProductDetail, ProductFormData } from '../types/index.js';
import { api } from '../services/api.js';

interface ProductsState {
  products: ProductDetail[];
  loading: boolean;
  loaded: boolean;
  error: string | null;
  fetchProducts: (options?: { force?: boolean }) => Promise<void>;
  fetchProductById: (id: string) => Promise<ProductDetail>;
  createProduct: (data: ProductFormData) => Promise<ProductDetail>;
  updateProduct: (id: string, data: Partial<ProductFormData>) => Promise<ProductDetail>;
  deleteProduct: (id: string) => Promise<void>;
  reset: () => void;
}

let inflightFetch: Promise<void> | null = null;

function upsertProduct(list: ProductDetail[], item: ProductDetail): ProductDetail[] {
  const exists = list.some(p => p.id === item.id);
  const next = exists ? list.map(p => (p.id === item.id ? item : p)) : [...list, item];
  return next.sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export const useProductsStore = create<ProductsState>((set, get) => ({
  products: [],
  loading: false,
  loaded: false,
  error: null,

  fetchProducts: async options => {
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

    const requestPromise = api.products
      .getAll()
      .then(data => {
        set({ products: data, loaded: true, loading: false, error: null });
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : 'Error al cargar productos';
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

  fetchProductById: async id => {
    const product = await api.products.getById(id);
    set(state => ({
      products: upsertProduct(state.products, product)
    }));
    return product;
  },

  createProduct: async data => {
    const created = await api.products.create(data);
    set(state => ({
      products: upsertProduct(state.products, created),
      loaded: true,
      error: null
    }));
    return created;
  },

  updateProduct: async (id, data) => {
    const updated = await api.products.update(id, data);
    set(state => ({
      products: upsertProduct(state.products, updated),
      error: null
    }));
    return updated;
  },

  deleteProduct: async id => {
    await api.products.delete(id);
    set(state => ({
      products: state.products.filter(p => p.id !== id),
      error: null
    }));
  },

  reset: () => {
    inflightFetch = null;
    set({ products: [], loading: false, loaded: false, error: null });
  }
}));

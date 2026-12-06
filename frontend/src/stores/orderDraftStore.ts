import { create } from 'zustand';
import type { ProductDetail } from '../types/index.js';
import { toUTCDateStr } from '../utils/orders.js';

export interface OrderLineDraft {
  productId: string;
  recipesCount: number;
  usableYield?: number;
  usableYieldCustom: boolean;
  dispatchNowAll: boolean;
  dispatchNowQuantity: number;
}

export function computeExpectedYield(
  product: ProductDetail | undefined,
  recipesCount: number
): number {
  if (!product || recipesCount <= 0) return 0;
  return Math.round(product.yieldQuantity * recipesCount * 100) / 100;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function createDefaultLine(product: ProductDetail | undefined): OrderLineDraft {
  return {
    productId: product?.id || '',
    recipesCount: 1,
    usableYield: computeExpectedYield(product, 1),
    usableYieldCustom: false,
    dispatchNowAll: false,
    dispatchNowQuantity: 0
  };
}

interface OrderDraftState {
  date: string;
  notes: string;
  outcome: string;
  selectedTags: string[];
  lines: OrderLineDraft[];
  force: boolean;
  setDate: (date: string) => void;
  setNotes: (notes: string) => void;
  setOutcome: (outcome: string) => void;
  setForce: (force: boolean) => void;
  toggleTag: (tag: string) => void;
  ensureInitialized: (products: ProductDetail[]) => void;
  addLine: (products: ProductDetail[]) => void;
  removeLine: (index: number, products: ProductDetail[]) => void;
  updateLine: (
    index: number,
    field: 'productId' | 'recipesCount',
    value: string | number,
    products: ProductDetail[]
  ) => void;
  updateUsableYield: (index: number, value: number, rawString: string) => void;
  updateDispatchNow: (
    index: number,
    payload: { dispatchNowAll?: boolean; dispatchNowQuantity?: number },
    products: ProductDetail[]
  ) => void;
  resetAfterSubmit: (products: ProductDetail[]) => void;
  resetAll: () => void;
}

export const useOrderDraftStore = create<OrderDraftState>((set, get) => ({
  date: toUTCDateStr(),
  notes: '',
  outcome: 'Horneado correcto',
  selectedTags: [],
  lines: [],
  force: false,

  setDate: date => set({ date }),
  setNotes: notes => set({ notes }),
  setOutcome: outcome => set({ outcome }),
  setForce: force => set({ force }),

  toggleTag: tag =>
    set(state => ({
      selectedTags: state.selectedTags.includes(tag)
        ? state.selectedTags.filter(t => t !== tag)
        : [...state.selectedTags, tag]
    })),

  ensureInitialized: products => {
    if (products.length === 0) return;
    const { lines } = get();

    if (lines.length === 0) {
      set({ lines: [createDefaultLine(products[0])] });
      return;
    }

    // Si alguna receta del borrador fue eliminada, limpiarla o reemplazarla
    const validIds = new Set(products.map(p => p.id));
    const hasStale = lines.some(l => l.productId && !validIds.has(l.productId));
    if (hasStale) {
      const cleaned = lines.filter(l => !l.productId || validIds.has(l.productId));
      set({
        lines: cleaned.length > 0 ? cleaned : [createDefaultLine(products[0])]
      });
    }
  },

  addLine: products => {
    if (products.length === 0) return;
    set(state => ({
      lines: [...state.lines, createDefaultLine(products[0])]
    }));
  },

  removeLine: (index, products) => {
    set(state => {
      const updated = state.lines.filter((_, idx) => idx !== index);
      return {
        lines: updated.length > 0 ? updated : [createDefaultLine(products[0])]
      };
    });
  },

  updateLine: (index, field, value, products) => {
    set(state => {
      const updated = [...state.lines];
      const current = updated[index];
      if (!current) return state;

      if (field === 'productId') {
        const nextId = String(value);
        const nextProduct = products.find(p => p.id === nextId);
        const nextUsable = computeExpectedYield(nextProduct, current.recipesCount);
        const canDispatch = Boolean(nextProduct?.type === 'base' && nextProduct?.sellableDirectly);
        updated[index] = {
          ...current,
          productId: nextId,
          usableYield: nextUsable,
          usableYieldCustom: false,
          dispatchNowAll: canDispatch ? current.dispatchNowAll : false,
          dispatchNowQuantity: canDispatch
            ? current.dispatchNowAll
              ? nextUsable
              : Math.min(current.dispatchNowQuantity, nextUsable)
            : 0
        };
      } else {
        const nextCount = Number(value) || 0;
        const selectedProduct = products.find(p => p.id === current.productId);
        const nextUsable = current.usableYieldCustom
          ? current.usableYield ?? 0
          : computeExpectedYield(selectedProduct, nextCount);
        updated[index] = {
          ...current,
          recipesCount: nextCount,
          usableYield: current.usableYieldCustom
            ? current.usableYield
            : computeExpectedYield(selectedProduct, nextCount),
          dispatchNowQuantity: current.dispatchNowAll
            ? nextUsable
            : Math.min(current.dispatchNowQuantity, nextUsable)
        };
      }

      return { lines: updated };
    });
  },

  updateUsableYield: (index, value, rawString) => {
    set(state => {
      const updated = [...state.lines];
      const current = updated[index];
      if (!current) return state;

      if (rawString === '') {
        const nextQty = 0;
        updated[index] = {
          ...current,
          usableYield: undefined,
          usableYieldCustom: false,
          dispatchNowQuantity: current.dispatchNowAll ? nextQty : current.dispatchNowQuantity
        };
      } else {
        const nextUsable = Math.max(0, round2(value));
        updated[index] = {
          ...current,
          usableYield: nextUsable,
          usableYieldCustom: true,
          dispatchNowQuantity: current.dispatchNowAll
            ? nextUsable
            : Math.min(current.dispatchNowQuantity, nextUsable)
        };
      }

      return { lines: updated };
    });
  },

  updateDispatchNow: (index, payload, products) => {
    set(state => {
      const updated = [...state.lines];
      const current = updated[index];
      if (!current) return state;

      const prod = products.find(p => p.id === current.productId);
      const maxUsable =
        current.usableYield !== undefined
          ? current.usableYield
          : computeExpectedYield(prod, current.recipesCount);

      if (payload.dispatchNowAll !== undefined) {
        updated[index] = {
          ...current,
          dispatchNowAll: payload.dispatchNowAll,
          dispatchNowQuantity: payload.dispatchNowAll ? maxUsable : 0
        };
      } else if (payload.dispatchNowQuantity !== undefined) {
        const clamped = Math.max(0, Math.min(maxUsable, round2(payload.dispatchNowQuantity)));
        updated[index] = {
          ...current,
          dispatchNowAll: maxUsable > 0 && clamped === maxUsable,
          dispatchNowQuantity: clamped
        };
      }

      return { lines: updated };
    });
  },

  resetAfterSubmit: products => {
    set({
      notes: '',
      outcome: 'Horneado correcto',
      selectedTags: [],
      force: false,
      lines: products.length > 0 ? [createDefaultLine(products[0])] : []
    });
  },

  resetAll: () => {
    set({
      date: toUTCDateStr(),
      notes: '',
      outcome: 'Horneado correcto',
      selectedTags: [],
      lines: [],
      force: false
    });
  }
}));

import { create } from 'zustand';
import type { ProductDetail } from '../types/index.js';
import { toLocalDateStr } from '../utils/orders.js';

export interface DispatchLineDraft {
  productId: string;
  quantity: number;
}

function createDefaultDispatchLine(product: ProductDetail | undefined): DispatchLineDraft {
  return {
    productId: product?.id || '',
    quantity: 1
  };
}

interface DispatchDraftState {
  date: string;
  reference: string;
  notes: string;
  lines: DispatchLineDraft[];
  force: boolean;
  setDate: (date: string) => void;
  setReference: (reference: string) => void;
  setNotes: (notes: string) => void;
  setForce: (force: boolean) => void;
  ensureInitialized: (dispatchableProducts: ProductDetail[]) => void;
  addLine: (dispatchableProducts: ProductDetail[]) => void;
  removeLine: (index: number, dispatchableProducts: ProductDetail[]) => void;
  updateLine: (
    index: number,
    field: 'productId' | 'quantity',
    value: string | number
  ) => void;
  resetAfterSubmit: (dispatchableProducts: ProductDetail[]) => void;
  resetAll: () => void;
}

export const useDispatchDraftStore = create<DispatchDraftState>((set, get) => ({
  date: toLocalDateStr(),
  reference: '',
  notes: '',
  lines: [],
  force: false,

  setDate: date => set({ date }),
  setReference: reference => set({ reference }),
  setNotes: notes => set({ notes }),
  setForce: force => set({ force }),

  ensureInitialized: dispatchableProducts => {
    if (dispatchableProducts.length === 0) return;
    const { lines } = get();

    if (lines.length === 0) {
      set({ lines: [createDefaultDispatchLine(dispatchableProducts[0])] });
      return;
    }

    const validIds = new Set(dispatchableProducts.map(p => p.id));
    const hasStale = lines.some(l => l.productId && !validIds.has(l.productId));
    if (hasStale) {
      const cleaned = lines.filter(l => !l.productId || validIds.has(l.productId));
      set({
        lines: cleaned.length > 0 ? cleaned : [createDefaultDispatchLine(dispatchableProducts[0])]
      });
    }
  },

  addLine: dispatchableProducts => {
    if (dispatchableProducts.length === 0) return;
    set(state => ({
      lines: [...state.lines, createDefaultDispatchLine(dispatchableProducts[0])]
    }));
  },

  removeLine: (index, dispatchableProducts) => {
    set(state => {
      const updated = state.lines.filter((_, idx) => idx !== index);
      return {
        lines: updated.length > 0 ? updated : [createDefaultDispatchLine(dispatchableProducts[0])]
      };
    });
  },

  updateLine: (index, field, value) => {
    set(state => {
      const updated = [...state.lines];
      const current = updated[index];
      if (!current) return state;

      if (field === 'productId') {
        updated[index] = {
          ...current,
          productId: String(value)
        };
      } else {
        updated[index] = {
          ...current,
          quantity: Math.max(0, Number(value) || 0)
        };
      }
      return { lines: updated };
    });
  },

  resetAfterSubmit: dispatchableProducts => {
    set({
      reference: '',
      notes: '',
      force: false,
      lines:
        dispatchableProducts.length > 0
          ? [createDefaultDispatchLine(dispatchableProducts[0])]
          : []
    });
  },

  resetAll: () => {
    set({
      date: toLocalDateStr(),
      reference: '',
      notes: '',
      lines: [],
      force: false
    });
  }
}));

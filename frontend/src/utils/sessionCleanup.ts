import { useInventoryStore } from '../stores/inventoryStore.js';
import { useStoredStockStore } from '../stores/storedStockStore.js';
import { useProductsStore } from '../stores/productsStore.js';
import { useOrderDraftStore } from '../stores/orderDraftStore.js';
import { useDispatchDraftStore } from '../stores/dispatchDraftStore.js';

/**
 * Limpia todo el estado y almacenamiento del lado del cliente:
 * - Stores en memoria (Zustand)
 * - localStorage y sessionStorage
 * - Cache Storage del navegador (window.caches)
 * - Cookies accesibles desde JS (la cookie HttpOnly la limpia el backend en /auth/logout)
 */
export async function clearClientSessionData(): Promise<void> {
  // 1. Limpiar stores en memoria
  useInventoryStore.getState().reset();
  useStoredStockStore.getState().reset();
  useProductsStore.getState().reset();
  useOrderDraftStore.getState().resetAll();
  useDispatchDraftStore.getState().resetAll();

  // 2. Limpiar localStorage y sessionStorage
  try {
    localStorage.clear();
  } catch {
    // ignorar en contextos con storage bloqueado
  }

  try {
    sessionStorage.clear();
  } catch {
    // ignorar en contextos con storage bloqueado
  }

  // Restaurar color-scheme al valor por defecto tras limpiar localStorage
  try {
    const meta = document.querySelector('meta[name="color-scheme"]');
    meta?.setAttribute('content', 'light dark');
  } catch {
    // ignorar si document no está disponible
  }

  // 3. Limpiar Cache Storage API del navegador (si existe)
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const cacheKeys = await window.caches.keys();
      await Promise.all(cacheKeys.map(key => window.caches.delete(key)));
    }
  } catch {
    // ignorar si Cache API no está disponible o bloqueada
  }

  // 4. Expirar cualquier cookie no-HttpOnly que pudiera existir en este origen
  try {
    if (typeof document !== 'undefined' && document.cookie) {
      const cookies = document.cookie.split(';');
      for (const cookie of cookies) {
        const eqPos = cookie.indexOf('=');
        const name = (eqPos > -1 ? cookie.slice(0, eqPos) : cookie).trim();
        if (name) {
          document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
        }
      }
    }
  } catch {
    // ignorar errores de acceso a cookies
  }
}

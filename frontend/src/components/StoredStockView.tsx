import React, { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { StoredStockItem, StoredStockAdjustmentPayload } from '../types/index.js';
import { useAuth } from '../context/useAuth.js';
import { useStoredStockStore } from '../stores/storedStockStore.js';
import { useProductsStore } from '../stores/productsStore.js';
import { useModalBackdrop } from '../hooks/useModalBackdrop.js';
import { NumericInput } from './NumericInput.js';
import { Pagination } from './Pagination.js';
import { PastryLoading } from './PastryLoading.js';
import {
  IconStoredStock,
  IconSearch,
  IconPlus,
  IconMinus,
  IconRefresh,
  IconClose,
  IconAlert
} from './Icons.js';

type StockFilter = 'all' | 'available' | 'empty';
type AdjustAction = 'in' | 'out';

export const StoredStockView: React.FC = () => {
  const { hasPermission } = useAuth();
  const canAdjust = hasPermission('inventory:adjust');
  const canViewProducts = hasPermission('products:view');

  const items = useStoredStockStore(state => state.items);
  const loading = useStoredStockStore(state => state.loading);
  const loaded = useStoredStockStore(state => state.loaded);
  const error = useStoredStockStore(state => state.error);
  const fetchStoredStock = useStoredStockStore(state => state.fetchStoredStock);
  const adjustStoredStock = useStoredStockStore(state => state.adjustStoredStock);

  const productsLoaded = useProductsStore(state => state.loaded);
  const fetchProducts = useProductsStore(state => state.fetchProducts);

  const [query, setQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<StockFilter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [refreshing, setRefreshing] = useState(false);

  // Modal de ajuste acumulativo
  const [modalItem, setModalItem] = useState<StoredStockItem | null>(null);
  const [modalAction, setModalAction] = useState<AdjustAction>('in');
  const [amountInput, setAmountInput] = useState<number>(0);
  const [reasonInput, setReasonInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  const closeAdjustModal = () => {
    setModalItem(null);
    setAmountInput(0);
    setReasonInput('');
    setModalError('');
  };

  const { backdropProps } = useModalBackdrop(closeAdjustModal);

  useEffect(() => {
    if (!loaded) {
      void fetchStoredStock();
    }
    if (!productsLoaded) {
      void fetchProducts();
    }
  }, [loaded, fetchStoredStock, productsLoaded, fetchProducts]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchStoredStock({ force: true });
    } finally {
      setRefreshing(false);
    }
  };

  const openAdjustModal = (item: StoredStockItem, action: AdjustAction) => {
    setModalItem(item);
    setModalAction(action);
    setAmountInput(0);
    setReasonInput('');
    setModalError('');
  };

  const handleAdjustSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!modalItem) return;

    const numericAmount = Number(amountInput);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setModalError('Ingresa una cantidad válida mayor a 0.');
      return;
    }

    if (modalAction === 'out' && numericAmount > modalItem.quantity) {
      setModalError(
        `No puedes retirar ${numericAmount.toLocaleString('es-BO')} ${modalItem.unit}; solo hay ${modalItem.quantity.toLocaleString('es-BO')} ${modalItem.unit} acumulados.`
      );
      return;
    }

    setSubmitting(true);
    setModalError('');
    try {
      const payload: StoredStockAdjustmentPayload = {
        type: modalAction,
        amount: numericAmount,
        reason: reasonInput.trim() || undefined
      };
      await adjustStoredStock(modalItem.id, payload);
      if (canViewProducts) {
        void useProductsStore.getState().fetchProducts({ force: true });
      }
      closeAdjustModal();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Error al ajustar stock almacenado');
    } finally {
      setSubmitting(false);
    }
  };

  const kpis = useMemo(() => {
    const total = items.length;
    const withStock = items.filter(item => item.quantity > 0).length;
    const empty = items.filter(item => item.quantity <= 0).length;
    return { total, withStock, empty };
  }, [items]);

  const filteredItems = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter(item => {
      if (stockFilter === 'available' && item.quantity <= 0) return false;
      if (stockFilter === 'empty' && item.quantity > 0) return false;
      if (!term) return true;

      const typeLabel = item.sellableDirectly ? 'despacho directo' : 'base interna';
      return (
        item.productName.toLowerCase().includes(term) ||
        item.unit.toLowerCase().includes(term) ||
        typeLabel.includes(term)
      );
    });
  }, [items, query, stockFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, safePage, pageSize]);

  const tableLabelStyle: CSSProperties = {
    '--label-2': "'Stock acumulado'",
    '--label-3': "'Actualizado'",
    '--label-4': "'Acciones'"
  } as CSSProperties;

  const formatDateTime = (iso: string) => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('es-BO', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(date);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Stock Almacenado</h1>
          <p className="page-header-subtitle">
            Registro acumulativo de productos horneados y elaboraciones listas para armar o despachar.
          </p>
        </div>

        <button
          type="button"
          className="sec"
          onClick={() => void handleRefresh()}
          disabled={refreshing || loading}
        >
          <IconRefresh />
          <span>{refreshing ? 'Actualizando…' : 'Actualizar'}</span>
        </button>
      </div>

      {/* KPIs acumulativos interactivos */}
      <div className="stats-grid" role="group" aria-label="Resumen de stock almacenado">
        <button
          type="button"
          className={`kpi-card ${stockFilter === 'all' ? 'active' : ''}`}
          onClick={() => {
            setStockFilter('all');
            setPage(1);
          }}
          aria-pressed={stockFilter === 'all'}
        >
          <span className="kpi-label">Productos elaborados</span>
          <span className="kpi-value">{kpis.total}</span>
          <span className="m" style={{ fontSize: '0.78rem' }}>
            Todas las elaboraciones registradas
          </span>
        </button>

        <button
          type="button"
          className={`kpi-card ${stockFilter === 'available' ? 'active' : ''}`}
          onClick={() => {
            setStockFilter(stockFilter === 'available' ? 'all' : 'available');
            setPage(1);
          }}
          aria-pressed={stockFilter === 'available'}
        >
          <span className="kpi-label" style={{ color: 'var(--gf)' }}>
            Con stock disponible
          </span>
          <span className="kpi-value" style={{ color: 'var(--gf)' }}>
            {kpis.withStock}
          </span>
          <span className="m" style={{ fontSize: '0.78rem' }}>
            Cantidad acumulada mayor a 0
          </span>
        </button>

        <button
          type="button"
          className={`kpi-card ${stockFilter === 'empty' ? 'active' : ''}`}
          onClick={() => {
            setStockFilter(stockFilter === 'empty' ? 'all' : 'empty');
            setPage(1);
          }}
          aria-pressed={stockFilter === 'empty'}
        >
          <span className="kpi-label">Sin stock</span>
          <span className="kpi-value">{kpis.empty}</span>
          <span className="m" style={{ fontSize: '0.78rem' }}>
            Pendientes de horneado o reposición
          </span>
        </button>
      </div>

      {error && (
        <div className="general-error" role="alert" style={{ marginBottom: '1rem' }}>
          <IconAlert />
          <span>{error}</span>
        </div>
      )}

      {/* Barra de búsqueda */}
      <search>
        <div className="bar">
          <div className="search-field">
            <span className="search-field-icon">
              <IconSearch />
            </span>
            <input
              type="search"
              value={query}
              onChange={e => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar producto elaborado, tipo o unidad…"
              aria-label="Buscar en stock almacenado"
            />
            {query && (
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => {
                  setQuery('');
                  setPage(1);
                }}
                aria-label="Limpiar búsqueda"
              >
                <IconClose size={14} />
              </button>
            )}
          </div>
        </div>
      </search>

      {/* Tabla acumulativa */}
      {loading && items.length === 0 ? (
        <PastryLoading message="Cargando stock almacenado…" />
      ) : filteredItems.length === 0 ? (
        <div className="empty-state">
          <IconStoredStock size={34} />
          <h3 style={{ margin: '0.65rem 0 0.35rem', fontSize: '1.05rem' }}>
            {query || stockFilter !== 'all'
              ? 'No hay productos almacenados que coincidan'
              : 'Aún no hay productos con stock almacenado'}
          </h3>
          <p className="m" style={{ margin: 0, fontSize: '0.875rem' }}>
            {query || stockFilter !== 'all'
              ? 'Prueba limpiando la búsqueda o el filtro activo.'
              : 'Los productos base se registran aquí automáticamente al crear su receta.'}
          </p>
        </div>
      ) : (
        <>
        <div
          className="wrap"
          tabIndex={0}
          role="region"
          aria-label="Tabla de stock almacenado"
          style={tableLabelStyle}
        >
          <table>
            <caption className="sr-only">Listado acumulativo de stock almacenado</caption>
            <thead>
              <tr>
                <th>Producto elaborado</th>
                <th className="n">Stock acumulado</th>
                <th>Última actualización</th>
                {canAdjust && <th className="n">Acciones</th>}
              </tr>
            </thead>
            <tbody>
              {paginatedItems.map(item => (
                <tr key={item.id}>
                  <th scope="row">
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                      {canViewProducts ? (
                        <Link
                          to={`/productos/${item.productId}`}
                          style={{ fontWeight: 600, color: 'var(--fg)', textDecoration: 'none' }}
                        >
                          {item.productName}
                        </Link>
                      ) : (
                        <span style={{ fontWeight: 600, color: 'var(--fg)' }}>{item.productName}</span>
                      )}
                      <div>
                        <span className="recipe-subtag">
                          {item.sellableDirectly ? 'Despacho directo' : 'Base interna'}
                        </span>
                      </div>
                    </div>
                  </th>

                  <td className="n">
                    <b
                      style={{
                        fontSize: '0.95rem',
                        fontVariantNumeric: 'tabular-nums',
                        color: item.quantity > 0 ? 'var(--fg)' : 'var(--mu)'
                      }}
                    >
                      {item.quantity.toLocaleString('es-BO')}
                    </b>{' '}
                    <span className="m" style={{ fontSize: '0.8125rem' }}>
                      {item.unit}
                    </span>
                  </td>

                  <td className="m" style={{ fontSize: '0.85rem', fontVariantNumeric: 'tabular-nums' }}>
                    {formatDateTime(item.updatedAt)}
                  </td>

                  {canAdjust && (
                    <td className="n">
                      <div style={{ display: 'inline-flex', gap: '0.4rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="sec"
                          onClick={() => openAdjustModal(item, 'in')}
                          style={{ padding: '0.32rem 0.65rem', fontSize: '0.8rem' }}
                        >
                          <IconPlus size={14} />
                          <span>Ingreso</span>
                        </button>
                        <button
                          type="button"
                          className="sec"
                          disabled={item.quantity <= 0}
                          onClick={() => openAdjustModal(item, 'out')}
                          style={{ padding: '0.32rem 0.65rem', fontSize: '0.8rem' }}
                        >
                          <IconMinus size={14} />
                          <span>Retiro</span>
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filteredItems.length > 10 && (
          <Pagination
            page={safePage}
            totalPages={totalPages}
            totalItems={filteredItems.length}
            pageSize={pageSize}
            itemLabel="productos"
            onPageChange={setPage}
            onPageSizeChange={nextSize => {
              setPageSize(nextSize);
              setPage(1);
            }}
            pageSizeOptions={[10, 20, 50]}
          />
        )}
        </>
      )}

      {/* Modal de ajuste acumulativo */}
      {modalItem && (
        <div className="modal-overlay" {...backdropProps}>
          <div className="box" style={{ maxWidth: '440px' }}>
            <div className="modal-header">
              <div>
                <h3 style={{ margin: 0 }}>
                  {modalAction === 'in' ? 'Registrar ingreso manual' : 'Registrar merma o retiro'}
                </h3>
                <p className="m" style={{ margin: '0.2rem 0 0', fontSize: '0.8125rem' }}>
                  {modalItem.productName} · Actual:{' '}
                  <b>
                    {modalItem.quantity.toLocaleString('es-BO')} {modalItem.unit}
                  </b>
                </p>
              </div>
              <button
                type="button"
                className="sec icon-only"
                onClick={closeAdjustModal}
                disabled={submitting}
                aria-label="Cerrar"
                style={{ border: 'none' }}
              >
                <IconClose />
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit} style={{ marginTop: '1rem' }}>
              {modalError && (
                <div className="general-error" role="alert" style={{ marginBottom: '0.85rem' }}>
                  <IconAlert />
                  <span>{modalError}</span>
                </div>
              )}

              <label style={{ display: 'block', marginBottom: '0.85rem' }}>
                <span>Cantidad ({modalItem.unit})</span>
                <NumericInput
                  value={amountInput}
                  onChange={setAmountInput}
                  placeholder={modalAction === 'in' ? 'Ej. 24' : 'Ej. 4'}
                  autoFocus
                />
              </label>

              <label style={{ display: 'block', marginBottom: '1rem' }}>
                <span>Motivo (opcional)</span>
                <input
                  type="text"
                  value={reasonInput}
                  onChange={e => setReasonInput(e.target.value)}
                  placeholder={
                    modalAction === 'in'
                      ? 'Ej. Conteo físico / producción adicional'
                      : 'Ej. Merma por rotura / muestra'
                  }
                />
              </label>

              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="sec"
                  onClick={closeAdjustModal}
                  disabled={submitting}
                >
                  Cancelar
                </button>
                <button type="submit" className="pri" disabled={submitting}>
                  {submitting ? 'Guardando…' : 'Confirmar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

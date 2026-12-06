import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router';
import type {
  InventoryItem,
  StockStatus,
  StockAdjustmentPayload
} from '../types/index.js';
import type { ItemFormData } from '../validators/schemas.js';
import { useAuth } from '../context/AuthContext.js';
import { useInventoryStore } from '../stores/inventoryStore.js';
import { useProductsStore } from '../stores/productsStore.js';
import { ConfirmModal } from './ConfirmModal.js';
import { ItemModal } from './ItemModal.js';
import { StockModal } from './StockModal.js';
import { Pagination } from './Pagination.js';
import { PastryLoading } from './PastryLoading.js';
import {
  IconPlus,
  IconMinus,
  IconEdit,
  IconTrash,
  IconSearch,
  IconAlert,
  IconClose,
  IconStoredStock
} from './Icons.js';

const STATUS_LABELS: Record<StockStatus, string> = {
  urgente: 'Urgente',
  suficiente: 'Suficiente',
  abastecido: 'Abastecido'
};

const STATUS_METER_COLORS: Record<StockStatus, string> = {
  urgente: 'var(--rf)',
  suficiente: 'var(--af)',
  abastecido: 'var(--ac)'
};

export const StoredStockView: React.FC = () => {
  const { isAdmin, hasPermission } = useAuth();
  const canManage = hasPermission('inventory:manage');
  const canAdjust = hasPermission('inventory:adjust');
  const canViewProducts = hasPermission('products:view');

  const items = useInventoryStore(state => state.items);
  const loading = useInventoryStore(state => state.loading);
  const loaded = useInventoryStore(state => state.loaded);
  const error = useInventoryStore(state => state.error);
  const fetchItems = useInventoryStore(state => state.fetchItems);
  const updateItem = useInventoryStore(state => state.updateItem);
  const adjustStock = useInventoryStore(state => state.adjustStock);
  const deleteItem = useInventoryStore(state => state.deleteItem);

  const products = useProductsStore(state => state.products);
  const fetchProducts = useProductsStore(state => state.fetchProducts);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [stockModalItem, setStockModalItem] = useState<InventoryItem | null>(null);
  const [stockModalType, setStockModalType] = useState<'in' | 'out'>('in');
  const [itemToDelete, setItemToDelete] = useState<InventoryItem | null>(null);

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  useEffect(() => {
    if (canViewProducts) {
      void fetchProducts();
    }
  }, [canViewProducts, fetchProducts]);

  const productByOutputItem = useMemo(() => {
    const map = new Map<string, { id: string; name: string; sellableDirectly: boolean }>();
    for (const p of products) {
      if (p.outputItemId) {
        map.set(p.outputItemId, {
          id: p.id,
          name: p.name,
          sellableDirectly: p.sellableDirectly
        });
      }
    }
    return map;
  }, [products]);

  const storedItems = useMemo(
    () => items.filter(i => i.category === 'Elaborado'),
    [items]
  );

  const statusCounts = useMemo(() => {
    const counts: Record<StockStatus, number> = {
      urgente: 0,
      suficiente: 0,
      abastecido: 0
    };
    storedItems.forEach(item => {
      if (counts[item.status] !== undefined) {
        counts[item.status]++;
      }
    });
    return counts;
  }, [storedItems]);

  const filteredItems = useMemo(() => {
    const q = query.toLowerCase().trim();
    return storedItems.filter(item => {
      const matchesSearch = q ? item.name.toLowerCase().includes(q) : true;
      const matchesStatus = statusFilter ? item.status === statusFilter : true;
      return matchesSearch && matchesStatus;
    });
  }, [storedItems, query, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleItems = useMemo(() => {
    const startIdx = (safePage - 1) * pageSize;
    return filteredItems.slice(startIdx, startIdx + pageSize);
  }, [filteredItems, safePage, pageSize]);

  const handleOpenEditItem = (item: InventoryItem) => {
    if (!canManage) return;
    setEditingItem(item);
    setIsItemModalOpen(true);
  };

  const handleSaveItem = async (data: ItemFormData) => {
    if (!editingItem) return;
    await updateItem(editingItem.id, data);
  };

  const handleOpenStockAdjust = (item: InventoryItem, type: 'in' | 'out') => {
    setStockModalItem(item);
    setStockModalType(type);
  };

  const handleConfirmStockAdjust = async (payload: StockAdjustmentPayload) => {
    if (!stockModalItem) return;
    await adjustStock(stockModalItem.id, payload);
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    await deleteItem(itemToDelete.id);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Stock Almacenado</h1>
          <p className="page-header-subtitle">
            Bases horneadas y productos elaborados listos para armado o despacho directo.
          </p>
        </div>
      </div>

      {/* KPIs interactivos */}
      <div className="stats-grid" role="group" aria-label="Resumen de stock almacenado">
        <button
          type="button"
          className={`kpi-card ${statusFilter === '' ? 'active' : ''}`}
          onClick={() => {
            setStatusFilter('');
            setPage(1);
          }}
          aria-pressed={statusFilter === ''}
        >
          <span className="kpi-label">Productos almacenados</span>
          <span className="kpi-value">{storedItems.length}</span>
          <span className="m" style={{ fontSize: '0.78rem' }}>Bases y elaborados activos</span>
        </button>

        <button
          type="button"
          className={`kpi-card ${statusFilter === 'urgente' ? 'active' : ''}`}
          onClick={() => {
            setStatusFilter(statusFilter === 'urgente' ? '' : 'urgente');
            setPage(1);
          }}
          aria-pressed={statusFilter === 'urgente'}
        >
          <span className="kpi-label" style={{ color: 'var(--rf)' }}>Stock Urgente</span>
          <span className="kpi-value" style={{ color: 'var(--rf)' }}>{statusCounts.urgente}</span>
          <span className="m" style={{ fontSize: '0.78rem' }}>≤ umbral mínimo</span>
        </button>

        <button
          type="button"
          className={`kpi-card ${statusFilter === 'suficiente' ? 'active' : ''}`}
          onClick={() => {
            setStatusFilter(statusFilter === 'suficiente' ? '' : 'suficiente');
            setPage(1);
          }}
          aria-pressed={statusFilter === 'suficiente'}
        >
          <span className="kpi-label" style={{ color: 'var(--af)' }}>Stock Suficiente</span>
          <span className="kpi-value" style={{ color: 'var(--af)' }}>{statusCounts.suficiente}</span>
          <span className="m" style={{ fontSize: '0.78rem' }}>Nivel operativo normal</span>
        </button>

        <button
          type="button"
          className={`kpi-card ${statusFilter === 'abastecido' ? 'active' : ''}`}
          onClick={() => {
            setStatusFilter(statusFilter === 'abastecido' ? '' : 'abastecido');
            setPage(1);
          }}
          aria-pressed={statusFilter === 'abastecido'}
        >
          <span className="kpi-label" style={{ color: 'var(--gf)' }}>Abastecido</span>
          <span className="kpi-value" style={{ color: 'var(--gf)' }}>{statusCounts.abastecido}</span>
          <span className="m" style={{ fontSize: '0.78rem' }}>≥ umbral óptimo</span>
        </button>
      </div>

      {/* Búsqueda */}
      <search>
        <div className="bar">
          <div className="search-field">
            <span className="search-field-icon">
              <IconSearch />
            </span>
            <input
              type="search"
              aria-label="Buscar producto almacenado"
              placeholder="Buscar producto almacenado…"
              value={query}
              onChange={e => {
                setQuery(e.target.value);
                setPage(1);
              }}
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
                title="Limpiar búsqueda"
              >
                <IconClose size={14} />
              </button>
            )}
          </div>
        </div>
      </search>

      {error && (
        <div className="general-error" role="alert">
          <IconAlert />
          <span>{error}</span>
        </div>
      )}

      {loading && !loaded ? (
        <PastryLoading
          message="Cargando stock almacenado..."
          subtitle="Revisando bases y productos elaborados disponibles"
        />
      ) : visibleItems.length === 0 ? (
        <div className="empty-state">
          <div style={{ marginBottom: '0.5rem', color: 'var(--mu)' }}>
            <IconStoredStock size={28} />
          </div>
          <p style={{ margin: '0 0 0.5rem', fontWeight: 600, color: 'var(--fg)' }}>
            {storedItems.length === 0
              ? 'Aún no hay productos en Stock Almacenado'
              : 'No se encontraron productos almacenados'}
          </p>
          <p className="m" style={{ margin: 0, fontSize: '0.875rem' }}>
            {storedItems.length === 0
              ? 'Al crear una Receta Base o registrar producción, su stock elaborado aparecerá automáticamente aquí.'
              : 'Prueba ajustando tu búsqueda o quitando el filtro de estado activo.'}
          </p>
          {(query || statusFilter) && (
            <button
              type="button"
              className="sec"
              style={{ marginTop: '0.85rem' }}
              onClick={() => {
                setQuery('');
                setStatusFilter('');
                setPage(1);
              }}
            >
              Limpiar filtros
            </button>
          )}
        </div>
      ) : (
        <section>
          <div className="wrap" tabIndex={0} role="region" aria-label="Tabla de Stock Almacenado">
            <table
              style={
                {
                  '--label-2': "'Disponible'",
                  '--label-3': "'Estado'",
                  '--label-4': "'Acciones'"
                } as unknown as React.CSSProperties
              }
            >
              <thead>
                <tr>
                  <th>Producto elaborado</th>
                  <th className="n">Disponible</th>
                  <th>Estado</th>
                  <th className="a">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map(item => {
                  const maxRef =
                    item.maxThreshold > 0 ? item.maxThreshold : Math.max(item.quantity, 100);
                  const pct = Math.min(100, Math.max(6, Math.round((item.quantity / maxRef) * 100)));
                  const linkedProduct = productByOutputItem.get(item.id);

                  return (
                    <tr key={item.id}>
                      <th scope="row">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                          {linkedProduct && canViewProducts ? (
                            <Link
                              to={`/productos/${linkedProduct.id}`}
                              style={{ fontWeight: 600, color: 'var(--fg)', textDecoration: 'underline', textUnderlineOffset: '3px' }}
                            >
                              {item.name}
                            </Link>
                          ) : (
                            <span style={{ fontWeight: 600, color: 'var(--fg)' }}>{item.name}</span>
                          )}
                          {linkedProduct && (
                            <span className="chip" style={{ fontSize: '0.72rem', padding: '0.1rem 0.5rem' }}>
                              {linkedProduct.sellableDirectly ? 'Despacho directo' : 'Base para armado'}
                            </span>
                          )}
                        </div>
                        <div className="m" style={{ fontSize: '0.775rem' }}>
                          Umbrales: mín {item.minThreshold.toLocaleString('es-BO')} · ópt{' '}
                          {item.maxThreshold.toLocaleString('es-BO')} {item.unit}
                        </div>
                      </th>

                      <td className="n">
                        <div>
                          <b style={{ fontSize: '0.975rem' }}>{item.quantity.toLocaleString('es-BO')}</b>{' '}
                          <span className="m" style={{ fontSize: '0.8125rem' }}>{item.unit}</span>
                        </div>
                        <div className="stock-meter" aria-hidden="true">
                          <div
                            className="stock-meter-fill"
                            style={{
                              width: `${item.quantity === 0 ? 0 : pct}%`,
                              background: STATUS_METER_COLORS[item.status]
                            }}
                          />
                        </div>
                      </td>

                      <td>
                        <span className={`b ${item.status[0]}`}>
                          <span className="status-dot" aria-hidden="true" />
                          {STATUS_LABELS[item.status]}
                        </span>
                      </td>

                      <td className="a">
                        <div className="table-actions">
                          {canAdjust && (
                            <>
                              <button
                                type="button"
                                className="sec"
                                onClick={() => handleOpenStockAdjust(item, 'in')}
                                title="Registrar ingreso manual de stock elaborado"
                              >
                                <IconPlus size={14} />
                                <span>Ingreso</span>
                              </button>
                              <button
                                type="button"
                                className="sec"
                                onClick={() => handleOpenStockAdjust(item, 'out')}
                                title="Registrar merma o retiro manual"
                              >
                                <IconMinus size={14} />
                                <span>Merma / Retiro</span>
                              </button>
                            </>
                          )}

                          {canManage && (
                            <>
                              <button
                                type="button"
                                className="sec icon-only"
                                onClick={() => handleOpenEditItem(item)}
                                aria-label={`Editar ${item.name}`}
                                title="Editar umbrales y propiedades"
                              >
                                <IconEdit />
                              </button>
                              <button
                                type="button"
                                className="danger icon-only"
                                onClick={() => setItemToDelete(item)}
                                aria-label={`Eliminar ${item.name}`}
                                title="Eliminar registro"
                              >
                                <IconTrash />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {filteredItems.length > pageSize && (
            <Pagination
              page={safePage}
              totalPages={totalPages}
              totalItems={filteredItems.length}
              pageSize={pageSize}
              itemLabel="productos almacenados"
              onPageChange={setPage}
              onPageSizeChange={nextSize => {
                setPageSize(nextSize);
                setPage(1);
              }}
              pageSizeOptions={[10, 20, 50]}
            />
          )}
        </section>
      )}

      <p className="m" style={{ marginTop: '1.5rem', fontSize: '0.8125rem' }}>
        El Stock Almacenado sube automáticamente al registrar producción y baja al realizar despachos.
        {isAdmin
          ? ' Como Administrador puedes ajustar los umbrales de alerta de cada producto.'
          : ' Usa Merma / Retiro para dar de baja unidades dañadas o vencidas.'}
      </p>

      {isItemModalOpen && canManage && editingItem && (
        <ItemModal
          item={editingItem}
          onClose={() => setIsItemModalOpen(false)}
          onSave={handleSaveItem}
        />
      )}

      {stockModalItem && (
        <StockModal
          item={stockModalItem}
          type={stockModalType}
          onClose={() => setStockModalItem(null)}
          onConfirm={handleConfirmStockAdjust}
        />
      )}

      {itemToDelete && (
        <ConfirmModal
          title="Eliminar producto almacenado"
          message={`¿Estás seguro de que deseas eliminar '${itemToDelete.name}' del Stock Almacenado?`}
          confirmText="Eliminar"
          isDanger
          onConfirm={confirmDelete}
          onClose={() => setItemToDelete(null)}
        />
      )}
    </div>
  );
};

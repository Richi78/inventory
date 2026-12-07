import React, { useState, useEffect, useMemo } from 'react';
import type {
  InventoryItem,
  InventoryCategory,
  StockStatus,
  StockAdjustmentPayload
} from '../types/index.js';
import type { ItemFormData } from '../validators/schemas.js';
import { useAuth } from '../context/useAuth.js';
import { useInventoryStore } from '../stores/inventoryStore.js';
import { ConfirmModal } from './ConfirmModal.js';
import { ItemModal } from './ItemModal.js';
import { StockModal } from './StockModal.js';
import { Pagination } from './Pagination.js';
import { PastryLoading } from './PastryLoading.js';
import { SearchableSelect, type SearchableSelectOption } from './SearchableSelect.js';
import {
  IconPlus,
  IconMinus,
  IconEdit,
  IconTrash,
  IconSearch,
  IconAlert,
  IconClose
} from './Icons.js';

const RAW_CATEGORIES: InventoryCategory[] = ['Ingrediente', 'Material', 'Limpieza', 'Otros'];
const STATUS_LABELS: Record<StockStatus, string> = {
  urgente: 'Urgente',
  suficiente: 'Suficiente',
  abastecido: 'Abastecido'
};

const GROUP_BY_OPTIONS: SearchableSelectOption[] = [
  { value: 'category', label: 'Categoría' },
  { value: 'status', label: 'Estado de stock' },
  { value: 'all', label: 'Lista completa paginada' }
];

const STATUS_METER_COLORS: Record<StockStatus, string> = {
  urgente: 'var(--rf)',
  suficiente: 'var(--af)',
  abastecido: 'var(--ac)'
};

export const InventoryView: React.FC = () => {
  const { isAdmin, hasPermission } = useAuth();
  const canManage = hasPermission('inventory:manage');
  const canAdjust = hasPermission('inventory:adjust');

  const items = useInventoryStore(state => state.items);
  const loading = useInventoryStore(state => state.loading);
  const loaded = useInventoryStore(state => state.loaded);
  const error = useInventoryStore(state => state.error);
  const fetchItems = useInventoryStore(state => state.fetchItems);
  const createItem = useInventoryStore(state => state.createItem);
  const updateItem = useInventoryStore(state => state.updateItem);
  const adjustStock = useInventoryStore(state => state.adjustStock);
  const deleteItem = useInventoryStore(state => state.deleteItem);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [groupBy, setGroupBy] = useState<'category' | 'status' | 'all'>('category');
  const [groupPages, setGroupPages] = useState<Record<string, number>>({});
  const [pageSize, setPageSize] = useState(10);

  const [isItemModalOpen, setIsItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [stockModalItem, setStockModalItem] = useState<InventoryItem | null>(null);
  const [stockModalType, setStockModalType] = useState<'in' | 'out'>('in');
  const [itemToDelete, setItemToDelete] = useState<InventoryItem | null>(null);

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  const handleOpenNewItem = () => {
    if (!canManage) return;
    setEditingItem(null);
    setIsItemModalOpen(true);
  };

  const handleOpenEditItem = (item: InventoryItem) => {
    if (!canManage) return;
    setEditingItem(item);
    setIsItemModalOpen(true);
  };

  const handleSaveItem = async (data: ItemFormData) => {
    if (editingItem) {
      await updateItem(editingItem.id, data);
    } else {
      await createItem(data);
    }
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

  const rawItems = items;

  const statusCounts = useMemo(() => {
    const counts: Record<StockStatus, number> = {
      urgente: 0,
      suficiente: 0,
      abastecido: 0
    };
    rawItems.forEach(item => {
      if (counts[item.status] !== undefined) {
        counts[item.status]++;
      }
    });
    return counts;
  }, [rawItems]);

  const filteredItems = useMemo(() => {
    return rawItems.filter(item => {
      const matchesSearch = query
        ? item.name.toLowerCase().includes(query.toLowerCase().trim()) ||
          item.category.toLowerCase().includes(query.toLowerCase().trim())
        : true;
      const matchesStatus = statusFilter ? item.status === statusFilter : true;
      return matchesSearch && matchesStatus;
    });
  }, [rawItems, query, statusFilter]);

  const groupedData = useMemo(() => {
    if (groupBy === 'all') {
      return filteredItems.length > 0
        ? [{ key: 'all', title: 'Todos los insumos', items: filteredItems }]
        : [];
    } else if (groupBy === 'category') {
      return RAW_CATEGORIES.map(cat => ({
        key: cat,
        title: cat,
        items: filteredItems.filter(i => i.category === cat)
      })).filter(g => g.items.length > 0);
    } else {
      const statuses: StockStatus[] = ['urgente', 'suficiente', 'abastecido'];
      return statuses.map(st => ({
        key: st,
        title: STATUS_LABELS[st],
        items: filteredItems.filter(i => i.status === st)
      })).filter(g => g.items.length > 0);
    }
  }, [filteredItems, groupBy]);

  return (
    <div>
      {/* Cabecera de la vista */}
      <div className="page-header">
        <div>
          <h1>Inventario del Taller</h1>
          <p className="page-header-subtitle">
            Control de insumos, existencias en tiempo real y alertas de reposición.
          </p>
        </div>

        {canManage && (
          <button type="button" className="pri" onClick={handleOpenNewItem}>
            <IconPlus />
            <span>Nuevo insumo</span>
          </button>
        )}
      </div>

      {/* KPIs interactivos que filtran el inventario */}
      <div className="stats-grid" role="group" aria-label="Resumen de estado de inventario">
        <button
          type="button"
          className={`kpi-card ${statusFilter === '' ? 'active' : ''}`}
          onClick={() => {
            setStatusFilter('');
            setGroupPages({});
          }}
          aria-pressed={statusFilter === ''}
        >
          <span className="kpi-label">Total de insumos</span>
          <span className="kpi-value">{rawItems.length}</span>
          <span className="m" style={{ fontSize: '0.78rem' }}>Todos los registros activos</span>
        </button>

        <button
          type="button"
          className={`kpi-card ${statusFilter === 'urgente' ? 'active' : ''}`}
          onClick={() => {
            setStatusFilter(statusFilter === 'urgente' ? '' : 'urgente');
            setGroupPages({});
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
            setGroupPages({});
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
            setGroupPages({});
          }}
          aria-pressed={statusFilter === 'abastecido'}
        >
          <span className="kpi-label" style={{ color: 'var(--gf)' }}>Abastecido</span>
          <span className="kpi-value" style={{ color: 'var(--gf)' }}>{statusCounts.abastecido}</span>
          <span className="m" style={{ fontSize: '0.78rem' }}>≥ umbral óptimo</span>
        </button>
      </div>

      {/* Barra de búsqueda y agrupación */}
      <search>
        <div className="bar">
          <div className="search-field">
            <span className="search-field-icon">
              <IconSearch />
            </span>
            <input
              type="search"
              aria-label="Buscar insumo o categoría"
              placeholder="Buscar insumo o categoría…"
              value={query}
              onChange={e => {
                setQuery(e.target.value);
                setGroupPages({});
              }}
            />
            {query && (
              <button
                type="button"
                className="password-toggle-btn"
                onClick={() => {
                  setQuery('');
                  setGroupPages({});
                }}
                aria-label="Limpiar búsqueda"
                title="Limpiar búsqueda"
              >
                <IconClose size={14} />
              </button>
            )}
          </div>

          <span className="sp" />

          <label
            className="m"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.875rem', fontWeight: 500 }}
          >
            Agrupar por
            <SearchableSelect
              value={groupBy}
              options={GROUP_BY_OPTIONS}
              onChange={val => {
                setGroupBy(val as 'category' | 'status' | 'all');
                setGroupPages({});
              }}
              searchable={false}
              style={{ inlineSize: '195px' }}
              aria-label="Agrupar por"
            />
          </label>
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
          message="Cargando inventario del taller..."
          subtitle="Revisando existencias y alertas de reposición"
        />
      ) : groupedData.length === 0 ? (
        <div className="empty-state">
          <p style={{ margin: '0 0 0.5rem', fontWeight: 600, color: 'var(--fg)' }}>
            No se encontraron insumos
          </p>
          <p className="m" style={{ margin: 0, fontSize: '0.875rem' }}>
            Prueba ajustando tu búsqueda o quitando el filtro de estado activo.
          </p>
          {(query || statusFilter) && (
            <button
              type="button"
              className="sec"
              style={{ marginTop: '0.85rem' }}
              onClick={() => {
                setQuery('');
                setStatusFilter('');
              }}
            >
              Limpiar filtros
            </button>
          )}
        </div>
      ) : (
        groupedData.map(group => {
          const totalGroupPages = Math.max(1, Math.ceil(group.items.length / pageSize));
          const currentPage = Math.min(groupPages[group.key] || 1, totalGroupPages);
          const startIdx = (currentPage - 1) * pageSize;
          const visibleItems = group.items.slice(startIdx, startIdx + pageSize);

          return (
          <section key={group.key} style={{ marginBottom: '1.75rem' }}>
            <div className="section-title">
              <h3>
                {group.title}
                <span className="chip" style={{ fontSize: '0.75rem', padding: '0.15rem 0.55rem' }}>
                  {group.items.length}
                </span>
              </h3>
            </div>

            <div className="wrap" tabIndex={0} role="region" aria-label={`Tabla de ${group.title}`}>
              <table
                style={
                  (groupBy === 'status' || groupBy === 'all'
                    ? {
                        '--label-2': "'Categoría'",
                        '--label-3': "'Existencia'",
                        '--label-4': "'Estado'",
                        '--label-5': "'Acciones'"
                      }
                    : {
                        '--label-2': "'Existencia'",
                        '--label-3': "'Estado'",
                        '--label-4': "'Acciones'"
                      }) as unknown as React.CSSProperties
                }
              >
                <thead>
                  <tr>
                    <th>Insumo</th>
                    {(groupBy === 'status' || groupBy === 'all') && <th>Categoría</th>}
                    <th className="n">Existencia</th>
                    <th>Estado</th>
                    <th className="a">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleItems.map(item => {
                    const maxRef = item.maxThreshold > 0 ? item.maxThreshold : Math.max(item.quantity, 100);
                    const pct = Math.min(100, Math.max(6, Math.round((item.quantity / maxRef) * 100)));

                    return (
                      <tr key={item.id}>
                        <th scope="row">
                          <div style={{ fontWeight: 600, color: 'var(--fg)' }}>{item.name}</div>
                          <div className="m" style={{ fontSize: '0.775rem' }}>
                            Umbrales: mín {item.minThreshold.toLocaleString('es-BO')} · ópt {item.maxThreshold.toLocaleString('es-BO')} {item.unit}
                          </div>
                        </th>

                        {(groupBy === 'status' || groupBy === 'all') && (
                          <td>
                            <span className="chip" style={{ fontSize: '0.75rem', padding: '0.15rem 0.6rem' }}>
                              {item.category}
                            </span>
                          </td>
                        )}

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
                                  title="Registrar compra o ingreso de stock"
                                >
                                  <IconPlus size={14} />
                                  <span>Compra</span>
                                </button>
                                <button
                                  type="button"
                                  className="sec"
                                  onClick={() => handleOpenStockAdjust(item, 'out')}
                                  title="Registrar retiro o consumo de stock"
                                >
                                  <IconMinus size={14} />
                                  <span>Retiro</span>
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
                                  title="Editar propiedades del insumo"
                                >
                                  <IconEdit />
                                </button>
                                <button
                                  type="button"
                                  className="danger icon-only"
                                  onClick={() => setItemToDelete(item)}
                                  aria-label={`Eliminar ${item.name}`}
                                  title="Eliminar insumo"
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

            {group.items.length > 10 && (
              <Pagination
                page={currentPage}
                totalPages={totalGroupPages}
                totalItems={group.items.length}
                pageSize={pageSize}
                itemLabel="insumos"
                onPageChange={next => setGroupPages(prev => ({ ...prev, [group.key]: next }))}
                onPageSizeChange={nextSize => {
                  setPageSize(nextSize);
                  setGroupPages({});
                }}
                pageSizeOptions={[10, 20, 50]}
              />
            )}
          </section>
          );
        })
      )}

      <p className="m" style={{ marginTop: '1.5rem', fontSize: '0.8125rem' }}>
        Referencia de estados: <b>Urgente</b> ≤ umbral mínimo · <b>Abastecido</b> ≥ umbral óptimo · <b>Suficiente</b> en rango operativo.
        {isAdmin
          ? ' Como Administrador puedes ajustar los umbrales de cada insumo.'
          : ' Puedes registrar ingresos y consumos operativos del taller.'}
      </p>

      {isItemModalOpen && canManage && (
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
          title="Eliminar insumo"
          message={`¿Estás seguro de que deseas eliminar permanentemente '${itemToDelete.name}' del inventario?`}
          confirmText="Eliminar"
          isDanger
          onConfirm={confirmDelete}
          onClose={() => setItemToDelete(null)}
        />
      )}
    </div>
  );
};

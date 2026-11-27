import React, { useState, useEffect, useMemo } from 'react';
import type { InventoryItem, InventoryCategory, StockStatus } from '../types/index.js';
import { useAuth } from '../context/AuthContext.js';
import { api } from '../services/api.js';
import { ConfirmModal } from './ConfirmModal.js';

interface InventoryViewProps {
  onNewItem: () => void;
  onEditItem: (item: InventoryItem) => void;
  onAdjustStock: (item: InventoryItem, type: 'in' | 'out') => void;
  refreshTrigger: number;
}

const CATEGORIES: InventoryCategory[] = ['Ingrediente', 'Material', 'Limpieza', 'Otros'];
const STATUS_LABELS: Record<StockStatus, string> = {
  urgente: 'Urgente',
  suficiente: 'Suficiente',
  abastecido: 'Abastecido'
};

export const InventoryView: React.FC<InventoryViewProps> = ({
  onNewItem,
  onEditItem,
  onAdjustStock,
  refreshTrigger
}) => {
  const { isAdmin, hasPermission } = useAuth();
  const canManage = hasPermission('inventory:manage');
  const canAdjust = hasPermission('inventory:adjust');
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [groupBy, setGroupBy] = useState<'category' | 'status'>('category');

  // Modal de confirmación para eliminar ítem
  const [itemToDelete, setItemToDelete] = useState<InventoryItem | null>(null);

  const fetchItems = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await api.items.getAll();
      setItems(data);
    } catch (err: any) {
      setError(err.message || 'Error al cargar el inventario');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, [refreshTrigger]);

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    await api.items.delete(itemToDelete.id);
    fetchItems();
  };

  // Contadores por estado
  const statusCounts = useMemo(() => {
    const counts: Record<StockStatus, number> = {
      urgente: 0,
      suficiente: 0,
      abastecido: 0
    };
    items.forEach(item => {
      if (counts[item.status] !== undefined) {
        counts[item.status]++;
      }
    });
    return counts;
  }, [items]);

  // Filtrado
  const filteredItems = useMemo(() => {
    return items.filter(item => {
      const matchesSearch = query
        ? item.name.toLowerCase().includes(query.toLowerCase().trim())
        : true;
      const matchesStatus = statusFilter ? item.status === statusFilter : true;
      return matchesSearch && matchesStatus;
    });
  }, [items, query, statusFilter]);

  // Agrupamiento
  const groupedData = useMemo(() => {
    if (groupBy === 'category') {
      return CATEGORIES.map(cat => ({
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
      {/* Barra de Controles Superiores */}
      <div className="bar">
        {/* Permiso de gestión: Crear insumos */}
        {canManage && (
          <button className="pri" onClick={onNewItem}>
            + Nuevo ítem
          </button>
        )}

        <input
          type="text"
          placeholder="Buscar ítem…"
          value={query}
          onChange={e => setQuery(e.target.value)}
          style={{ minWidth: '220px' }}
        />

        <span className="sp" />

        <label className="m" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          Agrupar por
          <select
            value={groupBy}
            onChange={e => setGroupBy(e.target.value as 'category' | 'status')}
          >
            <option value="category">Categoría</option>
            <option value="status">Estado</option>
          </select>
        </label>
      </div>

      {/* Chips de Filtro de Estado */}
      <div className="bar">
        <button
          className={`chip ${statusFilter === '' ? 'on' : ''}`}
          onClick={() => setStatusFilter('')}
        >
          Todos ({items.length})
        </button>

        <button
          className={`chip b u ${statusFilter === 'urgente' ? 'on' : ''}`}
          onClick={() => setStatusFilter('urgente')}
        >
          Urgente ({statusCounts.urgente})
        </button>

        <button
          className={`chip b s ${statusFilter === 'suficiente' ? 'on' : ''}`}
          onClick={() => setStatusFilter('suficiente')}
        >
          Suficiente ({statusCounts.suficiente})
        </button>

        <button
          className={`chip b a ${statusFilter === 'abastecido' ? 'on' : ''}`}
          onClick={() => setStatusFilter('abastecido')}
        >
          Abastecido ({statusCounts.abastecido})
        </button>
      </div>

      {/* Mensaje de error si falla */}
      {error && <div className="general-error">{error}</div>}

      {/* Tabla con los grupos */}
      {loading ? (
        <p className="m">Cargando inventario...</p>
      ) : groupedData.length === 0 ? (
        <p className="m">No se encontraron ítems para los filtros seleccionados.</p>
      ) : (
        groupedData.map(group => (
          <div key={group.key} style={{ marginBottom: '20px' }}>
            <h3>
              {group.title} <small>({group.items.length})</small>
            </h3>

            <div className="wrap">
              <table>
                <thead>
                  <tr>
                    <th>Insumo</th>
                    {groupBy === 'status' && <th>Categoría</th>}
                    <th className="n">Cantidad</th>
                    <th>Estado</th>
                    <th className="a">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {group.items.map(item => (
                    <tr key={item.id}>
                      <td>
                        <b>{item.name}</b>
                        {groupBy === 'status' && <small style={{ display: 'block' }}>{item.category}</small>}
                      </td>

                      {groupBy === 'status' && <td>{item.category}</td>}

                      <td className="n">
                        <b>{item.quantity.toLocaleString('es-BO')}</b> {item.unit}
                      </td>

                      <td>
                        <span className={`b ${item.status[0]}`}>
                          {STATUS_LABELS[item.status]}
                        </span>
                      </td>

                      <td className="a">
                        {canAdjust && (
                          <>
                            <button
                              type="button"
                              className="sec"
                              onClick={() => onAdjustStock(item, 'in')}
                              title="Registrar compra o ingreso de stock"
                            >
                              + Compra
                            </button>
                            <button
                              type="button"
                              className="sec"
                              onClick={() => onAdjustStock(item, 'out')}
                              title="Registrar retiro o consumo de stock"
                            >
                              − Retiro
                            </button>
                          </>
                        )}

                        {/* Permiso de gestión: Editar y Eliminar */}
                        {canManage && (
                          <>
                            <button
                              type="button"
                              className="sec"
                              onClick={() => onEditItem(item)}
                              title="Editar propiedades del insumo"
                            >
                              ✎
                            </button>
                            <button
                              type="button"
                              className="danger"
                              onClick={() => setItemToDelete(item)}
                              title="Eliminar insumo"
                            >
                              ✕
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))
      )}

      <p className="m" style={{ marginTop: '24px', fontSize: '13px' }}>
        Estado: <b>Urgente</b> ≤ umbral bajo · <b>Abastecido</b> ≥ umbral alto · <b>Suficiente</b> entre ambos.
        {isAdmin
          ? ' Como Administrador puedes editar los umbrales haciendo clic en ✎.'
          : ' Tienes permisos de operador para registrar compras y retiros de insumos.'}
      </p>

      {/* Modal de confirmación para eliminar ítem (sin native alerts) */}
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

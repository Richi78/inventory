import React, { useState, useEffect } from 'react';
import type {
  ProductDetail,
  OrderCalculationResult,
  ProductionOrderDetail
} from '../types/index.js';
import { api } from '../services/api.js';
import { ConfirmModal } from './ConfirmModal.js';
import { NumericInput } from './NumericInput.js';
import { useAuth } from '../context/AuthContext.js';

interface DailyOrderViewProps {
  onOrderProcessed: () => void;
}

export const DailyOrderView: React.FC<DailyOrderViewProps> = ({ onOrderProcessed }) => {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('orders:create');
  const canUndo = hasPermission('orders:undo');

  const [products, setProducts] = useState<ProductDetail[]>([]);
  const [orders, setOrders] = useState<ProductionOrderDetail[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal de confirmación para anular orden
  const [orderToUndo, setOrderToUndo] = useState<{ id: string; date: string } | null>(null);

  // Formulario de la orden actual
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Array<{ productId: string; recipesCount: number }>>([]);
  const [force, setForce] = useState(false);

  // Estado del cálculo en vivo
  const [calculation, setCalculation] = useState<OrderCalculationResult | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [prodsData, ordersData] = await Promise.all([
        api.products.getAll(),
        api.orders.getAll()
      ]);
      setProducts(prodsData);
      setOrders(ordersData);

      if (prodsData.length > 0 && lines.length === 0) {
        setLines([{ productId: prodsData[0].id, recipesCount: 1 }]);
      }
    } catch (err: any) {
      setError(err.message || 'Error al cargar datos de producción');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Calcular necesidades cada vez que cambian las líneas
  useEffect(() => {
    const validLines = lines.filter(l => l.productId && l.recipesCount > 0);
    if (validLines.length === 0) {
      setCalculation(null);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setCalculating(true);
        const res = await api.orders.calculate(validLines);
        setCalculation(res);
      } catch (err: any) {
        console.error('Error al calcular necesidades:', err);
      } finally {
        setCalculating(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [lines]);

  const handleAddLine = () => {
    if (products.length === 0) return;
    setLines(prev => [...prev, { productId: products[0].id, recipesCount: 1 }]);
  };

  const handleRemoveLine = (index: number) => {
    setLines(prev => {
      const updated = prev.filter((_, idx) => idx !== index);
      return updated.length > 0 ? updated : [{ productId: products[0]?.id || '', recipesCount: 1 }];
    });
  };

  const handleLineChange = (index: number, field: 'productId' | 'recipesCount', value: any) => {
    setLines(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const handleSubmitOrder = async () => {
    setError(null);
    const validLines = lines.filter(l => l.productId && l.recipesCount > 0);

    if (validLines.length === 0) {
      setError('Agrega al menos un producto con cantidad mayor a 0');
      return;
    }

    if (calculation?.hasShortage && !force) {
      setError('Faltan insumos en inventario. Marca la casilla para confirmar el registro.');
      return;
    }

    try {
      setSubmitting(true);
      await api.orders.create({
        date,
        notes: notes || undefined,
        force,
        items: validLines
      });

      // Limpiar y refrescar
      setNotes('');
      setForce(false);
      if (products.length > 0) {
        setLines([{ productId: products[0].id, recipesCount: 1 }]);
      }
      await fetchData();
      onOrderProcessed();
    } catch (err: any) {
      setError(err.message || 'Error al registrar orden');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmUndoOrder = async () => {
    if (!orderToUndo) return;
    await api.orders.undo(orderToUndo.id);
    await fetchData();
    onOrderProcessed();
  };

  if (loading) {
    return <p className="m">Cargando módulo de orden del día...</p>;
  }

  if (products.length === 0) {
    return (
      <div className="card">
        <h3>Primero crea un producto</h3>
        <p className="m">
          Para registrar una orden de producción, primero debes cargar al menos una receta en la pestaña{' '}
          <b>Productos</b>.
        </p>
      </div>
    );
  }

  return (
    <div>
      {error && <div className="general-error">{error}</div>}

      {/* Tarjeta de Formulario de Orden */}
      <div className="card">
        <b style={{ fontSize: '16px' }}>📝 Nueva Orden de Producción Diaria</b>

        <div className="row" style={{ marginTop: '12px' }}>
          <label className="m" style={{ minWidth: '160px' }}>
            Fecha de producción
            <input
              type="date"
              value={date}
              onChange={e => setDate(e.target.value)}
              style={{ width: '100%', marginTop: '3px' }}
            />
          </label>

          <label className="m" style={{ flex: 1 }}>
            Notas / Lote (opcional)
            <input
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Ej. Tanda mañana, Pedido especial..."
              style={{ width: '100%', marginTop: '3px' }}
            />
          </label>
        </div>

        <p className="m" style={{ margin: '14px 0 8px', fontWeight: 600 }}>
          Productos a preparar en la jornada:
        </p>

        {lines.map((line, idx) => {
          const selectedProduct = products.find(p => p.id === line.productId);
          const yieldTotal = selectedProduct ? selectedProduct.yieldQuantity * line.recipesCount : 0;

          return (
            <div key={idx} className="row" style={{ alignItems: 'center' }}>
              <select
                style={{ flex: 1 }}
                value={line.productId}
                onChange={e => handleLineChange(idx, 'productId', e.target.value)}
              >
                {products.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <NumericInput
                style={{ width: '90px' }}
                value={line.recipesCount}
                onChange={val => handleLineChange(idx, 'recipesCount', val)}
                placeholder="1"
                min={0.1}
              />

              <span className="m" style={{ minWidth: '180px', fontSize: '13px' }}>
                receta(s) = <b>{yieldTotal.toLocaleString('es-BO')}</b>{' '}
                {selectedProduct?.yieldUnit.split(' ')[0] || ''}
              </span>

              <button
                type="button"
                className="danger"
                style={{ padding: '6px 10px' }}
                onClick={() => handleRemoveLine(idx)}
                title="Quitar producto de la orden"
              >
                ✕
              </button>
            </div>
          );
        })}

        <button
          type="button"
          className="sec"
          style={{ marginTop: '8px', fontSize: '13px' }}
          onClick={handleAddLine}
        >
          + Agregar otro producto
        </button>
      </div>

      {/* Tabla de Consumo de Inventario en Vivo */}
      {calculating && <p className="m">Calculando disponibilidad de insumos...</p>}

      {calculation && calculation.requirements.length > 0 && (
        <div style={{ marginTop: '20px' }}>
          <h3>
            Consumo estimado del inventario <small>({calculation.requirements.length} insumos)</small>
          </h3>

          <div className="wrap">
            <table>
              <thead>
                <tr>
                  <th>Insumo</th>
                  <th className="n">Necesario</th>
                  <th className="n">Disponible</th>
                  <th className="n">Quedaría</th>
                </tr>
              </thead>
              <tbody>
                {calculation.requirements.map(req => {
                  return (
                    <tr
                      key={req.itemId}
                      style={{
                        backgroundColor: req.isShort ? 'var(--rb)' : undefined
                      }}
                    >
                      <td>
                        <b>{req.itemName}</b>
                      </td>
                      <td className="n">
                        <b>{req.needed.toLocaleString('es-BO')}</b> {req.itemUnit}
                      </td>
                      <td className="n">
                        {req.available.toLocaleString('es-BO')} {req.itemUnit}
                      </td>
                      <td className="n" style={{ color: req.isShort ? 'var(--rf)' : undefined }}>
                        {req.isShort ? (
                          <b>Falta {req.shortage.toLocaleString('es-BO')} {req.itemUnit}</b>
                        ) : (
                          `${req.remaining.toLocaleString('es-BO')} ${req.itemUnit}`
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {calculation.hasShortage && (
            <div style={{ marginTop: '12px' }}>
              <p style={{ color: 'var(--rf)', fontWeight: 600, margin: '4px 0' }}>
                ⚠️ Faltan {calculation.shortageCount} insumo(s) en inventario para completar la orden.
              </p>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={force}
                  onChange={e => setForce(e.target.checked)}
                />
                Registrar igualmente (los insumos faltantes quedarán en 0)
              </label>
            </div>
          )}

          <div className="bar" style={{ marginTop: '16px' }}>
            {canCreate ? (
              <button
                className="pri"
                onClick={handleSubmitOrder}
                disabled={submitting || (calculation.hasShortage && !force)}
                style={{ padding: '10px 18px', fontSize: '15px' }}
              >
                {submitting ? 'Procesando...' : 'Registrar orden y descontar inventario'}
              </button>
            ) : (
              <p className="m" style={{ fontStyle: 'italic', margin: 0 }}>
                ℹ️ Tienes permiso de consulta. Para registrar producción necesitas el permiso 'orders:create'.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Historial de Órdenes Registradas */}
      <div style={{ marginTop: '36px' }}>
        <h3>Órdenes de producción registradas ({orders.length})</h3>

        {orders.length === 0 ? (
          <p className="m">Aún no se han registrado órdenes de producción.</p>
        ) : (
          orders.map(o => (
            <div key={o.id} className="card">
              <div className="row">
                <b style={{ fontSize: '15px' }}>
                  📅 Fecha: {o.date.split('-').reverse().join('/')}
                  {o.notes && <small style={{ marginLeft: '8px' }}>— {o.notes}</small>}
                </b>
                <span className="sp" />
                {canUndo && (
                  <button
                    type="button"
                    className="danger"
                    style={{ fontSize: '13px' }}
                    onClick={() => setOrderToUndo({ id: o.id, date: o.date })}
                    title="Devolver las cantidades descontadas al inventario"
                  >
                    Anular y devolver al inventario
                  </button>
                )}
              </div>

              <p className="m" style={{ margin: '4px 0 6px', fontWeight: 600 }}>
                Productos preparados:
              </p>
              <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '14px' }}>
                {o.items.map((it, idx) => (
                  <li key={idx}>
                    {it.productName} × <b>{it.recipesCount}</b> receta(s) ({it.yieldTotal}{' '}
                    {it.yieldUnit})
                  </li>
                ))}
              </ul>

              {o.consumptions.length > 0 && (
                <div style={{ marginTop: '8px' }}>
                  <p className="m" style={{ fontSize: '12px', margin: '4px 0' }}>
                    Insumos descontados: {o.consumptions.map(c => `${c.itemName} (${c.quantity} ${c.itemUnit})`).join(', ')}
                  </p>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Modal de confirmación para anular orden */}
      {orderToUndo && (
        <ConfirmModal
          title="Anular orden de producción"
          message={`¿Estás seguro de anular la orden del día ${orderToUndo.date.split('-').reverse().join('/')}? Todos los insumos descontados serán devueltos automáticamente al inventario.`}
          confirmText="Anular y devolver insumos"
          isDanger
          onConfirm={confirmUndoOrder}
          onClose={() => setOrderToUndo(null)}
        />
      )}
    </div>
  );
};

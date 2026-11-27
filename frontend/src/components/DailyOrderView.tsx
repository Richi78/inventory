import React, { useState, useEffect, useId } from 'react';
import type {
  ProductDetail,
  OrderCalculationResult,
  ProductionOrderDetail
} from '../types/index.js';
import { api } from '../services/api.js';
import { ConfirmModal } from './ConfirmModal.js';
import { NumericInput } from './NumericInput.js';
import { useAuth } from '../context/AuthContext.js';
import { IconPlus, IconTrash, IconAlert, IconOrders, IconCheck, IconRefresh } from './Icons.js';

interface DailyOrderViewProps {
  onOrderProcessed: () => void;
}

export const DailyOrderView: React.FC<DailyOrderViewProps> = ({ onOrderProcessed }) => {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('orders:create');
  const canUndo = hasPermission('orders:undo');

  const dateId = useId();
  const notesId = useId();

  const [products, setProducts] = useState<ProductDetail[]>([]);
  const [orders, setOrders] = useState<ProductionOrderDetail[]>([]);
  const [loading, setLoading] = useState(true);

  const [orderToUndo, setOrderToUndo] = useState<{ id: string; date: string } | null>(null);

  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Array<{ productId: string; recipesCount: number }>>([]);
  const [force, setForce] = useState(false);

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
    return (
      <div className="empty-state">
        <p style={{ margin: 0 }}>Cargando módulo de orden del día...</p>
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className="empty-state">
        <h3>Primero crea un producto</h3>
        <p className="m" style={{ marginTop: '0.5rem' }}>
          Para registrar una orden de producción, primero debes cargar al menos una receta en la pestaña{' '}
          <b>Recetas</b>.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Orden del Día y Producción</h1>
          <p className="page-header-subtitle">
            Planifica la tanda diaria, calcula el consumo de insumos al instante y descuenta del inventario.
          </p>
        </div>
      </div>

      {error && (
        <div className="general-error" role="alert">
          <IconAlert />
          <span>{error}</span>
        </div>
      )}

      {/* Workspace 2 columnas: Formulario + Calculadora en vivo */}
      <div className="order-workspace">
        {/* Columna izquierda: Configuración de orden */}
        <section className="card" aria-label="Formulario de orden de producción">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
            <IconOrders size={20} />
            <h2 style={{ fontSize: '1.05rem', margin: 0 }}>Nueva Orden de Producción</h2>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(150px, 180px) 1fr', gap: '0.75rem', marginBottom: '1.15rem' }}>
            <div>
              <label htmlFor={dateId} style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                Fecha de producción
              </label>
              <input
                id={dateId}
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                style={{ width: '100%' }}
              />
            </div>

            <div>
              <label htmlFor={notesId} style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                Notas / Tanda (opcional)
              </label>
              <input
                id={notesId}
                type="text"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Ej. Tanda mañana, Pedido especial..."
                style={{ width: '100%' }}
              />
            </div>
          </div>

          <div
            className="m"
            style={{ fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.55rem' }}
          >
            Productos a preparar en la jornada
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {lines.map((line, idx) => {
              const selectedProduct = products.find(p => p.id === line.productId);
              const yieldTotal = selectedProduct ? selectedProduct.yieldQuantity * line.recipesCount : 0;

              return (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    flexWrap: 'wrap',
                    padding: '0.5rem',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--bd)'
                  }}
                >
                  <select
                    aria-label={`Producto línea ${idx + 1}`}
                    style={{ flex: '1 1 180px' }}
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
                    aria-label={`Cantidad de recetas línea ${idx + 1}`}
                    style={{ width: '78px', textAlign: 'center' }}
                    value={line.recipesCount}
                    onChange={val => handleLineChange(idx, 'recipesCount', val)}
                    placeholder="1"
                    min={0.1}
                  />

                  <span className="chip" style={{ fontSize: '0.775rem', fontVariantNumeric: 'tabular-nums' }}>
                    = <b>{yieldTotal.toLocaleString('es-BO')}</b> {selectedProduct?.yieldUnit.split(' ')[0] || ''}
                  </span>

                  <button
                    type="button"
                    className="danger icon-only"
                    onClick={() => handleRemoveLine(idx)}
                    aria-label="Quitar producto de la orden"
                    title="Quitar producto de la orden"
                  >
                    <IconTrash size={14} />
                  </button>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            className="sec"
            style={{ marginTop: '0.75rem', fontSize: '0.85rem' }}
            onClick={handleAddLine}
          >
            <IconPlus size={15} />
            <span>Agregar otro producto</span>
          </button>
        </section>

        {/* Columna derecha: Calculadora en vivo */}
        <section className="card" aria-label="Consumo estimado de inventario">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem' }}>
            <h2 style={{ fontSize: '1.05rem', margin: 0 }}>Consumo Estimado</h2>
            {calculation && (
              <span className="chip" style={{ fontSize: '0.75rem' }}>
                {calculating ? 'Calculando...' : `${calculation.requirements.length} insumos`}
              </span>
            )}
          </div>

          {!calculation || calculation.requirements.length === 0 ? (
            <p className="m" style={{ fontSize: '0.875rem', margin: 0 }}>
              Selecciona productos y cantidades para calcular los insumos necesarios.
            </p>
          ) : (
            <>
              <div className="wrap" tabIndex={0} role="region" aria-label="Desglose de consumo de insumos">
                <table style={{ minWidth: '340px' }}>
                  <thead>
                    <tr>
                      <th>Insumo</th>
                      <th className="n">Necesario</th>
                      <th className="n">Quedaría</th>
                    </tr>
                  </thead>
                  <tbody>
                    {calculation.requirements.map(req => (
                      <tr
                        key={req.itemId}
                        style={{
                          backgroundColor: req.isShort ? 'var(--rb)' : undefined
                        }}
                      >
                        <td>
                          <div style={{ fontWeight: 600 }}>{req.itemName}</div>
                          <div className="m" style={{ fontSize: '0.75rem' }}>
                            Stock: {req.available.toLocaleString('es-BO')} {req.itemUnit}
                          </div>
                        </td>
                        <td className="n">
                          <b>{req.needed.toLocaleString('es-BO')}</b> {req.itemUnit}
                        </td>
                        <td className="n" style={{ color: req.isShort ? 'var(--rf)' : 'var(--gf)', fontWeight: 600 }}>
                          {req.isShort ? (
                            <span>⚠️ Falta {req.shortage.toLocaleString('es-BO')} {req.itemUnit}</span>
                          ) : (
                            <span>{req.remaining.toLocaleString('es-BO')} {req.itemUnit}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {calculation.hasShortage && (
                <div className="general-error" style={{ marginTop: '0.85rem', flexDirection: 'column', gap: '0.45rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <IconAlert />
                    <span>Faltan {calculation.shortageCount} insumo(s) en inventario para cubrir esta orden.</span>
                  </div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.825rem' }}>
                    <input
                      type="checkbox"
                      checked={force}
                      onChange={e => setForce(e.target.checked)}
                    />
                    <span>Registrar igualmente (insumos faltantes quedarán en 0)</span>
                  </label>
                </div>
              )}

              <div style={{ marginTop: '1rem' }}>
                {canCreate ? (
                  <button
                    type="button"
                    className="pri"
                    onClick={handleSubmitOrder}
                    disabled={submitting || (calculation.hasShortage && !force)}
                    style={{ width: '100%', padding: '0.7rem' }}
                  >
                    <IconCheck />
                    <span>{submitting ? 'Procesando orden...' : 'Registrar orden y descontar inventario'}</span>
                  </button>
                ) : (
                  <p className="m" style={{ fontStyle: 'italic', fontSize: '0.85rem', margin: 0 }}>
                    ℹ️ Permiso de solo consulta. Para registrar producción requieres 'orders:create'.
                  </p>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Historial de Órdenes */}
      <section style={{ marginTop: '2rem' }}>
        <div className="section-title">
          <h3>
            Historial de Órdenes
            <span className="chip" style={{ fontSize: '0.75rem', padding: '0.15rem 0.55rem' }}>
              {orders.length}
            </span>
          </h3>
        </div>

        {orders.length === 0 ? (
          <div className="empty-state">
            <p className="m" style={{ margin: 0 }}>Aún no se han registrado órdenes de producción.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {orders.map(o => (
              <article key={o.id} className="card" style={{ marginBottom: 0 }}>
                <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.65rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <span className="b a">
                      📅 {o.date.split('-').reverse().join('/')}
                    </span>
                    {o.notes && <b style={{ fontSize: '0.95rem' }}>{o.notes}</b>}
                  </div>

                  {canUndo && (
                    <button
                      type="button"
                      className="danger"
                      style={{ fontSize: '0.8rem', padding: '0.35rem 0.7rem', minBlockSize: '30px' }}
                      onClick={() => setOrderToUndo({ id: o.id, date: o.date })}
                      title="Devolver las cantidades descontadas al inventario"
                    >
                      <IconRefresh size={14} />
                      <span>Anular y devolver</span>
                    </button>
                  )}
                </header>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '0.5rem' }}>
                  {o.items.map((it, idx) => (
                    <span key={idx} className="chip" style={{ fontSize: '0.825rem' }}>
                      <b>{it.productName}</b> × {it.recipesCount} receta(s) ({it.yieldTotal} {it.yieldUnit})
                    </span>
                  ))}
                </div>

                {o.consumptions.length > 0 && (
                  <p className="m" style={{ fontSize: '0.785rem', margin: 0 }}>
                    <b>Insumos descontados:</b>{' '}
                    {o.consumptions.map(c => `${c.itemName} (${c.quantity.toLocaleString('es-BO')} ${c.itemUnit})`).join(' · ')}
                  </p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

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

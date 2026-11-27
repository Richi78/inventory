import React, { useState, useEffect, useId, useCallback } from 'react';
import {
  BAKE_OUTCOME_OPTIONS,
  KITCHEN_TAG_OPTIONS,
  type ProductDetail,
  type OrderCalculationResult,
  type DailyOrderSummary
} from '../types/index.js';
import { api } from '../services/api.js';
import { ConfirmModal } from './ConfirmModal.js';
import { NumericInput } from './NumericInput.js';
import { Pagination } from './Pagination.js';
import { PastryLoading } from './PastryLoading.js';
import { useAuth } from '../context/AuthContext.js';
import { IconPlus, IconTrash, IconAlert, IconOrders, IconCheck, IconRefresh, IconClose } from './Icons.js';

interface DailyOrderViewProps {
  onOrderProcessed: () => void;
}

const RECIPE_PRESETS = [
  { label: '¼', value: 0.25, title: 'Un cuarto de receta (0.25)' },
  { label: '½', value: 0.5, title: 'Media receta (0.5)' },
  { label: '1', value: 1, title: 'Receta completa (1)' },
  { label: '1½', value: 1.5, title: 'Una receta y media (1.5)' },
  { label: '2', value: 2, title: 'Doble receta (2)' }
];

function formatDateHeading(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dateObj = new Date(y, m - 1, d);
  const formatted = dateObj.toLocaleDateString('es-BO', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatRecipeFraction(count: number): string {
  if (count === 0.25) return '¼ receta';
  if (count === 0.5) return '½ receta';
  if (count === 0.75) return '¾ receta';
  if (count === 1) return '1 receta';
  if (count === 1.5) return '1½ recetas';
  return `${count.toLocaleString('es-BO')} recetas`;
}

function getOutcomeBadgeClass(outcome: string): string {
  if (outcome === 'Horneado correcto') return 'b a';
  if (
    outcome === 'Se quemó' ||
    outcome === 'Se echó a perder' ||
    outcome === 'Se cayó o rompió'
  ) {
    return 'b u';
  }
  return 'b s';
}

function getOutcomeEmoji(outcome: string): string {
  switch (outcome) {
    case 'Horneado correcto':
      return '✅';
    case 'Se quemó':
      return '🔥';
    case 'Salió crudo / mal cocido':
      return '🥣';
    case 'Se echó a perder':
      return '⚠️';
    case 'Se cayó o rompió':
      return '💥';
    case 'Defecto de masa o textura':
      return '🥐';
    case 'Prueba de receta':
      return '🧪';
    default:
      return '📋';
  }
}

export const DailyOrderView: React.FC<DailyOrderViewProps> = ({ onOrderProcessed }) => {
  const { user, hasPermission } = useAuth();
  const canCreate = hasPermission('orders:create');
  const canUndo = hasPermission('orders:undo');

  const dateId = useId();
  const notesId = useId();
  const outcomeId = useId();
  const filterDateId = useId();
  const filterOutcomeId = useId();

  const [products, setProducts] = useState<ProductDetail[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  // Resumen paginado por día (qué se horneó y qué se consumió)
  const [dailyDays, setDailyDays] = useState<DailyOrderSummary[]>([]);
  const [loadingDays, setLoadingDays] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [totalDays, setTotalDays] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalOrders, setTotalOrders] = useState(0);
  const [filterDate, setFilterDate] = useState('');
  const [filterOutcome, setFilterOutcome] = useState('');
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});

  const [orderToUndo, setOrderToUndo] = useState<{ id: string; date: string } | null>(null);

  // Formulario de registro del día
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [notes, setNotes] = useState('');
  const [outcome, setOutcome] = useState<string>('Horneado correcto');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [lines, setLines] = useState<Array<{ productId: string; recipesCount: number }>>([]);
  const [force, setForce] = useState(false);

  const [calculation, setCalculation] = useState<OrderCalculationResult | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const fetchProducts = async () => {
    try {
      setLoadingProducts(true);
      const prodsData = await api.products.getAll();
      setProducts(prodsData);
      if (prodsData.length > 0) {
        setLines(prev => (prev.length === 0 ? [{ productId: prodsData[0].id, recipesCount: 1 }] : prev));
      }
    } catch (err: any) {
      setError(err.message || 'Error al cargar recetas');
    } finally {
      setLoadingProducts(false);
    }
  };

  const fetchDailySummary = useCallback(async () => {
    try {
      setLoadingDays(true);
      const res = await api.orders.getDailySummary({
        page,
        limit: pageSize,
        date: filterDate || undefined,
        outcome: filterOutcome || undefined
      });
      setDailyDays(res.days);
      setTotalDays(res.pagination.totalDays);
      setTotalPages(res.pagination.totalPages);
      setTotalOrders(res.pagination.totalOrders);
    } catch (err: any) {
      setError(err.message || 'Error al cargar resumen por día');
    } finally {
      setLoadingDays(false);
    }
  }, [page, pageSize, filterDate, filterOutcome]);

  useEffect(() => {
    fetchProducts();
  }, []);

  useEffect(() => {
    fetchDailySummary();
  }, [fetchDailySummary]);

  // Cálculo en vivo de insumos según recetas completas o medias recetas elegidas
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
    }, 220);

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

  const toggleTag = (tag: string) => {
    setSelectedTags(prev => (prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]));
  };

  const handleSubmitOrder = async () => {
    setError(null);
    setSuccessMessage(null);
    const validLines = lines.filter(l => l.productId && l.recipesCount > 0);

    if (validLines.length === 0) {
      setError('Agrega al menos un producto horneado con cantidad mayor a 0');
      return;
    }

    if (calculation?.hasShortage && !force) {
      setError('Faltan insumos en inventario. Marca la casilla si deseas registrarlo de todas formas.');
      return;
    }

    try {
      setSubmitting(true);
      const created = await api.orders.create({
        date,
        notes: notes || undefined,
        outcome,
        tags: selectedTags,
        force,
        items: validLines
      });

      const consumedSummary = created.consumptions
        .slice(0, 4)
        .map(c => `${c.itemName} (-${c.quantity.toLocaleString('es-BO')} ${c.itemUnit})`)
        .join(', ');
      const extraCount = created.consumptions.length > 4 ? ` y ${created.consumptions.length - 4} más` : '';

      setSuccessMessage(
        `Horneado del ${date.split('-').reverse().join('/')} (${created.outcome}) registrado: ${consumedSummary}${extraCount}.`
      );

      setNotes('');
      setOutcome('Horneado correcto');
      setSelectedTags([]);
      setForce(false);
      if (products.length > 0) {
        setLines([{ productId: products[0].id, recipesCount: 1 }]);
      }
      setPage(1);
      await fetchDailySummary();
      onOrderProcessed();
    } catch (err: any) {
      setError(err.message || 'Error al registrar el horneado');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmUndoOrder = async () => {
    if (!orderToUndo) return;
    await api.orders.undo(orderToUndo.id);
    setSuccessMessage(`Tanda del ${orderToUndo.date.split('-').reverse().join('/')} anulada y stock devuelto al inventario.`);
    await fetchDailySummary();
    onOrderProcessed();
  };

  const toggleDayExpand = (dayDate: string) => {
    setExpandedDays(prev => ({ ...prev, [dayDate]: !prev[dayDate] }));
  };

  if (loadingProducts) {
    return (
      <PastryLoading
        message="Preparando módulo de orden del día..."
        subtitle="Cargando recetas listas para hornear"
      />
    );
  }

  if (products.length === 0) {
    return (
      <div className="empty-state">
        <h3>Primero crea un producto</h3>
        <p className="m" style={{ marginTop: '0.5rem' }}>
          Para registrar lo horneado del día, primero debes cargar al menos una receta en la pestaña{' '}
          <b>Recetas</b>.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Orden del Día y Consumo</h1>
          <p className="page-header-subtitle">
            Registra lo horneado por fecha (recetas completas, medias recetas o fracciones) para descontar insumos del inventario automáticamente.
          </p>
        </div>
      </div>

      {error && (
        <div className="general-error" role="alert">
          <IconAlert />
          <span>{error}</span>
        </div>
      )}

      {successMessage && (
        <div className="success-banner" role="status">
          <IconCheck />
          <span style={{ flex: 1 }}>{successMessage}</span>
          <button
            type="button"
            className="sec icon-only"
            style={{ border: 'none', background: 'transparent', minBlockSize: '24px', padding: '0.15rem' }}
            onClick={() => setSuccessMessage(null)}
            aria-label="Cerrar notificación"
          >
            <IconClose size={14} />
          </button>
        </div>
      )}

      {/* Workspace 2 columnas: Registro de Horneado + Descuento en vivo */}
      <div className="order-workspace">
        {/* Columna izquierda: Registro de lo horneado */}
        <section className="card" aria-label="Registrar lo horneado por fecha">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            <IconOrders size={20} />
            <h2 style={{ fontSize: '1.05rem', margin: 0 }}>Registrar lo horneado</h2>
            {user && (
              <span
                className="chip"
                style={{ fontSize: '0.75rem', padding: '0.2rem 0.6rem', marginLeft: 'auto' }}
                title="Usuario que quedará registrado como autor de esta tanda"
              >
                👤 {user.name} (@{user.username})
              </span>
            )}
          </div>

          <div className="form-grid-date-notes">
            <div>
              <label htmlFor={dateId} style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                Fecha de horneado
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
                Tanda / Nota (opcional)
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

          <div style={{ marginBottom: '0.9rem' }}>
            <label htmlFor={outcomeId} style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, marginBottom: '0.25rem' }}>
              Resultado del horneado
            </label>
            <select
              id={outcomeId}
              value={outcome}
              onChange={e => setOutcome(e.target.value)}
              style={{ width: '100%' }}
            >
              {BAKE_OUTCOME_OPTIONS.map(opt => (
                <option key={opt} value={opt}>
                  {getOutcomeEmoji(opt)} {opt}
                </option>
              ))}
            </select>
          </div>

          <div style={{ marginBottom: '1.1rem' }}>
            <div
              className="m"
              style={{ fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.45rem' }}
            >
              Etiquetas rápidas de cocina (opcional)
            </div>
            <div role="group" aria-label="Etiquetas rápidas de cocina" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {KITCHEN_TAG_OPTIONS.map(tag => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    className={`tag-toggle${active ? ' active' : ''}`}
                    aria-pressed={active}
                    onClick={() => toggleTag(tag)}
                  >
                    {active ? '✓ ' : ''}
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className="m"
            style={{ fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.55rem' }}
          >
            Productos y porción de receta horneada
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {lines.map((line, idx) => {
              const selectedProduct = products.find(p => p.id === line.productId);
              const yieldTotal = selectedProduct
                ? Math.round(selectedProduct.yieldQuantity * line.recipesCount * 100) / 100
                : 0;

              return (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                    padding: '0.65rem 0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--bd)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <select
                      aria-label={`Producto línea ${idx + 1}`}
                      style={{ flex: '1 1 180px', minWidth: 0 }}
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
                      min={0.05}
                    />

                    <button
                      type="button"
                      className="danger icon-only"
                      onClick={() => handleRemoveLine(idx)}
                      aria-label="Quitar producto de la orden"
                      title="Quitar producto"
                    >
                      <IconTrash size={14} />
                    </button>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <div className="fraction-presets" role="group" aria-label="Fracciones rápidas de receta">
                      <span className="m" style={{ fontSize: '0.75rem', marginRight: '0.15rem' }}>Porción:</span>
                      {RECIPE_PRESETS.map(preset => (
                        <button
                          key={preset.label}
                          type="button"
                          className={`fraction-btn ${line.recipesCount === preset.value ? 'active' : ''}`}
                          onClick={() => handleLineChange(idx, 'recipesCount', preset.value)}
                          title={preset.title}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    <span className="chip" style={{ fontSize: '0.775rem', fontVariantNumeric: 'tabular-nums' }}>
                      {formatRecipeFraction(line.recipesCount)} = <b>{yieldTotal.toLocaleString('es-BO')}</b>{' '}
                      {selectedProduct?.yieldUnit || ''}
                    </span>
                  </div>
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

        {/* Columna derecha: Descuento automático en vivo */}
        <section className="card" aria-label="Insumos a descontar del inventario">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem' }}>
            <h2 style={{ fontSize: '1.05rem', margin: 0 }}>Descuento del Inventario</h2>
            {calculation && (
              <span className="chip" style={{ fontSize: '0.75rem' }}>
                {calculating ? (
                  <PastryLoading variant="inline" message="Calculando..." size={14} />
                ) : (
                  `${calculation.requirements.length} insumos`
                )}
              </span>
            )}
          </div>

          {!calculation || calculation.requirements.length === 0 ? (
            <p className="m" style={{ fontSize: '0.875rem', margin: 0 }}>
              Selecciona los productos horneados y su porción para ver el descuento automático.
            </p>
          ) : (
            <>
              <div className="wrap" tabIndex={0} role="region" aria-label="Desglose de insumos a restar">
                <table className="compact-table">
                  <thead>
                    <tr>
                      <th>Insumo</th>
                      <th className="n">Se restará</th>
                      <th className="n">Quedará</th>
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
                            Disponible: {req.available.toLocaleString('es-BO')} {req.itemUnit}
                          </div>
                        </td>
                        <td className="n">
                          <b>−{req.needed.toLocaleString('es-BO')}</b> {req.itemUnit}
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
                    <span>Faltan {calculation.shortageCount} insumo(s) en inventario para cubrir esta tanda.</span>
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
                    style={{ width: '100%', padding: '0.72rem' }}
                  >
                    {submitting ? (
                      <PastryLoading variant="inline" message="Registrando y descontando..." />
                    ) : (
                      <>
                        <IconCheck />
                        <span>Registrar horneado y restar inventario</span>
                      </>
                    )}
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

      {/* Historial y Consumo Consolidado POR DÍA con Paginación */}
      <section style={{ marginTop: '2.25rem' }} aria-label="Consumo diario e historial de producción">
        <div className="bar" style={{ justifyContent: 'space-between', marginBottom: '0.85rem' }}>
          <div>
            <h2 style={{ fontSize: '1.15rem', margin: 0 }}>
              Consumo por Día
              <span className="chip" style={{ fontSize: '0.75rem', padding: '0.15rem 0.55rem', marginLeft: '0.5rem' }}>
                {totalDays} día(s) · {totalOrders} tanda(s)
              </span>
            </h2>
            <p className="m" style={{ margin: '0.2rem 0 0', fontSize: '0.84rem' }}>
              Consulta qué se horneó y el consumo total de insumos consolidado para cada fecha.
            </p>
          </div>

          <div className="daily-filters">
            <label htmlFor={filterDateId} className="m" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Fecha:
            </label>
            <input
              id={filterDateId}
              type="date"
              value={filterDate}
              onChange={e => {
                setFilterDate(e.target.value);
                setPage(1);
              }}
              style={{ padding: '0.35rem 0.6rem', fontSize: '0.84rem' }}
            />
            <button
              type="button"
              className="sec"
              style={{ fontSize: '0.8rem', padding: '0.35rem 0.65rem', minBlockSize: '32px' }}
              onClick={() => {
                setFilterDate(new Date().toISOString().split('T')[0]);
                setPage(1);
              }}
            >
              Hoy
            </button>
            <label htmlFor={filterOutcomeId} className="m" style={{ fontSize: '0.8rem', fontWeight: 600, marginLeft: '0.25rem' }}>
              Resultado:
            </label>
            <select
              id={filterOutcomeId}
              value={filterOutcome}
              onChange={e => {
                setFilterOutcome(e.target.value);
                setPage(1);
              }}
              style={{ padding: '0.35rem 0.6rem', fontSize: '0.84rem' }}
            >
              <option value="">Todos los resultados</option>
              {BAKE_OUTCOME_OPTIONS.map(opt => (
                <option key={opt} value={opt}>
                  {getOutcomeEmoji(opt)} {opt}
                </option>
              ))}
            </select>
            {(filterDate || filterOutcome) && (
              <button
                type="button"
                className="sec"
                style={{ fontSize: '0.8rem', padding: '0.35rem 0.65rem', minBlockSize: '32px' }}
                onClick={() => {
                  setFilterDate('');
                  setFilterOutcome('');
                  setPage(1);
                }}
              >
                Ver todos
              </button>
            )}
          </div>
        </div>

        {loadingDays ? (
          <PastryLoading
            message="Cargando consumos diarios..."
            subtitle="Agrupando tandas horneadas e insumos por fecha"
          />
        ) : dailyDays.length === 0 ? (
          <div className="empty-state">
            <p style={{ margin: '0 0 0.35rem', fontWeight: 600, color: 'var(--fg)' }}>
              {filterDate || filterOutcome
                ? 'No hay tandas que coincidan con los filtros seleccionados'
                : 'Aún no hay producción horneada registrada'}
            </p>
            <p className="m" style={{ margin: 0, fontSize: '0.85rem' }}>
              {filterDate || filterOutcome
                ? 'Prueba eligiendo otra fecha, otro resultado o limpiando los filtros.'
                : 'Registra tu primera tanda en el formulario de arriba para comenzar el seguimiento.'}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {dailyDays.map(day => {
              const isExpanded = Boolean(expandedDays[day.date]);
              return (
                <article key={day.date} className="day-summary-card">
                  <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', borderBottom: '1px solid var(--bd)', paddingBottom: '0.7rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span className="b a" style={{ fontSize: '0.825rem', padding: '0.25rem 0.75rem' }}>
                        📅 {formatDateHeading(day.date)}
                      </span>
                      <span className="chip" style={{ fontSize: '0.75rem', padding: '0.15rem 0.55rem' }}>
                        {day.ordersCount} tanda(s) · {day.totalRecipesBaked.toLocaleString('es-BO')} receta(s)
                      </span>
                      {day.issueOrdersCount > 0 && (
                        <span className="b u" style={{ fontSize: '0.74rem' }}>
                          {day.issueOrdersCount} con novedad
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      className="sec"
                      style={{ fontSize: '0.78rem', padding: '0.3rem 0.65rem', minBlockSize: '28px' }}
                      aria-expanded={isExpanded}
                      onClick={() => toggleDayExpand(day.date)}
                    >
                      {isExpanded ? 'Ocultar tandas' : `Ver ${day.ordersCount} tanda(s)`}
                    </button>
                  </header>

                  {/* Qué se horneó este día */}
                  <div>
                    <div
                      className="m"
                      style={{ fontSize: '0.725rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.4rem' }}
                    >
                      Horneado en la fecha
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                      {day.productsSummary.map(prod => (
                        <span key={prod.productId} className="chip on" style={{ fontSize: '0.825rem' }}>
                          <b>{prod.productName}</b>
                          <span>·</span>
                          <span>{formatRecipeFraction(prod.totalRecipes)}</span>
                          <span className="m" style={{ color: 'inherit', opacity: 0.85 }}>
                            ({prod.totalYield.toLocaleString('es-BO')} {prod.yieldUnit})
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Qué se consumió en total ese día */}
                  <div>
                    <div
                      className="m"
                      style={{ fontSize: '0.725rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.4rem' }}
                    >
                      Total de insumos consumidos este día ({day.consumptionsSummary.length})
                    </div>
                    <div className="day-consumption-grid">
                      {day.consumptionsSummary.map(c => (
                        <div key={c.itemId} className="consumption-pill">
                          <span style={{ fontWeight: 500 }}>{c.itemName}</span>
                          <b style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--af)' }}>
                            {c.totalConsumed.toLocaleString('es-BO')} {c.itemUnit}
                          </b>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Tandas individuales (colapsable) */}
                  {isExpanded && (
                    <div style={{ borderTop: '1px dashed var(--bd)', paddingTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                      <div className="m" style={{ fontSize: '0.75rem', fontWeight: 600 }}>
                        Detalle de tandas registradas el {day.date.split('-').reverse().join('/')}:
                      </div>
                      {day.orders.map((o, i) => {
                        const createdTime = new Date(o.createdAt).toLocaleTimeString('es-BO', {
                          hour: '2-digit',
                          minute: '2-digit'
                        });
                        const authorLabel = o.createdByName
                          ? `${o.createdByName}${o.createdByUsername ? ` (@${o.createdByUsername})` : ''}`
                          : 'Sistema';

                        return (
                          <div key={o.id} className="batch-row">
                            <div style={{ fontSize: '0.84rem', flex: '1 1 280px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                                <b>Tanda #{day.orders.length - i}</b>
                                <span className={getOutcomeBadgeClass(o.outcome)}>
                                  {getOutcomeEmoji(o.outcome)} {o.outcome}
                                </span>
                                <span className="m" style={{ fontSize: '0.76rem' }}>
                                  👤 {authorLabel} · {createdTime}
                                </span>
                                {o.notes && <span className="m">· {o.notes}</span>}
                              </div>

                              <div className="m" style={{ fontSize: '0.785rem', marginTop: '0.25rem' }}>
                                {o.items
                                  .map(it => `${it.productName} (${formatRecipeFraction(it.recipesCount)})`)
                                  .join(', ')}
                              </div>

                              {o.tags && o.tags.length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginTop: '0.35rem' }}>
                                  {o.tags.map(tag => (
                                    <span
                                      key={tag}
                                      className="chip"
                                      style={{ fontSize: '0.72rem', padding: '0.1rem 0.5rem' }}
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            {canUndo && (
                              <button
                                type="button"
                                className="danger"
                                style={{ fontSize: '0.775rem', padding: '0.3rem 0.65rem', minBlockSize: '28px' }}
                                onClick={() => setOrderToUndo({ id: o.id, date: o.date })}
                                title="Anular esta tanda y devolver sus insumos al inventario"
                              >
                                <IconRefresh size={13} />
                                <span>Anular y devolver</span>
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        <Pagination
          page={page}
          totalPages={totalPages}
          totalItems={totalDays}
          pageSize={pageSize}
          itemLabel="días"
          onPageChange={setPage}
          onPageSizeChange={nextSize => {
            setPageSize(nextSize);
            setPage(1);
          }}
          pageSizeOptions={[5, 10, 20]}
        />
      </section>

      {orderToUndo && (
        <ConfirmModal
          title="Anular tanda de producción"
          message={`¿Estás seguro de anular esta tanda del día ${orderToUndo.date.split('-').reverse().join('/')}? Todos los insumos descontados serán devueltos automáticamente al inventario.`}
          confirmText="Anular y devolver insumos"
          isDanger
          onConfirm={confirmUndoOrder}
          onClose={() => setOrderToUndo(null)}
        />
      )}
    </div>
  );
};

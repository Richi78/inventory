import React, { useState, useEffect, useId, useCallback, useMemo } from 'react';
import type { OrderCalculationResult, DailyDispatchSummary } from '../types/index.js';
import { api } from '../services/api.js';
import { ConfirmModal } from './ConfirmModal.js';
import { DateInput } from './DateInput.js';
import { NumericInput } from './NumericInput.js';
import { Pagination } from './Pagination.js';
import { PastryLoading } from './PastryLoading.js';
import { SearchableSelect, type SearchableSelectOption } from './SearchableSelect.js';
import { useAuth } from '../context/useAuth.js';
import { useInventoryStore } from '../stores/inventoryStore.js';
import { useStoredStockStore } from '../stores/storedStockStore.js';
import { useProductsStore } from '../stores/productsStore.js';
import { useDispatchDraftStore } from '../stores/dispatchDraftStore.js';
import {
  IconPlus,
  IconTrash,
  IconAlert,
  IconDispatch,
  IconCheck,
  IconRefresh,
  IconClose
} from './Icons.js';
import { formatDateHeading, formatLocalTime, toLocalDateStr } from '../utils/orders.js';

interface DispatchViewProps {
  embedded?: boolean;
}

export const DispatchView: React.FC<DispatchViewProps> = ({ embedded = false }) => {
  const { user, hasPermission } = useAuth();
  const canCreate = hasPermission('dispatch:create');
  const canUndo = hasPermission('dispatch:undo');
  const canViewInventory = hasPermission('inventory:view');
  const canViewProducts = hasPermission('products:view');
  const canViewDispatches = hasPermission('dispatch:view');

  const dateId = useId();
  const referenceId = useId();
  const notesId = useId();
  const filterDateId = useId();
  const linesIdPrefix = useId();

  const products = useProductsStore(state => state.products);
  const loadingProducts = useProductsStore(state => state.loading);
  const productsLoaded = useProductsStore(state => state.loaded);
  const productsError = useProductsStore(state => state.error);
  const fetchProducts = useProductsStore(state => state.fetchProducts);

  const fetchInventoryItems = useInventoryStore(state => state.fetchItems);
  const fetchStoredStock = useStoredStockStore(state => state.fetchStoredStock);

  const dispatchableProducts = useMemo(
    () => products.filter(p => p.type === 'dispatch' || (p.type === 'base' && p.sellableDirectly)),
    [products]
  );

  const dispatchableOptions = useMemo<SearchableSelectOption[]>(
    () =>
      dispatchableProducts.map(p => ({
        value: p.id,
        label: p.name,
        meta: p.type === 'dispatch' ? 'Armado' : 'Directo'
      })),
    [dispatchableProducts]
  );

  const date = useDispatchDraftStore(state => state.date);
  const reference = useDispatchDraftStore(state => state.reference);
  const notes = useDispatchDraftStore(state => state.notes);
  const lines = useDispatchDraftStore(state => state.lines);
  const force = useDispatchDraftStore(state => state.force);
  const setDate = useDispatchDraftStore(state => state.setDate);
  const setReference = useDispatchDraftStore(state => state.setReference);
  const setNotes = useDispatchDraftStore(state => state.setNotes);
  const setForce = useDispatchDraftStore(state => state.setForce);
  const ensureInitialized = useDispatchDraftStore(state => state.ensureInitialized);
  const addLine = useDispatchDraftStore(state => state.addLine);
  const removeLine = useDispatchDraftStore(state => state.removeLine);
  const updateLine = useDispatchDraftStore(state => state.updateLine);
  const resetAfterSubmit = useDispatchDraftStore(state => state.resetAfterSubmit);

  const [dailyDays, setDailyDays] = useState<DailyDispatchSummary[]>([]);
  const [loadingDays, setLoadingDays] = useState(true);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(5);
  const [totalDays, setTotalDays] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalDispatches, setTotalDispatches] = useState(0);
  const [filterDate, setFilterDate] = useState('');
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});

  const [dispatchToUndo, setDispatchToUndo] = useState<{ id: string; date: string } | null>(null);

  const [rawCalculation, setRawCalculation] = useState<OrderCalculationResult | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [calcVersion, setCalcVersion] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const displayError = error || productsError;

  const fetchDailySummary = useCallback(async () => {
    try {
      setLoadingDays(true);
      const res = await api.dispatches.getDailySummary({
        page,
        limit: pageSize,
        date: filterDate || undefined
      });
      setDailyDays(res.days);
      setTotalDays(res.pagination.totalDays);
      setTotalPages(res.pagination.totalPages);
      setTotalDispatches(res.pagination.totalDispatches);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al cargar historial de despachos');
    } finally {
      setLoadingDays(false);
    }
  }, [page, pageSize, filterDate]);

  useEffect(() => {
    if (canViewProducts || canViewDispatches) {
      void fetchProducts();
    }
  }, [fetchProducts, canViewProducts, canViewDispatches]);

  useEffect(() => {
    if (dispatchableProducts.length > 0) {
      ensureInitialized(dispatchableProducts);
    }
  }, [dispatchableProducts, ensureInitialized]);

  useEffect(() => {
    let cancelled = false;
    api.dispatches
      .getDailySummary({
        page,
        limit: pageSize,
        date: filterDate || undefined
      })
      .then(res => {
        if (cancelled) return;
        setDailyDays(res.days);
        setTotalDays(res.pagination.totalDays);
        setTotalPages(res.pagination.totalPages);
        setTotalDispatches(res.pagination.totalDispatches);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Error al cargar historial de despachos');
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingDays(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [page, pageSize, filterDate]);

  const calculationInputKey = useMemo(
    () =>
      lines
        .filter(l => l.productId && l.quantity > 0)
        .map(l => `${l.productId}:${l.quantity}`)
        .join('|'),
    [lines]
  );

  useEffect(() => {
    const validLines = lines
      .filter(l => l.productId && l.quantity > 0)
      .map(l => ({ productId: l.productId, quantity: l.quantity }));

    if (validLines.length === 0) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setCalculating(true);
        const res = await api.dispatches.calculate(validLines);
        if (!cancelled) {
          setRawCalculation(res);
        }
      } catch (err: unknown) {
        console.error('Error al calcular despacho:', err);
      } finally {
        if (!cancelled) {
          setCalculating(false);
        }
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calculationInputKey, calcVersion]);

  const calculation = calculationInputKey ? rawCalculation : null;

  const storedRequirements = useMemo(
    () => (calculation?.requirements ?? []).filter(r => r.source === 'stored_stock'),
    [calculation]
  );
  const rawRequirements = useMemo(
    () => (calculation?.requirements ?? []).filter(r => r.source !== 'stored_stock'),
    [calculation]
  );

  const handleSubmitDispatch = async () => {
    setError(null);
    setSuccessMessage(null);
    const validLines = lines
      .filter(l => l.productId && l.quantity > 0)
      .map(l => ({ productId: l.productId, quantity: l.quantity }));

    if (validLines.length === 0) {
      setError('Agrega al menos un producto a despachar con cantidad mayor a 0');
      return;
    }

    if (calculation?.hasShortage && !force) {
      setError('Falta stock almacenado o insumos. Marca la casilla si deseas registrarlo de todas formas.');
      return;
    }

    try {
      setSubmitting(true);
      const created = await api.dispatches.create({
        date,
        reference: reference || undefined,
        notes: notes || undefined,
        force,
        items: validLines
      });

      const itemsSummary = created.items
        .map(it => `${it.quantity.toLocaleString('es-BO')} ${it.unit} de ${it.productName}`)
        .join(', ');

      setSuccessMessage(`Despacho del ${date.split('-').reverse().join('/')} registrado: ${itemsSummary}.`);

      resetAfterSubmit(dispatchableProducts);
      setCalcVersion(v => v + 1);
      setPage(1);
      await fetchDailySummary();
      void fetchProducts({ force: true });
      if (canViewInventory) {
        void fetchInventoryItems({ force: true });
        void fetchStoredStock({ force: true });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al registrar el despacho');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmUndoDispatch = async () => {
    if (!dispatchToUndo) return;
    await api.dispatches.undo(dispatchToUndo.id);
    setSuccessMessage(
      `Despacho del ${dispatchToUndo.date.split('-').reverse().join('/')} anulado y stock devuelto.`
    );
    setCalcVersion(v => v + 1);
    await fetchDailySummary();
    void fetchProducts({ force: true });
    if (canViewInventory) {
      void fetchInventoryItems({ force: true });
      void fetchStoredStock({ force: true });
    }
  };

  const toggleDayExpand = (dayDate: string) => {
    setExpandedDays(prev => ({ ...prev, [dayDate]: !prev[dayDate] }));
  };

  if (loadingProducts && !productsLoaded) {
    return (
      <PastryLoading
        message="Preparando módulo de despachos..."
        subtitle="Cargando productos listos y stock almacenado"
      />
    );
  }

  if (dispatchableProducts.length === 0) {
    return (
      <div className="empty-state">
        <h3>No hay productos configurados para despacho</h3>
        <p className="m" style={{ marginTop: '0.5rem' }}>
          Crea una receta de tipo <b>Despacho</b> o marca una <b>Receta Base</b> como vendible directamente en la pestaña{' '}
          <b>Recetas</b>.
        </p>
      </div>
    );
  }

  return (
    <div>
      {!embedded && (
        <div className="page-header">
          <div>
            <h1>Despachos y Pedidos</h1>
            <p className="page-header-subtitle">
              Registra entregas o armado de pedidos descontando automáticamente del Stock Almacenado y de los insumos de relleno o empaque.
            </p>
          </div>
        </div>
      )}

      {displayError && (
        <div className="general-error" role="alert">
          <IconAlert />
          <span>{displayError}</span>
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

      <div className="order-workspace">
        {/* Columna izquierda: Registro de despacho */}
        <section className="card" aria-label="Registrar despacho de productos">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
            <IconDispatch size={20} />
            <h2 style={{ fontSize: '1.05rem', margin: 0 }}>Registrar despacho</h2>
            {user && (
              <span
                className="chip"
                style={{ fontSize: '0.75rem', padding: '0.2rem 0.6rem', marginLeft: 'auto' }}
              >
                👤 {user.name} (@{user.username})
              </span>
            )}
          </div>

          <div className="form-grid-date-notes">
            <div>
              <label htmlFor={dateId} style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                Fecha de despacho
              </label>
              <DateInput
                id={dateId}
                value={date}
                onChange={setDate}
                style={{ width: '100%' }}
              />
            </div>

            <div>
              <label htmlFor={referenceId} style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                Cliente / Pedido (opcional)
              </label>
              <input
                id={referenceId}
                type="text"
                value={reference}
                onChange={e => setReference(e.target.value)}
                placeholder="Ej. Pedido cafetería, Venta mostrador..."
                style={{ width: '100%' }}
              />
            </div>
          </div>

          <div style={{ marginBottom: '1rem' }}>
            <label htmlFor={notesId} style={{ display: 'block', fontSize: '0.825rem', fontWeight: 600, marginBottom: '0.25rem' }}>
              Notas (opcional)
            </label>
            <input
              id={notesId}
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Ej. Entregado en cajas de 6..."
              style={{ width: '100%' }}
            />
          </div>

          <div
            className="m"
            style={{ fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.55rem' }}
          >
            Productos a despachar
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {lines.map((line, idx) => {
              const selectedProduct = dispatchableProducts.find(p => p.id === line.productId);
              const unitLabel = selectedProduct?.yieldUnit || 'unidades';
              const productSelectId = `${linesIdPrefix}-product-${idx}`;
              const qtyInputId = `${linesIdPrefix}-qty-${idx}`;

              return (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                    padding: '0.65rem 0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--bd)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <SearchableSelect
                      id={productSelectId}
                      aria-label={`Producto despacho ${idx + 1}`}
                      style={{ flex: '1 1 200px', minWidth: 0, width: 'auto' }}
                      value={line.productId}
                      options={dispatchableOptions}
                      onChange={val => updateLine(idx, 'productId', val)}
                      searchPlaceholder="Buscar producto a despachar…"
                    />

                    <NumericInput
                      id={qtyInputId}
                      aria-label={`Cantidad a despachar línea ${idx + 1}`}
                      style={{ width: '84px', textAlign: 'center' }}
                      value={line.quantity}
                      onChange={val => updateLine(idx, 'quantity', val)}
                      placeholder="1"
                      min={0.1}
                    />

                    <span className="m" style={{ fontSize: '0.8rem', minWidth: '52px' }}>
                      {unitLabel}
                    </span>

                    <button
                      type="button"
                      className="danger icon-only"
                      onClick={() => removeLine(idx, dispatchableProducts)}
                      aria-label="Quitar producto del despacho"
                      title="Quitar producto"
                    >
                      <IconTrash size={14} />
                    </button>
                  </div>

                  {selectedProduct?.type === 'base' && (
                    <div className="m" style={{ fontSize: '0.78rem' }}>
                      Stock Almacenado actual:{' '}
                      <b>{(selectedProduct.storedStock ?? 0).toLocaleString('es-BO')}</b> {unitLabel}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            className="sec"
            style={{ marginTop: '0.75rem', fontSize: '0.85rem' }}
            onClick={() => addLine(dispatchableProducts)}
          >
            <IconPlus size={15} />
            <span>Agregar otro producto</span>
          </button>
        </section>

        {/* Columna derecha: Descuento automático de Stock Almacenado + Insumos */}
        <section className="card" aria-label="Descuento en stock almacenado e insumos">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem' }}>
            <h2 style={{ fontSize: '1.05rem', margin: 0 }}>Descuento automático</h2>
            {calculation && (
              <span className="chip" style={{ fontSize: '0.75rem' }}>
                {calculating ? (
                  <PastryLoading variant="inline" message="Calculando..." size={14} />
                ) : (
                  `${calculation.requirements.length} elemento(s)`
                )}
              </span>
            )}
          </div>

          {!calculation || calculation.requirements.length === 0 ? (
            <p className="m" style={{ fontSize: '0.875rem', margin: 0 }}>
              Selecciona los productos a despachar para ver cuánto se descontará del Stock Almacenado y de los insumos.
            </p>
          ) : (
            <>
              {storedRequirements.length > 0 && (
                <div style={{ marginBottom: rawRequirements.length > 0 ? '1rem' : 0 }}>
                  <div
                    className="m"
                    style={{ fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.45rem' }}
                  >
                    Stock Almacenado (Bases / Productos)
                  </div>
                  <div className="wrap" tabIndex={0} role="region" aria-label="Stock almacenado a descontar">
                    <table className="compact-table">
                      <thead>
                        <tr>
                          <th>Producto base</th>
                          <th className="n">Se restará</th>
                          <th className="n">Quedará</th>
                        </tr>
                      </thead>
                      <tbody>
                        {storedRequirements.map(req => (
                          <tr
                            key={req.itemId}
                            style={{ backgroundColor: req.isShort ? 'var(--rb)' : undefined }}
                          >
                            <td>
                              <div style={{ fontWeight: 600 }}>{req.itemName}</div>
                              <div className="m" style={{ fontSize: '0.75rem' }}>
                                Almacenado: {req.available.toLocaleString('es-BO')} {req.itemUnit}
                              </div>
                            </td>
                            <td className="n">
                              <b>−{req.needed.toLocaleString('es-BO')}</b> {req.itemUnit}
                            </td>
                            <td className="n" style={{ color: req.isShort ? 'var(--rf)' : 'var(--gf)', fontWeight: 600 }}>
                              {req.isShort ? (
                                <span>⚠️ Falta {req.shortage.toLocaleString('es-BO')} {req.itemUnit}</span>
                              ) : (
                                `${req.remaining.toLocaleString('es-BO')} ${req.itemUnit}`
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {rawRequirements.length > 0 && (
                <div>
                  <div
                    className="m"
                    style={{ fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.45rem' }}
                  >
                    Insumos y Empaques
                  </div>
                  <div className="wrap" tabIndex={0} role="region" aria-label="Insumos y empaques a descontar">
                    <table className="compact-table">
                      <thead>
                        <tr>
                          <th>Insumo</th>
                          <th className="n">Se restará</th>
                          <th className="n">Quedará</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rawRequirements.map(req => (
                          <tr
                            key={req.itemId}
                            style={{ backgroundColor: req.isShort ? 'var(--rb)' : undefined }}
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
                                `${req.remaining.toLocaleString('es-BO')} ${req.itemUnit}`
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {calculation.hasShortage && (
                <div className="general-error" style={{ marginTop: '0.85rem', flexDirection: 'column', gap: '0.45rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <IconAlert />
                    <span>Faltan {calculation.shortageCount} elemento(s) para cubrir este despacho.</span>
                  </div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.825rem' }}>
                    <input
                      type="checkbox"
                      checked={force}
                      onChange={e => setForce(e.target.checked)}
                      style={{ width: 'auto' }}
                    />
                    <span>Registrar despacho de todos modos (descontar hasta quedar en 0)</span>
                  </label>
                </div>
              )}

              {canCreate ? (
                <div style={{ marginTop: '1rem' }}>
                  <button
                    type="button"
                    className="pri"
                    onClick={handleSubmitDispatch}
                    disabled={submitting || (calculation.hasShortage && !force)}
                    style={{ width: '100%', padding: '0.72rem' }}
                  >
                    {submitting ? (
                      <PastryLoading variant="inline" message="Registrando despacho..." />
                    ) : (
                      'Registrar Despacho y Descontar Stock'
                    )}
                  </button>
                </div>
              ) : (
                <div className="info-banner" style={{ marginTop: '1rem' }}>
                  <IconAlert />
                  <span>Tienes acceso de lectura; tu rol no tiene permiso para registrar despachos.</span>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Historial diario de despachos */}
      <section style={{ marginTop: '2.25rem' }} aria-label="Historial de despachos por día">
        <div className="page-header" style={{ marginBottom: '0.85rem' }}>
          <div>
            <h2 style={{ fontSize: '1.15rem', margin: 0 }}>
              Despachos por Día
              <span className="chip" style={{ fontSize: '0.75rem', padding: '0.15rem 0.55rem', marginLeft: '0.5rem' }}>
                {totalDays} día(s) · {totalDispatches} despacho(s)
              </span>
            </h2>
            <p className="m" style={{ margin: '0.2rem 0 0', fontSize: '0.84rem' }}>
              Consulta qué productos salieron del taller y cuánto stock almacenado e insumos consumieron.
            </p>
          </div>

          <div className="daily-filters">
            <label htmlFor={filterDateId} className="m" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Fecha:
            </label>
            <DateInput
              id={filterDateId}
              value={filterDate}
              onChange={nextDate => {
                setFilterDate(nextDate);
                setPage(1);
              }}
              style={{ inlineSize: '155px' }}
              inputStyle={{ padding: '0.35rem 2.2rem 0.35rem 0.6rem', fontSize: '0.84rem' }}
            />
            <button
              type="button"
              className="sec"
              style={{ fontSize: '0.8rem', padding: '0.35rem 0.65rem', minBlockSize: '32px' }}
              onClick={() => {
                setFilterDate(toLocalDateStr());
                setPage(1);
              }}
            >
              Hoy
            </button>
            {filterDate && (
              <button
                type="button"
                className="sec"
                style={{ fontSize: '0.8rem', padding: '0.35rem 0.65rem', minBlockSize: '32px' }}
                onClick={() => {
                  setFilterDate('');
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
            message="Cargando despachos diarios..."
            subtitle="Consolidando entregas y consumos por fecha"
          />
        ) : dailyDays.length === 0 ? (
          <div className="empty-state">
            <p style={{ margin: '0 0 0.35rem', fontWeight: 600, color: 'var(--fg)' }}>
              {filterDate ? 'No hay despachos para esa fecha' : 'Aún no hay despachos registrados'}
            </p>
            <p className="m" style={{ margin: 0, fontSize: '0.85rem' }}>
              {filterDate
                ? 'Prueba eligiendo otra fecha o limpiando el filtro.'
                : 'Registra tu primer despacho en el formulario de arriba.'}
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            {dailyDays.map(day => {
              const isExpanded = Boolean(expandedDays[day.date]);
              return (
                <article key={day.date} className="day-summary-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '1.05rem', textTransform: 'capitalize' }}>
                          {formatDateHeading(day.date)}
                        </strong>
                        <span className="b a">{day.dispatchesCount} despacho(s)</span>
                      </div>

                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginTop: '0.45rem' }}>
                        {day.productsSummary.map(ps => (
                          <span key={ps.productId} className="chip on" style={{ fontSize: '0.78rem' }}>
                            <b>{ps.totalQuantity.toLocaleString('es-BO')}</b> {ps.unit} · {ps.productName}
                          </span>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="sec"
                      style={{ fontSize: '0.8rem', padding: '0.38rem 0.75rem' }}
                      onClick={() => toggleDayExpand(day.date)}
                    >
                      {isExpanded ? 'Ocultar detalle' : `Ver ${day.dispatchesCount} despacho(s)`}
                    </button>
                  </div>

                  {day.consumptionsSummary.length > 0 && (
                    <div className="day-consumption-grid">
                      {day.consumptionsSummary.map(c => (
                        <div key={c.itemId} className="consumption-pill">
                          <span>
                            {c.itemName}
                            {c.source === 'stored_stock' ? ' (Base)' : ''}
                          </span>
                          <b style={{ fontVariantNumeric: 'tabular-nums' }}>
                            −{c.totalConsumed.toLocaleString('es-BO')}{' '}
                            <span className="m" style={{ fontWeight: 400 }}>{c.itemUnit}</span>
                          </b>
                        </div>
                      ))}
                    </div>
                  )}

                  {isExpanded && (
                    <div style={{ borderTop: '1px solid var(--bd)', paddingTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      {day.dispatches.map(d => (
                        <div key={d.id} className="batch-row">
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>
                              {d.items
                                .map(it => `${it.quantity.toLocaleString('es-BO')} ${it.unit} de ${it.productName}`)
                                .join(' + ')}
                            </div>
                            <div className="m" style={{ fontSize: '0.76rem' }}>
                              🕒 {formatLocalTime(d.createdAt)}
                              {d.createdByName ? ` · Por ${d.createdByName}` : ''}
                              {d.reference ? ` · ${d.reference}` : ''}
                              {d.notes ? ` · "${d.notes}"` : ''}
                            </div>
                          </div>

                          {canUndo && !d.sourceProductionOrderId && (
                            <button
                              type="button"
                              className="danger"
                              style={{ fontSize: '0.78rem', padding: '0.32rem 0.65rem' }}
                              onClick={() => setDispatchToUndo({ id: d.id, date: d.date })}
                            >
                              <IconRefresh size={13} />
                              <span>Anular</span>
                            </button>
                          )}
                          {d.sourceProductionOrderId && (
                            <span className="chip" style={{ fontSize: '0.74rem' }}>
                              Vinculado a tanda de producción
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {totalDays > 5 && (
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
        )}
      </section>

      {dispatchToUndo && (
        <ConfirmModal
          title="Anular despacho"
          message={`¿Estás seguro de anular este despacho del ${dispatchToUndo.date.split('-').reverse().join('/')}? Se devolverá tanto el stock almacenado como los insumos descontados.`}
          confirmText="Anular y devolver stock"
          isDanger
          onConfirm={confirmUndoDispatch}
          onClose={() => setDispatchToUndo(null)}
        />
      )}
    </div>
  );
};

import React, { useState, useEffect, useId, useCallback, useMemo } from 'react';
import {
  BAKE_OUTCOME_OPTIONS,
  KITCHEN_TAG_OPTIONS,
  type OrderCalculationResult,
  type DailyOrderSummary
} from '../types/index.js';
import { api } from '../services/api.js';
import { ConfirmModal } from './ConfirmModal.js';
import { DateInput } from './DateInput.js';
import { DispatchView } from './DispatchView.js';
import { NumericInput } from './NumericInput.js';
import { Pagination } from './Pagination.js';
import { PastryLoading } from './PastryLoading.js';
import { SearchableSelect, type SearchableSelectOption } from './SearchableSelect.js';
import { useAuth } from '../context/AuthContext.js';
import { useInventoryStore } from '../stores/inventoryStore.js';
import { useStoredStockStore } from '../stores/storedStockStore.js';
import { useProductsStore } from '../stores/productsStore.js';
import { useOrderDraftStore, computeExpectedYield, round2 } from '../stores/orderDraftStore.js';
import { IconPlus, IconTrash, IconAlert, IconOrders, IconCheck, IconRefresh, IconClose, IconDispatch } from './Icons.js';
import {
  formatDateHeading,
  formatRecipeFraction,
  formatUTCTime,
  getOutcomeBadgeClass,
  getOutcomeEmoji,
  toUTCDateStr
} from '../utils/orders.js';

const RECIPE_PRESETS = [
  { label: '¼', value: 0.25, title: 'Un cuarto de receta (0.25)' },
  { label: '½', value: 0.5, title: 'Media receta (0.5)' },
  { label: '1', value: 1, title: 'Receta completa (1)' },
  { label: '1½', value: 1.5, title: 'Una receta y media (1.5)' },
  { label: '2', value: 2, title: 'Doble receta (2)' }
];

export const DailyOrderView: React.FC = () => {
  const { user, hasPermission } = useAuth();
  const canCreate = hasPermission('orders:create');
  const canUndo = hasPermission('orders:undo');
  const canViewInventory = hasPermission('inventory:view');
  const canViewDispatches = hasPermission('dispatch:view');
  const canDispatchCreate = hasPermission('dispatch:create');

  const [viewMode, setViewMode] = useState<'production' | 'dispatch'>('production');

  const dateId = useId();
  const notesId = useId();
  const outcomeId = useId();
  const filterDateId = useId();
  const filterOutcomeId = useId();
  const linesIdPrefix = useId();

  const products = useProductsStore(state => state.products);
  const loadingProducts = useProductsStore(state => state.loading);
  const productsLoaded = useProductsStore(state => state.loaded);
  const productsError = useProductsStore(state => state.error);
  const fetchProducts = useProductsStore(state => state.fetchProducts);

  const baseProducts = useMemo(
    () => products.filter(p => p.type === 'base'),
    [products]
  );

  const baseProductOptions = useMemo<SearchableSelectOption[]>(
    () =>
      baseProducts.map(p => ({
        value: p.id,
        label: p.name,
        meta: `${p.yieldQuantity} ${p.yieldUnit}`
      })),
    [baseProducts]
  );

  const outcomeOptions = useMemo<SearchableSelectOption[]>(
    () =>
      BAKE_OUTCOME_OPTIONS.map(opt => ({
        value: opt,
        label: `${getOutcomeEmoji(opt)} ${opt}`
      })),
    []
  );

  const outcomeFilterOptions = useMemo<SearchableSelectOption[]>(
    () => [
      { value: '', label: 'Todos los resultados' },
      ...outcomeOptions
    ],
    [outcomeOptions]
  );

  const fetchInventoryItems = useInventoryStore(state => state.fetchItems);
  const fetchStoredStock = useStoredStockStore(state => state.fetchStoredStock);

  // Borrador del formulario persistido en memoria entre navegaciones
  const date = useOrderDraftStore(state => state.date);
  const notes = useOrderDraftStore(state => state.notes);
  const outcome = useOrderDraftStore(state => state.outcome);
  const selectedTags = useOrderDraftStore(state => state.selectedTags);
  const lines = useOrderDraftStore(state => state.lines);
  const force = useOrderDraftStore(state => state.force);
  const setDate = useOrderDraftStore(state => state.setDate);
  const setNotes = useOrderDraftStore(state => state.setNotes);
  const setOutcome = useOrderDraftStore(state => state.setOutcome);
  const setForce = useOrderDraftStore(state => state.setForce);
  const toggleTag = useOrderDraftStore(state => state.toggleTag);
  const ensureInitialized = useOrderDraftStore(state => state.ensureInitialized);
  const addLine = useOrderDraftStore(state => state.addLine);
  const removeLine = useOrderDraftStore(state => state.removeLine);
  const updateLine = useOrderDraftStore(state => state.updateLine);
  const updateUsableYield = useOrderDraftStore(state => state.updateUsableYield);
  const updateDispatchNow = useOrderDraftStore(state => state.updateDispatchNow);
  const resetAfterSubmit = useOrderDraftStore(state => state.resetAfterSubmit);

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

  const [rawCalculation, setRawCalculation] = useState<OrderCalculationResult | null>(null);
  const [calculating, setCalculating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const displayError = error || productsError;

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
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al cargar resumen por día');
    } finally {
      setLoadingDays(false);
    }
  }, [page, pageSize, filterDate, filterOutcome]);

  useEffect(() => {
    void fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    if (baseProducts.length > 0) {
      ensureInitialized(baseProducts);
    }
  }, [baseProducts, ensureInitialized]);

  useEffect(() => {
    let cancelled = false;
    api.orders
      .getDailySummary({
        page,
        limit: pageSize,
        date: filterDate || undefined,
        outcome: filterOutcome || undefined
      })
      .then(res => {
        if (cancelled) return;
        setDailyDays(res.days);
        setTotalDays(res.pagination.totalDays);
        setTotalPages(res.pagination.totalPages);
        setTotalOrders(res.pagination.totalOrders);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Error al cargar resumen por día');
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingDays(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [page, pageSize, filterDate, filterOutcome]);

  // Clave solo con producto y porción para no recalcular insumos al editar la cantidad aprovechable
  const calculationInputKey = useMemo(
    () =>
      lines
        .filter(l => l.productId && l.recipesCount > 0)
        .map(l => `${l.productId}:${l.recipesCount}`)
        .join('|'),
    [lines]
  );

  // Cálculo en vivo de insumos según recetas completas o medias recetas elegidas
  useEffect(() => {
    const validLines = lines
      .filter(l => l.productId && l.recipesCount > 0)
      .map(l => ({ productId: l.productId, recipesCount: l.recipesCount }));

    if (validLines.length === 0) {
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        setCalculating(true);
        const res = await api.orders.calculate(validLines);
        if (!cancelled) {
          setRawCalculation(res);
        }
      } catch (err: unknown) {
        console.error('Error al calcular necesidades:', err);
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
  }, [calculationInputKey]);

  const calculation = calculationInputKey ? rawCalculation : null;

  const handleAddLine = () => {
    addLine(baseProducts);
  };

  const handleRemoveLine = (index: number) => {
    removeLine(index, baseProducts);
  };

  const handleLineChange = (
    index: number,
    field: 'productId' | 'recipesCount',
    value: string | number
  ) => {
    updateLine(index, field, value, baseProducts);
  };

  const handleUsableYieldChange = (index: number, value: number, rawString: string) => {
    updateUsableYield(index, value, rawString);
  };

  const handleSubmitOrder = async () => {
    setError(null);
    setSuccessMessage(null);
    const validLines = lines
      .filter(l => l.productId && l.recipesCount > 0)
      .map(l => {
        const prod = baseProducts.find(p => p.id === l.productId);
        const expectedYield = computeExpectedYield(prod, l.recipesCount);
        const usable = l.usableYield !== undefined ? l.usableYield : expectedYield;
        const canInstantDispatch = canDispatchCreate && Boolean(prod?.sellableDirectly);
        const dispatchNow = canInstantDispatch
          ? l.dispatchNowAll
            ? usable
            : Math.min(usable, l.dispatchNowQuantity || 0)
          : 0;
        return {
          productId: l.productId,
          recipesCount: l.recipesCount,
          usableYield: usable,
          ...(dispatchNow > 0 ? { dispatchNowQuantity: dispatchNow } : {})
        };
      });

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

      resetAfterSubmit(baseProducts);
      setPage(1);
      await fetchDailySummary();
      void fetchProducts({ force: true });
      if (canViewInventory) {
        void fetchInventoryItems({ force: true });
        void fetchStoredStock({ force: true });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al registrar el horneado');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmUndoOrder = async () => {
    if (!orderToUndo) return;
    await api.orders.undo(orderToUndo.id);
    setSuccessMessage(`Tanda del ${orderToUndo.date.split('-').reverse().join('/')} anulada y stock devuelto al inventario.`);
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
        message="Preparando módulo de orden del día..."
        subtitle="Cargando recetas listas para hornear"
      />
    );
  }

  if (baseProducts.length === 0 && (!canViewDispatches || viewMode === 'production')) {
    return (
      <div className="empty-state">
        <h3>Primero crea una receta base</h3>
        <p className="m" style={{ marginTop: '0.5rem' }}>
          Para registrar lo horneado del día, primero debes cargar al menos una <b>Receta Base</b> en la pestaña{' '}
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
            {viewMode === 'production'
              ? 'Registra lo horneado para descontar insumos del inventario y sumar el resultado al Stock Almacenado.'
              : 'Registra despachos o pedidos descontando del Stock Almacenado y de los insumos de armado.'}
          </p>
        </div>

        {canViewDispatches && (
          <div className="bar" role="tablist" aria-label="Modo de Orden del Día" style={{ marginBottom: 0 }}>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'production'}
              className={`tag-toggle ${viewMode === 'production' ? 'active' : ''}`}
              onClick={() => setViewMode('production')}
            >
              <IconOrders size={15} />
              <span>Producción / Horneado</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'dispatch'}
              className={`tag-toggle ${viewMode === 'dispatch' ? 'active' : ''}`}
              onClick={() => setViewMode('dispatch')}
            >
              <IconDispatch size={15} />
              <span>Despacho / Pedidos</span>
            </button>
          </div>
        )}
      </div>

      {viewMode === 'dispatch' && canViewDispatches ? (
        <DispatchView embedded />
      ) : (
        <>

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
              <DateInput
                id={dateId}
                value={date}
                onChange={setDate}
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
            <SearchableSelect
              id={outcomeId}
              value={outcome}
              options={outcomeOptions}
              onChange={setOutcome}
              searchable={false}
              aria-label="Resultado del horneado"
            />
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
              const yieldTotal = computeExpectedYield(selectedProduct, line.recipesCount);
              const unitLabel = selectedProduct?.yieldUnit || 'unidades';
              const effectiveUsable = line.usableYield !== undefined ? line.usableYield : yieldTotal;
              const diff = round2(effectiveUsable - yieldTotal);
              const yieldPct = yieldTotal > 0 ? Math.round((effectiveUsable / yieldTotal) * 100) : 100;

              const productSelectId = `${linesIdPrefix}-product-${idx}`;
              const recipesInputId = `${linesIdPrefix}-recipes-${idx}`;
              const usableInputId = `${linesIdPrefix}-usable-${idx}`;
              const usableHelpId = `${linesIdPrefix}-usable-help-${idx}`;

              return (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.55rem',
                    padding: '0.65rem 0.75rem',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--bd)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <SearchableSelect
                      id={productSelectId}
                      aria-label={`Producto línea ${idx + 1}`}
                      style={{ flex: '1 1 200px', minWidth: 0, width: 'auto' }}
                      value={line.productId}
                      options={baseProductOptions}
                      onChange={val => handleLineChange(idx, 'productId', val)}
                      searchPlaceholder="Buscar receta base…"
                    />

                    <NumericInput
                      id={recipesInputId}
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
                      {unitLabel} esperadas
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                      flexWrap: 'wrap',
                      paddingTop: '0.45rem',
                      borderTop: '1px dashed var(--bd)'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <label
                        htmlFor={usableInputId}
                        style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--fg)', cursor: 'pointer' }}
                      >
                        Cantidad aprovechable ({unitLabel}):
                      </label>
                      <NumericInput
                        id={usableInputId}
                        aria-describedby={usableHelpId}
                        style={{ width: '88px', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}
                        value={line.usableYield}
                        onChange={(val, raw) => handleUsableYieldChange(idx, val, raw)}
                        placeholder={String(yieldTotal)}
                        min={0}
                        decimalScale={2}
                      />
                    </div>

                    <span
                      id={usableHelpId}
                      style={{
                        fontSize: '0.775rem',
                        fontVariantNumeric: 'tabular-nums',
                        fontWeight: 500,
                        color:
                          diff < 0
                            ? 'var(--amber-fg)'
                            : diff > 0
                            ? 'var(--gf)'
                            : 'var(--mu)'
                      }}
                    >
                      {diff < 0
                        ? `⚠️ ${effectiveUsable.toLocaleString('es-BO')} / ${yieldTotal.toLocaleString('es-BO')} (${Math.abs(diff).toLocaleString('es-BO')} de merma · ${yieldPct}%)`
                        : diff > 0
                        ? `✨ ${effectiveUsable.toLocaleString('es-BO')} / ${yieldTotal.toLocaleString('es-BO')} (+${diff.toLocaleString('es-BO')} extra · ${yieldPct}%)`
                        : `✓ ${effectiveUsable.toLocaleString('es-BO')} / ${yieldTotal.toLocaleString('es-BO')} (100% aprovechable)`}
                    </span>
                  </div>

                  {canDispatchCreate && selectedProduct?.sellableDirectly && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        flexWrap: 'wrap',
                        paddingTop: '0.45rem',
                        borderTop: '1px dashed var(--bd)'
                      }}
                    >
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={line.dispatchNowAll}
                          onChange={e =>
                            updateDispatchNow(idx, { dispatchNowAll: e.target.checked }, baseProducts)
                          }
                          style={{ width: 'auto' }}
                        />
                        <span>Despachar todo ahora</span>
                      </label>

                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <span className="m" style={{ fontSize: '0.78rem' }}>Despachar ahora:</span>
                        <NumericInput
                          aria-label={`Cantidad a despachar ahora línea ${idx + 1}`}
                          style={{ width: '78px', textAlign: 'center' }}
                          value={line.dispatchNowAll ? effectiveUsable : line.dispatchNowQuantity}
                          onChange={val =>
                            updateDispatchNow(idx, { dispatchNowQuantity: val }, baseProducts)
                          }
                          min={0}
                          max={effectiveUsable}
                          decimalScale={2}
                        />
                        <span className="chip" style={{ fontSize: '0.74rem' }}>
                          Se guardan{' '}
                          <b>
                            {round2(
                              Math.max(
                                0,
                                effectiveUsable -
                                  (line.dispatchNowAll ? effectiveUsable : line.dispatchNowQuantity)
                              )
                            ).toLocaleString('es-BO')}
                          </b>{' '}
                          {unitLabel} en stock
                        </span>
                      </div>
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
                setFilterDate(toUTCDateStr());
                setPage(1);
              }}
            >
              Hoy
            </button>
            <label htmlFor={filterOutcomeId} className="m" style={{ fontSize: '0.8rem', fontWeight: 600, marginLeft: '0.25rem' }}>
              Resultado:
            </label>
            <SearchableSelect
              id={filterOutcomeId}
              value={filterOutcome}
              options={outcomeFilterOptions}
              onChange={nextVal => {
                setFilterOutcome(nextVal);
                setPage(1);
              }}
              searchable={false}
              compact
              style={{ inlineSize: '195px' }}
              aria-label="Filtrar por resultado"
            />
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
                      {day.productsSummary.map(prod => {
                        const hasDiff = Math.abs(prod.totalUsableYield - prod.totalYield) > 0.001;
                        return (
                          <span key={prod.productId} className="chip on" style={{ fontSize: '0.825rem' }}>
                            <b>{prod.productName}</b>
                            <span>·</span>
                            <span>{formatRecipeFraction(prod.totalRecipes)}</span>
                            <span className="m" style={{ color: 'inherit', opacity: 0.9 }}>
                              {hasDiff
                                ? `(${prod.totalUsableYield.toLocaleString('es-BO')} / ${prod.totalYield.toLocaleString('es-BO')} ${prod.yieldUnit} aprovechables)`
                                : `(${prod.totalUsableYield.toLocaleString('es-BO')} ${prod.yieldUnit} aprovechables)`}
                            </span>
                          </span>
                        );
                      })}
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
                        const createdTime = formatUTCTime(o.createdAt);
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
                                  .map(it => {
                                    const hasDiff = Math.abs(it.usableYield - it.yieldTotal) > 0.001;
                                    const yieldLabel = hasDiff
                                      ? `${it.usableYield.toLocaleString('es-BO')} / ${it.yieldTotal.toLocaleString('es-BO')} ${it.yieldUnit} aprovechables`
                                      : `${it.usableYield.toLocaleString('es-BO')} ${it.yieldUnit} aprovechables`;
                                    return `${it.productName} (${formatRecipeFraction(it.recipesCount)} · ${yieldLabel})`;
                                  })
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
        </>
      )}
    </div>
  );
};

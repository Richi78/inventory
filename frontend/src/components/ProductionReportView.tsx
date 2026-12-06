import React, { useState, useEffect, useId, useMemo } from 'react';
import {
  type ProductionReportResult,
  type DispatchReportResult
} from '../types/index.js';
import { api } from '../services/api.js';
import { useAuth } from '../context/useAuth.js';
import { DateInput } from './DateInput.js';
import { Pagination } from './Pagination.js';
import { PastryLoading } from './PastryLoading.js';
import {
  IconAlert,
  IconReport,
  IconSearch,
  IconClose,
  IconRefresh,
  IconOrders,
  IconDispatch
} from './Icons.js';
import {
  formatDateHeading,
  formatShortDate,
  formatRecipeFraction,
  formatLocalTime,
  toLocalDateStr
} from '../utils/orders.js';

function daysAgoStr(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toLocalDateStr(d);
}

function startOfMonthStr(): string {
  const d = new Date();
  d.setDate(1);
  return toLocalDateStr(d);
}

function getEfficiencyBadgeClass(pct: number): string {
  if (pct >= 95) return 'b a';
  if (pct >= 80) return 'b s';
  return 'b u';
}

export const ProductionReportView: React.FC = () => {
  const { hasPermission } = useAuth();
  const canViewDispatches = hasPermission('dispatch:view');

  const fromDateId = useId();
  const toDateId = useId();
  const tableCaptionId = useId();
  const dispatchTableCaptionId = useId();

  const [activeTab, setActiveTab] = useState<'production' | 'dispatch'>('production');
  const [fromDate, setFromDate] = useState<string>(() => daysAgoStr(29));
  const [toDate, setToDate] = useState<string>(() => toLocalDateStr());
  const [productQuery, setProductQuery] = useState<string>('');

  const [report, setReport] = useState<ProductionReportResult | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [dispatchReport, setDispatchReport] = useState<DispatchReportResult | null>(null);
  const [dispatchLoading, setDispatchLoading] = useState<boolean>(canViewDispatches);
  const [dispatchError, setDispatchError] = useState<string | null>(null);

  const [refreshTick, setRefreshTick] = useState<number>(0);

  const [batchPage, setBatchPage] = useState<number>(1);
  const [batchPageSize, setBatchPageSize] = useState<number>(8);
  const [dispatchPage, setDispatchPage] = useState<number>(1);
  const [dispatchPageSize, setDispatchPageSize] = useState<number>(8);

  const isInvalidRange = Boolean(fromDate && toDate && fromDate > toDate);

  useEffect(() => {
    if (isInvalidRange) {
      return;
    }

    let cancelled = false;
    api.orders
      .getReport({
        fromDate: fromDate || undefined,
        toDate: toDate || undefined
      })
      .then(data => {
        if (cancelled) return;
        setReport(data);
        setError(null);
        setBatchPage(1);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Error al cargar el reporte de producción';
        setError(msg);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fromDate, toDate, isInvalidRange, refreshTick]);

  useEffect(() => {
    if (isInvalidRange || !canViewDispatches) {
      return;
    }

    let cancelled = false;
    api.dispatches
      .getReport({
        fromDate: fromDate || undefined,
        toDate: toDate || undefined
      })
      .then(data => {
        if (cancelled) return;
        setDispatchReport(data);
        setDispatchError(null);
        setDispatchPage(1);
        setDispatchLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Error al cargar el reporte de despachos';
        setDispatchError(msg);
        setDispatchLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fromDate, toDate, isInvalidRange, canViewDispatches, refreshTick]);

  const handleFromDateChange = (nextFrom: string) => {
    setFromDate(nextFrom);
    if (nextFrom !== fromDate && !(nextFrom && toDate && nextFrom > toDate)) {
      setLoading(true);
      if (canViewDispatches) setDispatchLoading(true);
    }
  };

  const handleToDateChange = (nextTo: string) => {
    setToDate(nextTo);
    if (nextTo !== toDate && !(fromDate && nextTo && fromDate > nextTo)) {
      setLoading(true);
      if (canViewDispatches) setDispatchLoading(true);
    }
  };

  const applyPreset = (nextFrom: string, nextTo: string) => {
    const changed = nextFrom !== fromDate || nextTo !== toDate;
    setFromDate(nextFrom);
    setToDate(nextTo);
    if (!(nextFrom && nextTo && nextFrom > nextTo)) {
      setLoading(true);
      if (canViewDispatches) setDispatchLoading(true);
      if (!changed) {
        setRefreshTick(t => t + 1);
      }
    }
  };

  const handleRefresh = () => {
    if (!isInvalidRange) {
      setLoading(true);
      if (canViewDispatches) setDispatchLoading(true);
      setRefreshTick(t => t + 1);
    }
  };

  const effectiveTab = canViewDispatches ? activeTab : 'production';
  const currentError = effectiveTab === 'dispatch' ? dispatchError : error;
  const activeError = isInvalidRange
    ? 'La fecha de inicio no puede ser posterior a la fecha de fin.'
    : currentError;
  const showLoading =
    (effectiveTab === 'dispatch' ? dispatchLoading : loading) && !isInvalidRange;

  const todayStr = toLocalDateStr();
  const weekAgoStr = daysAgoStr(6);
  const monthAgoStr = daysAgoStr(29);
  const monthStartStr = startOfMonthStr();

  const filteredProducts = useMemo(() => {
    if (!report) return [];
    const q = productQuery.trim().toLowerCase();
    if (!q) return report.products;
    return report.products.filter(p => p.productName.toLowerCase().includes(q));
  }, [report, productQuery]);

  const filteredBatches = useMemo(() => {
    if (!report) return [];
    const q = productQuery.trim().toLowerCase();
    if (!q) return report.batches;
    return report.batches.filter(b =>
      b.items.some(it => it.productName.toLowerCase().includes(q))
    );
  }, [report, productQuery]);

  const displayTotals = useMemo(() => {
    if (!report) return null;
    if (!productQuery.trim()) return report.totals;

    const daysSet = new Set(filteredBatches.map(b => b.date));
    const okCount = filteredBatches.filter(b => b.outcome === 'Horneado correcto').length;
    const totalRecipes = Math.round(
      filteredProducts.reduce((acc, p) => acc + p.totalRecipes, 0) * 100
    ) / 100;
    const totalExpected = filteredProducts.reduce((acc, p) => acc + p.totalExpectedYield, 0);
    const totalUsable = filteredProducts.reduce((acc, p) => acc + p.totalUsableYield, 0);

    const unitMap = new Map<
      string,
      { unit: string; expected: number; usable: number; loss: number; extra: number; efficiencyPct: number }
    >();
    for (const p of filteredProducts) {
      const prev = unitMap.get(p.yieldUnit);
      if (prev) {
        prev.expected = Math.round((prev.expected + p.totalExpectedYield) * 100) / 100;
        prev.usable = Math.round((prev.usable + p.totalUsableYield) * 100) / 100;
        prev.loss = Math.round((prev.loss + p.totalLoss) * 100) / 100;
        prev.extra = Math.round((prev.extra + p.totalExtra) * 100) / 100;
        prev.efficiencyPct = prev.expected > 0 ? Math.round((prev.usable / prev.expected) * 1000) / 10 : 100;
      } else {
        unitMap.set(p.yieldUnit, {
          unit: p.yieldUnit,
          expected: p.totalExpectedYield,
          usable: p.totalUsableYield,
          loss: p.totalLoss,
          extra: p.totalExtra,
          efficiencyPct: p.efficiencyPct
        });
      }
    }

    return {
      daysCount: daysSet.size,
      ordersCount: filteredBatches.length,
      okOrdersCount: okCount,
      issueOrdersCount: filteredBatches.length - okCount,
      totalRecipesBaked: totalRecipes,
      overallEfficiencyPct: totalExpected > 0 ? Math.round((totalUsable / totalExpected) * 1000) / 10 : 100,
      unitTotals: Array.from(unitMap.values()).sort((a, b) => a.unit.localeCompare(b.unit))
    };
  }, [report, productQuery, filteredProducts, filteredBatches]);

  const totalBatchPages = Math.max(1, Math.ceil(filteredBatches.length / batchPageSize));
  const safeBatchPage = Math.min(batchPage, totalBatchPages);
  const paginatedBatches = useMemo(() => {
    const start = (safeBatchPage - 1) * batchPageSize;
    return filteredBatches.slice(start, start + batchPageSize);
  }, [filteredBatches, safeBatchPage, batchPageSize]);

  const filteredDispatchProducts = useMemo(() => {
    if (!dispatchReport) return [];
    const q = productQuery.trim().toLowerCase();
    if (!q) return dispatchReport.products;
    return dispatchReport.products.filter(p => p.productName.toLowerCase().includes(q));
  }, [dispatchReport, productQuery]);

  const filteredDispatchConsumptions = useMemo(() => {
    if (!dispatchReport) return [];
    const q = productQuery.trim().toLowerCase();
    if (!q) return dispatchReport.consumptions;
    return dispatchReport.consumptions.filter(c => c.itemName.toLowerCase().includes(q));
  }, [dispatchReport, productQuery]);

  const filteredDispatches = useMemo(() => {
    if (!dispatchReport) return [];
    const q = productQuery.trim().toLowerCase();
    if (!q) return dispatchReport.dispatches;
    return dispatchReport.dispatches.filter(
      d =>
        d.items.some(it => it.productName.toLowerCase().includes(q)) ||
        (d.reference && d.reference.toLowerCase().includes(q)) ||
        (d.notes && d.notes.toLowerCase().includes(q))
    );
  }, [dispatchReport, productQuery]);

  const dispatchDisplayTotals = useMemo(() => {
    if (!dispatchReport) return null;
    if (!productQuery.trim()) return dispatchReport.totals;

    const daysSet = new Set(filteredDispatches.map(d => d.date));
    const unitMap = new Map<string, number>();
    for (const p of filteredDispatchProducts) {
      unitMap.set(p.unit, Math.round(((unitMap.get(p.unit) ?? 0) + p.totalQuantity) * 100) / 100);
    }

    return {
      daysCount: daysSet.size,
      dispatchesCount: filteredDispatches.length,
      distinctProductsCount: filteredDispatchProducts.length,
      unitTotals: Array.from(unitMap.entries())
        .map(([unit, totalQuantity]) => ({ unit, totalQuantity }))
        .sort((a, b) => a.unit.localeCompare(b.unit))
    };
  }, [dispatchReport, productQuery, filteredDispatches, filteredDispatchProducts]);

  const totalDispatchPages = Math.max(1, Math.ceil(filteredDispatches.length / dispatchPageSize));
  const safeDispatchPage = Math.min(dispatchPage, totalDispatchPages);
  const paginatedDispatches = useMemo(() => {
    const start = (safeDispatchPage - 1) * dispatchPageSize;
    return filteredDispatches.slice(start, start + dispatchPageSize);
  }, [filteredDispatches, safeDispatchPage, dispatchPageSize]);

  const storedDispatchConsumptions = useMemo(
    () => filteredDispatchConsumptions.filter(c => c.source === 'stored_stock'),
    [filteredDispatchConsumptions]
  );

  const rawDispatchConsumptions = useMemo(
    () => filteredDispatchConsumptions.filter(c => c.source !== 'stored_stock'),
    [filteredDispatchConsumptions]
  );

  const rangeLabel = useMemo(() => {
    if (fromDate && toDate) {
      if (fromDate === toDate) return `el ${formatShortDate(fromDate)}`;
      return `del ${formatShortDate(fromDate)} al ${formatShortDate(toDate)}`;
    }
    if (fromDate) return `desde el ${formatShortDate(fromDate)}`;
    if (toDate) return `hasta el ${formatShortDate(toDate)}`;
    return 'en todo el historial';
  }, [fromDate, toDate]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Resumen Operativo</h1>
          <p className="page-header-subtitle">
            {effectiveTab === 'dispatch'
              ? `Consulta todo lo despachado ${rangeLabel}: productos entregados, bases retiradas e insumos consumidos.`
              : `Consulta todo lo horneado ${rangeLabel}: recetas elaboradas, aprovechables, salidas y mermas.`}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          {canViewDispatches && (
            <div className="bar" role="tablist" aria-label="Tipo de reporte operativo" style={{ marginBottom: 0 }}>
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === 'production'}
                className={`tag-toggle ${effectiveTab === 'production' ? 'active' : ''}`}
                onClick={() => setActiveTab('production')}
              >
                <IconOrders size={15} />
                <span>Producción y Mermas</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={effectiveTab === 'dispatch'}
                className={`tag-toggle ${effectiveTab === 'dispatch' ? 'active' : ''}`}
                onClick={() => setActiveTab('dispatch')}
              >
                <IconDispatch size={15} />
                <span>Despachos</span>
              </button>
            </div>
          )}

          <button type="button" className="sec" onClick={handleRefresh} disabled={showLoading || isInvalidRange}>
            <IconRefresh size={15} />
            <span>Actualizar</span>
          </button>
        </div>
      </div>

      {/* Filtros por rango de fechas y resultado */}
      <search>
        <section className="card" aria-label="Filtros de período de producción" style={{ marginBottom: '1.25rem' }}>
          <div className="report-filters-grid">
            <div>
              <label
                htmlFor={fromDateId}
                style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem' }}
              >
                Fecha de inicio
              </label>
              <DateInput
                id={fromDateId}
                value={fromDate}
                onChange={handleFromDateChange}
                style={{ width: '100%' }}
              />
            </div>

            <div>
              <label
                htmlFor={toDateId}
                style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem' }}
              >
                Fecha de fin
              </label>
              <DateInput
                id={toDateId}
                value={toDate}
                onChange={handleToDateChange}
                style={{ width: '100%' }}
              />
            </div>

            <div className="search-field" style={{ maxInlineSize: '100%' }}>
              <span className="search-field-icon">
                <IconSearch />
              </span>
              <input
                type="search"
                aria-label="Filtrar por nombre de producto"
                placeholder="Filtrar producto…"
                value={productQuery}
                onChange={e => {
                  setProductQuery(e.target.value);
                  setBatchPage(1);
                  setDispatchPage(1);
                }}
              />
              {productQuery && (
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => {
                    setProductQuery('');
                    setBatchPage(1);
                    setDispatchPage(1);
                  }}
                  aria-label="Limpiar búsqueda de producto"
                >
                  <IconClose size={14} />
                </button>
              )}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              flexWrap: 'wrap',
              marginTop: '0.85rem',
              paddingTop: '0.75rem',
              borderTop: '1px solid var(--bd)'
            }}
          >
            <span className="m" style={{ fontSize: '0.78rem', fontWeight: 600, marginRight: '0.2rem' }}>
              Accesos rápidos:
            </span>
            <button
              type="button"
              className={`fraction-btn ${fromDate === todayStr && toDate === todayStr ? 'active' : ''}`}
              onClick={() => applyPreset(todayStr, todayStr)}
            >
              Hoy
            </button>
            <button
              type="button"
              className={`fraction-btn ${fromDate === weekAgoStr && toDate === todayStr ? 'active' : ''}`}
              onClick={() => applyPreset(weekAgoStr, todayStr)}
            >
              Últimos 7 días
            </button>
            <button
              type="button"
              className={`fraction-btn ${fromDate === monthAgoStr && toDate === todayStr ? 'active' : ''}`}
              onClick={() => applyPreset(monthAgoStr, todayStr)}
            >
              Últimos 30 días
            </button>
            <button
              type="button"
              className={`fraction-btn ${fromDate === monthStartStr && toDate === todayStr ? 'active' : ''}`}
              onClick={() => applyPreset(monthStartStr, todayStr)}
            >
              Este mes
            </button>
            <button
              type="button"
              className={`fraction-btn ${!fromDate && !toDate ? 'active' : ''}`}
              onClick={() => applyPreset('', '')}
            >
              Todo el historial
            </button>
          </div>
        </section>
      </search>

      {activeError && (
        <div className="general-error" role="alert">
          <IconAlert />
          <span>{activeError}</span>
        </div>
      )}

      {showLoading ? (
        <PastryLoading
          message={effectiveTab === 'dispatch' ? 'Calculando despachos del período...' : 'Calculando producción del período...'}
          subtitle={
            effectiveTab === 'dispatch'
              ? 'Consolidando entregas, salidas de almacén e insumos'
              : 'Consolidando recetas horneadas, aprovechables y mermas'
          }
        />
      ) : isInvalidRange ? null : effectiveTab === 'dispatch' ? (
        !dispatchReport || dispatchReport.totals.dispatchesCount === 0 ? (
          <div className="empty-state">
            <IconDispatch size={34} />
            <h3 style={{ marginTop: '0.65rem' }}>Sin despachos registrados {rangeLabel}</h3>
            <p className="m" style={{ marginTop: '0.4rem' }}>
              Prueba ampliando el rango de fechas para revisar despachos anteriores.
            </p>
          </div>
        ) : (
          <>
            {/* KPIs de despachos del período */}
            {dispatchDisplayTotals && (
              <div className="stats-grid" role="region" aria-label="Indicadores de despachos del período">
                <div className="kpi-card">
                  <span className="kpi-label">Despachos registrados</span>
                  <span className="kpi-value">{dispatchDisplayTotals.dispatchesCount}</span>
                  <span className="m" style={{ fontSize: '0.78rem' }}>
                    En {dispatchDisplayTotals.daysCount} día(s) con salidas
                  </span>
                </div>

                <div className="kpi-card">
                  <span className="kpi-label">Productos distintos</span>
                  <span className="kpi-value">{dispatchDisplayTotals.distinctProductsCount}</span>
                  <span className="m" style={{ fontSize: '0.78rem' }}>
                    Variedades entregadas o vendidas
                  </span>
                </div>

                <div className="kpi-card">
                  <span className="kpi-label">Totales despachados</span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginTop: '0.15rem' }}>
                    {dispatchDisplayTotals.unitTotals.slice(0, 3).map(u => (
                      <div key={u.unit} style={{ fontSize: '0.84rem', fontVariantNumeric: 'tabular-nums' }}>
                        <b>{u.totalQuantity.toLocaleString('es-BO')}</b> {u.unit}
                      </div>
                    ))}
                    {dispatchDisplayTotals.unitTotals.length > 3 && (
                      <span className="m" style={{ fontSize: '0.75rem' }}>
                        +{dispatchDisplayTotals.unitTotals.length - 3} unidad(es) más
                      </span>
                    )}
                  </div>
                </div>

                <div className="kpi-card">
                  <span className="kpi-label">Consumos del período</span>
                  <span className="kpi-value">{filteredDispatchConsumptions.length}</span>
                  <span className="m" style={{ fontSize: '0.78rem' }}>
                    {storedDispatchConsumptions.length} base(s) · {rawDispatchConsumptions.length} insumo(s)
                  </span>
                </div>
              </div>
            )}

            {/* Tabla consolidada por producto despachado */}
            <section aria-labelledby={dispatchTableCaptionId} style={{ marginBottom: '2rem' }}>
              <div className="bar" style={{ justifyContent: 'space-between', marginBottom: '0.65rem' }}>
                <div>
                  <h2 id={dispatchTableCaptionId} style={{ fontSize: '1.12rem', margin: 0 }}>
                    Consolidado por producto despachado
                    <span className="chip" style={{ fontSize: '0.75rem', padding: '0.15rem 0.55rem', marginLeft: '0.5rem' }}>
                      {filteredDispatchProducts.length} producto(s)
                    </span>
                  </h2>
                  <p className="m" style={{ margin: '0.2rem 0 0', fontSize: '0.83rem' }}>
                    Incluye productos armados al momento y elaboraciones base de despacho directo.
                  </p>
                </div>
              </div>

              <div tabIndex={0} role="region" aria-labelledby={dispatchTableCaptionId} className="wrap">
                <table
                  style={
                    {
                      '--label-2': '"Tipo"',
                      '--label-3': '"Despachos"',
                      '--label-4': '"Total despachado"'
                    } as React.CSSProperties
                  }
                >
                  <thead>
                    <tr>
                      <th scope="col">Producto</th>
                      <th scope="col">Tipo</th>
                      <th scope="col" className="n">Despachos</th>
                      <th scope="col" className="n">Total despachado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDispatchProducts.length === 0 ? (
                      <tr className="empty-row">
                        <td colSpan={4} className="m" style={{ textAlign: 'center', padding: '1.5rem' }}>
                          Ningún producto despachado coincide con “{productQuery}”.
                        </td>
                      </tr>
                    ) : (
                      filteredDispatchProducts.map(row => (
                        <tr key={row.productId}>
                          <th scope="row">
                            <div style={{ fontWeight: 600, color: 'var(--fg)' }}>{row.productName}</div>
                          </th>
                          <td>
                            <span className="recipe-subtag">
                              {row.productType === 'base' ? 'Despacho directo' : 'Armado'}
                            </span>
                          </td>
                          <td className="n" style={{ fontVariantNumeric: 'tabular-nums' }}>
                            {row.dispatchesCount}
                          </td>
                          <td className="n" style={{ fontVariantNumeric: 'tabular-nums' }}>
                            <b>{row.totalQuantity.toLocaleString('es-BO')}</b> {row.unit}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Consumo total en despachos */}
            {filteredDispatchConsumptions.length > 0 && (
              <section aria-label="Consumo total en despachos del período" style={{ marginBottom: '2rem' }}>
                <div className="bar" style={{ justifyContent: 'space-between', marginBottom: '0.65rem' }}>
                  <div>
                    <h2 style={{ fontSize: '1.12rem', margin: 0 }}>
                      Consumo total en despachos
                    </h2>
                    <p className="m" style={{ margin: '0.2rem 0 0', fontSize: '0.83rem' }}>
                      Desglose entre bases retiradas de Stock Almacenado e insumos/empaques descontados de Inventario.
                    </p>
                  </div>
                </div>

                {storedDispatchConsumptions.length > 0 && (
                  <div style={{ marginBottom: '0.85rem' }}>
                    <div className="m" style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                      Bases retiradas de Stock Almacenado
                    </div>
                    <div className="day-consumption-grid">
                      {storedDispatchConsumptions.map(c => (
                        <div key={`stored:${c.itemId}`} className="consumption-pill">
                          <span>{c.itemName}</span>
                          <b style={{ fontVariantNumeric: 'tabular-nums' }}>
                            −{c.totalConsumed.toLocaleString('es-BO')}{' '}
                            <span className="m" style={{ fontWeight: 400 }}>{c.itemUnit}</span>
                          </b>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {rawDispatchConsumptions.length > 0 && (
                  <div>
                    <div className="m" style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                      Rellenos, insumos y empaques retirados de Inventario
                    </div>
                    <div className="day-consumption-grid">
                      {rawDispatchConsumptions.map(c => (
                        <div key={`item:${c.itemId}`} className="consumption-pill">
                          <span>{c.itemName}</span>
                          <b style={{ fontVariantNumeric: 'tabular-nums' }}>
                            −{c.totalConsumed.toLocaleString('es-BO')}{' '}
                            <span className="m" style={{ fontWeight: 400 }}>{c.itemUnit}</span>
                          </b>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Detalle cronológico de despachos */}
            <section aria-label="Detalle de despachos del período">
              <div className="bar" style={{ justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                <div>
                  <h2 style={{ fontSize: '1.12rem', margin: 0 }}>
                    Detalle cronológico de despachos
                    <span className="chip" style={{ fontSize: '0.75rem', padding: '0.15rem 0.55rem', marginLeft: '0.5rem' }}>
                      {filteredDispatches.length} despacho(s)
                    </span>
                  </h2>
                </div>
              </div>

              {filteredDispatches.length === 0 ? (
                <div className="empty-state">
                  <p className="m" style={{ margin: 0 }}>
                    No hay despachos que coincidan con el filtro actual.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  {paginatedDispatches.map(d => {
                    const createdTime = formatLocalTime(d.createdAt);
                    const authorLabel = d.createdByName
                      ? `${d.createdByName}${d.createdByUsername ? ` (@${d.createdByUsername})` : ''}`
                      : 'Sistema';

                    return (
                      <article key={d.id} className="day-summary-card" style={{ padding: '0.9rem 1.05rem', gap: '0.55rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                            <span className="b a" style={{ fontSize: '0.78rem' }}>
                              📅 {formatDateHeading(d.date)}
                            </span>
                            {d.reference && (
                              <span className="chip" style={{ fontSize: '0.76rem' }}>
                                Ref: {d.reference}
                              </span>
                            )}
                          </div>
                          <span className="m" style={{ fontSize: '0.78rem' }}>
                            👤 {authorLabel} · {createdTime}
                          </span>
                        </div>

                        {d.notes && (
                          <div className="m" style={{ fontSize: '0.82rem' }}>
                            Nota: {d.notes}
                          </div>
                        )}

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                          {d.items.map((it, idx) => (
                            <span
                              key={`${d.id}-${it.productId}-${idx}`}
                              className="chip"
                              style={{ fontSize: '0.81rem', fontVariantNumeric: 'tabular-nums' }}
                            >
                              <b>{it.productName}</b>
                              <span>·</span>
                              <span>
                                <b>{it.quantity.toLocaleString('es-BO')}</b> {it.unit}
                              </span>
                            </span>
                          ))}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              <Pagination
                page={safeDispatchPage}
                totalPages={totalDispatchPages}
                totalItems={filteredDispatches.length}
                pageSize={dispatchPageSize}
                itemLabel="despachos"
                onPageChange={setDispatchPage}
                onPageSizeChange={nextSize => {
                  setDispatchPageSize(nextSize);
                  setDispatchPage(1);
                }}
                pageSizeOptions={[8, 15, 30]}
              />
            </section>
          </>
        )
      ) : !report || (report.totals.ordersCount === 0 && report.products.length === 0) ? (
        <div className="empty-state">
          <IconReport size={34} />
          <h3 style={{ marginTop: '0.65rem' }}>Sin producción registrada {rangeLabel}</h3>
          <p className="m" style={{ marginTop: '0.4rem' }}>
            Prueba ampliando el rango de fechas para revisar tandas anteriores.
          </p>
        </div>
      ) : (
        <>
          {/* KPIs del período */}
          {displayTotals && (
            <div className="stats-grid" role="region" aria-label="Indicadores generales del período">
              <div className="kpi-card">
                <span className="kpi-label">Tandas horneadas</span>
                <span className="kpi-value">{displayTotals.ordersCount}</span>
                <span className="m" style={{ fontSize: '0.78rem' }}>
                  En {displayTotals.daysCount} día(s) con producción
                </span>
              </div>

              <div className="kpi-card">
                <span className="kpi-label">Recetas elaboradas</span>
                <span className="kpi-value">{displayTotals.totalRecipesBaked.toLocaleString('es-BO')}</span>
                <span className="m" style={{ fontSize: '0.78rem' }}>
                  {filteredProducts.length} producto(s) distintos
                </span>
              </div>

              <div className="kpi-card">
                <span className="kpi-label" style={{ color: 'var(--gf)' }}>
                  Aprovechamiento global
                </span>
                <span className="kpi-value" style={{ color: 'var(--gf)' }}>
                  {displayTotals.overallEfficiencyPct.toLocaleString('es-BO')}%
                </span>
                <span className="m" style={{ fontSize: '0.78rem' }}>
                  Sobre {displayTotals.ordersCount} tanda(s) horneada(s)
                </span>
              </div>

              <div className="kpi-card">
                <span className="kpi-label">Totales por unidad</span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', marginTop: '0.15rem' }}>
                  {displayTotals.unitTotals.slice(0, 3).map(u => (
                    <div key={u.unit} style={{ fontSize: '0.82rem', fontVariantNumeric: 'tabular-nums' }}>
                      <b>{u.usable.toLocaleString('es-BO')}</b> / {u.expected.toLocaleString('es-BO')} {u.unit}
                      {u.loss > 0 && (
                        <span style={{ color: 'var(--rf)', fontWeight: 600 }}>
                          {' '}
                          (−{u.loss.toLocaleString('es-BO')} merma)
                        </span>
                      )}
                    </div>
                  ))}
                  {displayTotals.unitTotals.length > 3 && (
                    <span className="m" style={{ fontSize: '0.75rem' }}>
                      +{displayTotals.unitTotals.length - 3} unidad(es) más en la tabla
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Tabla consolidada por producto */}
          <section aria-labelledby={tableCaptionId} style={{ marginBottom: '2rem' }}>
            <div className="bar" style={{ justifyContent: 'space-between', marginBottom: '0.65rem' }}>
              <div>
                <h2 id={tableCaptionId} style={{ fontSize: '1.12rem', margin: 0 }}>
                  Consolidado por producto
                  <span className="chip" style={{ fontSize: '0.75rem', padding: '0.15rem 0.55rem', marginLeft: '0.5rem' }}>
                    {filteredProducts.length} producto(s)
                  </span>
                </h2>
                <p className="m" style={{ margin: '0.2rem 0 0', fontSize: '0.83rem' }}>
                  Comparativa entre lo esperado por receta, la cantidad aprovechable real y la merma acumulada.
                </p>
              </div>
            </div>

            <div tabIndex={0} role="region" aria-labelledby={tableCaptionId} className="wrap">
              <table
                style={
                  {
                    '--label-2': '"Tandas"',
                    '--label-3': '"Recetas"',
                    '--label-4': '"Esperado"',
                    '--label-5': '"Aprovechable"',
                    '--label-6': '"Salidas"',
                    '--label-7': '"Stock actual"',
                    '--label-8': '"Merma"',
                    '--label-9': '"Aprovechamiento"'
                  } as React.CSSProperties
                }
              >
                <thead>
                  <tr>
                    <th scope="col">Producto</th>
                    <th scope="col" className="n">Tandas</th>
                    <th scope="col" className="n">Recetas</th>
                    <th scope="col" className="n">Esperado</th>
                    <th scope="col" className="n">Aprovechable</th>
                    <th scope="col" className="n">Salidas</th>
                    <th scope="col" className="n">Stock actual</th>
                    <th scope="col" className="n">Merma</th>
                    <th scope="col" className="n">Aprovechamiento</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProducts.length === 0 ? (
                    <tr className="empty-row">
                      <td colSpan={9} className="m" style={{ textAlign: 'center', padding: '1.5rem' }}>
                        Ningún producto coincide con “{productQuery}”.
                      </td>
                    </tr>
                  ) : (
                    filteredProducts.map(row => (
                      <tr key={row.productId}>
                        <th scope="row">
                          <div style={{ fontWeight: 600, color: 'var(--fg)' }}>{row.productName}</div>
                          <div className="m" style={{ fontSize: '0.75rem' }}>
                            Unidad: {row.yieldUnit}
                          </div>
                        </th>
                        <td className="n" style={{ fontVariantNumeric: 'tabular-nums' }}>
                          {row.batchesCount}
                        </td>
                        <td className="n" style={{ fontVariantNumeric: 'tabular-nums' }}>
                          {row.totalRecipes.toLocaleString('es-BO')}
                        </td>
                        <td className="n" style={{ fontVariantNumeric: 'tabular-nums' }}>
                          {row.totalExpectedYield.toLocaleString('es-BO')} {row.yieldUnit}
                        </td>
                        <td className="n" style={{ fontVariantNumeric: 'tabular-nums' }}>
                          <b>{row.totalUsableYield.toLocaleString('es-BO')}</b> {row.yieldUnit}
                          {row.totalExtra > 0 && (
                            <span style={{ color: 'var(--gf)', fontSize: '0.76rem', marginLeft: '0.3rem' }}>
                              (+{row.totalExtra.toLocaleString('es-BO')} extra)
                            </span>
                          )}
                        </td>
                        <td className="n" style={{ fontVariantNumeric: 'tabular-nums' }}>
                          <div>
                            <b>{(row.totalDispatched ?? 0).toLocaleString('es-BO')}</b> {row.yieldUnit}
                          </div>
                          {(row.directDispatched > 0 || row.assemblyConsumed > 0) && (
                            <div className="m" style={{ fontSize: '0.73rem' }}>
                              {[
                                row.directDispatched > 0
                                  ? `${row.directDispatched.toLocaleString('es-BO')} directo`
                                  : null,
                                row.assemblyConsumed > 0
                                  ? `${row.assemblyConsumed.toLocaleString('es-BO')} en armado`
                                  : null
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="n" style={{ fontVariantNumeric: 'tabular-nums' }}>
                          {row.currentStoredStock !== null && row.currentStoredStock !== undefined ? (
                            <span className="chip" style={{ fontSize: '0.76rem' }}>
                              {row.currentStoredStock.toLocaleString('es-BO')} {row.yieldUnit}
                            </span>
                          ) : (
                            <span className="m">—</span>
                          )}
                        </td>
                        <td className="n" style={{ fontVariantNumeric: 'tabular-nums' }}>
                          {row.totalLoss > 0 ? (
                            <span className="b u">
                              {row.totalLoss.toLocaleString('es-BO')} {row.yieldUnit}
                            </span>
                          ) : (
                            <span className="m">0</span>
                          )}
                        </td>
                        <td className="n" style={{ fontVariantNumeric: 'tabular-nums' }}>
                          {row.batchesCount > 0 ? (
                            <span className={getEfficiencyBadgeClass(row.efficiencyPct)}>
                              {row.efficiencyPct.toLocaleString('es-BO')}%
                            </span>
                          ) : (
                            <span className="m">—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Desglose cronológico de tandas (sin ingredientes) */}
          <section aria-label="Detalle de tandas del período">
            <div className="bar" style={{ justifyContent: 'space-between', marginBottom: '0.75rem' }}>
              <div>
                <h2 style={{ fontSize: '1.12rem', margin: 0 }}>
                  Detalle de tandas horneadas
                  <span className="chip" style={{ fontSize: '0.75rem', padding: '0.15rem 0.55rem', marginLeft: '0.5rem' }}>
                    {filteredBatches.length} tanda(s)
                  </span>
                </h2>
                <p className="m" style={{ margin: '0.2rem 0 0', fontSize: '0.83rem' }}>
                  Registro cronológico por tanda con su rendimiento aprovechable y merma.
                </p>
              </div>
            </div>

            {filteredBatches.length === 0 ? (
              <div className="empty-state">
                <p className="m" style={{ margin: 0 }}>
                  No hay tandas que coincidan con el filtro actual.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                {paginatedBatches.map(batch => {
                  const createdTime = formatLocalTime(batch.createdAt);
                  const authorLabel = batch.createdByName
                    ? `${batch.createdByName}${batch.createdByUsername ? ` (@${batch.createdByUsername})` : ''}`
                    : 'Sistema';

                  return (
                    <article key={batch.id} className="day-summary-card" style={{ padding: '0.9rem 1.05rem', gap: '0.55rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <span className="b a" style={{ fontSize: '0.78rem' }}>
                            📅 {formatDateHeading(batch.date)}
                          </span>
                        </div>
                        <span className="m" style={{ fontSize: '0.78rem' }}>
                          👤 {authorLabel} · {createdTime}
                        </span>
                      </div>

                      {batch.notes && (
                        <div className="m" style={{ fontSize: '0.82rem' }}>
                          Motivo de merma: {batch.notes}
                        </div>
                      )}

                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                        {batch.items.map((it, idx) => (
                          <span
                            key={`${batch.id}-${it.productId}-${idx}`}
                            className="chip"
                            style={{ fontSize: '0.81rem', fontVariantNumeric: 'tabular-nums' }}
                          >
                            <b>{it.productName}</b>
                            <span>·</span>
                            <span>{formatRecipeFraction(it.recipesCount)}</span>
                            <span>·</span>
                            <span>
                              <b>{it.usableYield.toLocaleString('es-BO')}</b> / {it.yieldTotal.toLocaleString('es-BO')}{' '}
                              {it.yieldUnit} aprovechables
                            </span>
                            {it.loss > 0 && (
                              <span style={{ color: 'var(--rf)', fontWeight: 600 }}>
                                (−{it.loss.toLocaleString('es-BO')} merma)
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            <Pagination
              page={safeBatchPage}
              totalPages={totalBatchPages}
              totalItems={filteredBatches.length}
              pageSize={batchPageSize}
              itemLabel="tandas"
              onPageChange={setBatchPage}
              onPageSizeChange={nextSize => {
                setBatchPageSize(nextSize);
                setBatchPage(1);
              }}
              pageSizeOptions={[8, 15, 30]}
            />
          </section>
        </>
      )}
    </div>
  );
};

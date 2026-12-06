import React, { useState, useEffect, useId, useMemo } from 'react';
import {
  BAKE_OUTCOME_OPTIONS,
  type ProductionReportResult
} from '../types/index.js';
import { api } from '../services/api.js';
import { DateInput } from './DateInput.js';
import { Pagination } from './Pagination.js';
import { PastryLoading } from './PastryLoading.js';
import { SearchableSelect, type SearchableSelectOption } from './SearchableSelect.js';
import { IconAlert, IconReport, IconSearch, IconClose, IconRefresh } from './Icons.js';
import {
  formatDateHeading,
  formatShortDate,
  formatRecipeFraction,
  formatUTCTime,
  getOutcomeBadgeClass,
  getOutcomeEmoji,
  toUTCDateStr
} from '../utils/orders.js';

function daysAgoStr(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return toUTCDateStr(d);
}

function startOfMonthStr(): string {
  const d = new Date();
  d.setUTCDate(1);
  return toUTCDateStr(d);
}

function getEfficiencyBadgeClass(pct: number): string {
  if (pct >= 95) return 'b a';
  if (pct >= 80) return 'b s';
  return 'b u';
}

export const ProductionReportView: React.FC = () => {
  const fromDateId = useId();
  const toDateId = useId();
  const outcomeId = useId();
  const tableCaptionId = useId();

  const [fromDate, setFromDate] = useState<string>(() => daysAgoStr(29));
  const [toDate, setToDate] = useState<string>(() => toUTCDateStr());
  const [outcomeFilter, setOutcomeFilter] = useState<string>('');
  const [productQuery, setProductQuery] = useState<string>('');

  const [report, setReport] = useState<ProductionReportResult | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const [batchPage, setBatchPage] = useState<number>(1);
  const [batchPageSize, setBatchPageSize] = useState<number>(8);

  const isInvalidRange = Boolean(fromDate && toDate && fromDate > toDate);

  const outcomeFilterOptions = useMemo<SearchableSelectOption[]>(
    () => [
      { value: '', label: 'Todos los resultados' },
      ...BAKE_OUTCOME_OPTIONS.map(opt => ({
        value: opt,
        label: `${getOutcomeEmoji(opt)} ${opt}`
      }))
    ],
    []
  );

  useEffect(() => {
    if (isInvalidRange) {
      return;
    }

    let cancelled = false;
    api.orders
      .getReport({
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        outcome: outcomeFilter || undefined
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
  }, [fromDate, toDate, outcomeFilter, isInvalidRange, refreshTick]);

  const handleFromDateChange = (nextFrom: string) => {
    setFromDate(nextFrom);
    if (nextFrom !== fromDate && !(nextFrom && toDate && nextFrom > toDate)) {
      setLoading(true);
    }
  };

  const handleToDateChange = (nextTo: string) => {
    setToDate(nextTo);
    if (nextTo !== toDate && !(fromDate && nextTo && fromDate > nextTo)) {
      setLoading(true);
    }
  };

  const handleOutcomeChange = (nextOutcome: string) => {
    setOutcomeFilter(nextOutcome);
    if (nextOutcome !== outcomeFilter && !isInvalidRange) {
      setLoading(true);
    }
  };

  const applyPreset = (nextFrom: string, nextTo: string) => {
    const changed = nextFrom !== fromDate || nextTo !== toDate;
    setFromDate(nextFrom);
    setToDate(nextTo);
    if (!(nextFrom && nextTo && nextFrom > nextTo)) {
      setLoading(true);
      if (!changed) {
        setRefreshTick(t => t + 1);
      }
    }
  };

  const handleRefresh = () => {
    if (!isInvalidRange) {
      setLoading(true);
      setRefreshTick(t => t + 1);
    }
  };

  const activeError = isInvalidRange
    ? 'La fecha de inicio no puede ser posterior a la fecha de fin.'
    : error;
  const showLoading = loading && !isInvalidRange;

  const todayStr = toUTCDateStr();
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
          <h1>Resumen de Producción y Merma</h1>
          <p className="page-header-subtitle">
            Consulta todo lo horneado {rangeLabel}: recetas elaboradas, cantidad aprovechable y merma, sin detalle de ingredientes.
          </p>
        </div>

        <button type="button" className="sec" onClick={handleRefresh} disabled={showLoading || isInvalidRange}>
          <IconRefresh size={15} />
          <span>Actualizar</span>
        </button>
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

            <div>
              <label
                htmlFor={outcomeId}
                style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.25rem' }}
              >
                Resultado del horneado
              </label>
              <SearchableSelect
                id={outcomeId}
                value={outcomeFilter}
                options={outcomeFilterOptions}
                onChange={handleOutcomeChange}
                searchable={false}
                aria-label="Resultado del horneado"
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
                }}
              />
              {productQuery && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => {
                    setProductQuery('');
                    setBatchPage(1);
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
          message="Calculando producción del período..."
          subtitle="Consolidando recetas horneadas, aprovechables y mermas"
        />
      ) : isInvalidRange ? null : !report || report.totals.ordersCount === 0 ? (
        <div className="empty-state">
          <IconReport size={34} />
          <h3 style={{ marginTop: '0.65rem' }}>Sin producción registrada {rangeLabel}</h3>
          <p className="m" style={{ marginTop: '0.4rem' }}>
            Prueba ampliando el rango de fechas o limpiando el filtro de resultado.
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
                  {displayTotals.okOrdersCount} OK · {displayTotals.issueOrdersCount} con novedad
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
                    '--label-6': '"Despachado"',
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
                    <th scope="col" className="n">Despachado</th>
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
                          {(row.totalDispatched ?? 0).toLocaleString('es-BO')} {row.yieldUnit}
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
                          <span className={getEfficiencyBadgeClass(row.efficiencyPct)}>
                            {row.efficiencyPct.toLocaleString('es-BO')}%
                          </span>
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
                  const createdTime = formatUTCTime(batch.createdAt);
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
                          <span className={getOutcomeBadgeClass(batch.outcome)}>
                            {getOutcomeEmoji(batch.outcome)} {batch.outcome}
                          </span>
                        </div>
                        <span className="m" style={{ fontSize: '0.78rem' }}>
                          👤 {authorLabel} · {createdTime}
                        </span>
                      </div>

                      {batch.notes && (
                        <div className="m" style={{ fontSize: '0.82rem' }}>
                          Nota: {batch.notes}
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

                      {batch.tags.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                          {batch.tags.map(tag => (
                            <span key={tag} className="chip" style={{ fontSize: '0.72rem', padding: '0.1rem 0.5rem' }}>
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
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

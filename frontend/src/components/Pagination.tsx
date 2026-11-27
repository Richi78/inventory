import React from 'react';

interface PaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  itemLabel?: string;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange?: (nextSize: number) => void;
  pageSizeOptions?: number[];
}

function getPageNumbers(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }

  const pages: Array<number | 'ellipsis'> = [1];

  if (current > 3) {
    pages.push('ellipsis');
  }

  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  if (current < total - 2) {
    pages.push('ellipsis');
  }

  pages.push(total);
  return pages;
}

export const Pagination: React.FC<PaginationProps> = ({
  page,
  totalPages,
  totalItems,
  pageSize,
  itemLabel = 'registros',
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [5, 10, 25]
}) => {
  if (totalItems === 0) return null;
  if (totalPages <= 1 && !onPageSizeChange) return null;

  const startItem = (page - 1) * pageSize + 1;
  const endItem = Math.min(totalItems, page * pageSize);
  const pageNumbers = getPageNumbers(page, totalPages);

  return (
    <nav className="pagination-bar" aria-label={`Paginación de ${itemLabel}`}>
      <div className="m" style={{ fontSize: '0.8125rem', fontVariantNumeric: 'tabular-nums' }}>
        Mostrando <b>{startItem}</b>–<b>{endItem}</b> de <b>{totalItems}</b> {itemLabel}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        {onPageSizeChange && totalItems > Math.min(...pageSizeOptions) && (
          <label
            className="m"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem' }}
          >
            <span>Por página</span>
            <select
              aria-label={`Cantidad de ${itemLabel} por página`}
              value={pageSize}
              onChange={e => onPageSizeChange(Number(e.target.value))}
              style={{ padding: '0.28rem 0.5rem', fontSize: '0.8rem', minBlockSize: '30px' }}
            >
              {pageSizeOptions.map(opt => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </label>
        )}

        {totalPages > 1 && (
          <div className="pagination-pages">
            <button
              type="button"
              className="sec pagination-btn"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              aria-label="Página anterior"
            >
              ‹ Anterior
            </button>

            {pageNumbers.map((p, idx) =>
              p === 'ellipsis' ? (
                <span key={`ell-${idx}`} className="m" style={{ padding: '0 0.25rem' }} aria-hidden="true">
                  …
                </span>
              ) : (
                <button
                  key={p}
                  type="button"
                  className={`pagination-btn ${p === page ? 'pri' : 'sec'}`}
                  aria-current={p === page ? 'page' : undefined}
                  aria-label={`Página ${p}`}
                  onClick={() => onPageChange(p)}
                >
                  {p}
                </button>
              )
            )}

            <button
              type="button"
              className="sec pagination-btn"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              aria-label="Página siguiente"
            >
              Siguiente ›
            </button>
          </div>
        )}
      </div>
    </nav>
  );
};

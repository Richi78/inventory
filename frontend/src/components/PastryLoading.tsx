import React from 'react';

interface PastryLoadingProps {
  message?: string;
  subtitle?: string;
  variant?: 'block' | 'inline';
  size?: number;
}

/** Mini dona glaseada giratoria para estados de carga dentro de botones y chips. */
const PastrySpinnerIcon: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg
    className="pastry-donut-spin"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
    {/* Base de masa */}
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3.2" strokeOpacity="0.28" />
    {/* Glaseado parcial giratorio */}
    <path
      d="M12 3a9 9 0 0 1 8.485 6"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
    />
    {/* Chispas de repostería */}
    <circle cx="12" cy="3" r="1.1" fill="currentColor" />
    <circle cx="17.5" cy="5.5" r="1" fill="currentColor" />
    {/* Centro de la dona */}
    <circle cx="12" cy="12" r="3" stroke="currentColor" strokeWidth="1.4" strokeOpacity="0.45" />
  </svg>
);

/** Ícono ilustrativo de cupcake recién horneado para estados de carga de sección. */
const CupcakeBakerIcon: React.FC = () => (
  <svg
    className="pastry-cupcake-icon"
    width="56"
    height="56"
    viewBox="0 0 64 64"
    fill="none"
    aria-hidden="true"
  >
    {/* Vapor tibio del horno */}
    <path
      className="pastry-steam pastry-steam-1"
      d="M23 14c0-3 2.5-4.5 2.5-7.5"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      className="pastry-steam pastry-steam-2"
      d="M32 12c0-3.2 2.5-4.8 2.5-8"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      className="pastry-steam pastry-steam-3"
      d="M41 14c0-3 2.5-4.5 2.5-7.5"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    />

    {/* Cereza / detalle superior */}
    <circle cx="32" cy="17" r="3.8" fill="var(--rf)" />
    <path d="M32 13.5c1.5-2.5 4-3.2 5.5-2.5" stroke="var(--ac)" strokeWidth="2" strokeLinecap="round" />

    {/* Betún esponjoso */}
    <path
      d="M17 34c-2.5 0-4.2-2-4-4.5.2-2.6 2.5-4.2 5-4.2.5-4.5 4.4-7.8 9-7.8 1.8 0 3.5.5 5 1.4 1.5-.9 3.2-1.4 5-1.4 4.6 0 8.5 3.3 9 7.8 2.5 0 4.8 1.6 5 4.2.2 2.5-1.5 4.5-4 4.5H17Z"
      fill="var(--ac-soft)"
      stroke="var(--ac)"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />

    {/* Chispas sobre el betún */}
    <path d="M24 26l2.5 1.5" stroke="var(--af)" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M38 25l-2 2" stroke="var(--rf)" strokeWidth="2.2" strokeLinecap="round" />
    <circle cx="32" cy="29" r="1.4" fill="var(--ac)" />

    {/* Capacillo / molde */}
    <path
      d="M18 34h28l-3.6 18.5a2.5 2.5 0 0 1-2.45 2H24.05a2.5 2.5 0 0 1-2.45-2L18 34Z"
      fill="var(--amber-bg)"
      stroke="var(--amber-fg)"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    <path d="M26 35l1.5 18.5" stroke="var(--amber-fg)" strokeWidth="1.8" strokeOpacity="0.45" strokeLinecap="round" />
    <path d="M32 35v18.5" stroke="var(--amber-fg)" strokeWidth="1.8" strokeOpacity="0.45" strokeLinecap="round" />
    <path d="M38 35l-1.5 18.5" stroke="var(--amber-fg)" strokeWidth="1.8" strokeOpacity="0.45" strokeLinecap="round" />
  </svg>
);

export const PastryLoading: React.FC<PastryLoadingProps> = ({
  message = 'Preparando datos del taller...',
  subtitle,
  variant = 'block',
  size = 16
}) => {
  if (variant === 'inline') {
    return (
      <span className="pastry-loading-inline" role="status" aria-live="polite">
        <PastrySpinnerIcon size={size} />
        {message && <span>{message}</span>}
      </span>
    );
  }

  return (
    <div className="pastry-loading-card" role="status" aria-live="polite" aria-busy="true">
      <div className="pastry-loading-visual">
        <CupcakeBakerIcon />
      </div>
      <p className="pastry-loading-title">{message}</p>
      {subtitle && <p className="m pastry-loading-subtitle">{subtitle}</p>}
      <div className="pastry-loading-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
};

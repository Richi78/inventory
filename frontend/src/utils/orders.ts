/**
 * Utilidades compartidas de formato para vistas de producción y orden del día.
 */

export function toUTCDateStr(d: Date = new Date()): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDateHeading(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dateObj = new Date(Date.UTC(y, m - 1, d));
  const formatted = dateObj.toLocaleDateString('es-BO', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatUTCTime(isoStr: string): string {
  const dateObj = new Date(isoStr);
  if (Number.isNaN(dateObj.getTime())) return '';
  return `${dateObj.toLocaleTimeString('es-BO', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC'
  })} UTC`;
}

export function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatRecipeFraction(count: number): string {
  if (count === 0.25) return '¼ receta';
  if (count === 0.5) return '½ receta';
  if (count === 0.75) return '¾ receta';
  if (count === 1) return '1 receta';
  if (count === 1.5) return '1½ recetas';
  return `${count.toLocaleString('es-BO')} recetas`;
}

export function getOutcomeBadgeClass(outcome: string): string {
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

export function getOutcomeEmoji(outcome: string): string {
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

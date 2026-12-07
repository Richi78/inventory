/**
 * Utilidades compartidas de formato para vistas de producción y orden del día.
 */

export function toLocalDateStr(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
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

export function formatLocalTime(isoStr: string): string {
  const dateObj = new Date(isoStr);
  if (Number.isNaN(dateObj.getTime())) return '';
  return dateObj.toLocaleTimeString('es-BO', {
    hour: '2-digit',
    minute: '2-digit'
  });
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

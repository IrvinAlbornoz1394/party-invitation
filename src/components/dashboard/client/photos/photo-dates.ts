import { formatLongDate } from '../../format';

/** «AAAA-MM-DD» (ya en la hora del evento) como «viernes, 25 de diciembre de 2026». */
export function longDay(isoDate: string): string {
  return formatLongDate(new Date(`${isoDate}T12:00:00Z`), 'UTC');
}

/** «AAAA-MM-DD» como «jueves 17 de diciembre», para mensajes cortos. */
export function shortDay(isoDate: string): string {
  return new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
    .format(new Date(`${isoDate}T12:00:00Z`))
    .replace(',', '');
}

/** «AAAA-MM-DD» como «17 dic», para la línea de tiempo. */
export function tinyDay(isoDate: string): { readonly day: string; readonly month: string } {
  const date = new Date(`${isoDate}T12:00:00Z`);
  return {
    day: String(date.getUTCDate()),
    month: new Intl.DateTimeFormat('es-MX', { month: 'short', timeZone: 'UTC' }).format(date).replace('.', ''),
  };
}

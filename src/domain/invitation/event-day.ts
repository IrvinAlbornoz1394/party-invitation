/**
 * En qué punto está el evento respecto a **su día**: antes, hoy o ya pasó.
 *
 * Es el día de calendario en la hora local del evento, no el instante. Una boda a las siete de la
 * tarde ya está «hoy» desde la medianoche de ese día en Mérida: la mañana de la fiesta nadie
 * debería poder confirmar todavía, ni la invitación seguir contando horas como si nada.
 *
 * Lo que decide:
 *
 * - **`today` y `after` cierran las confirmaciones**, en la invitación y en el servidor. El día del
 *   evento la lista ya está cerrada con el salón; una respuesta que llega esa mañana solo descuadra.
 * - La invitación avisa que **hoy se celebra** o que **ya se celebró**, en lugar de una cuenta
 *   regresiva en ceros.
 *
 * Recibe el instante tal como lo sirve la invitación —«2026-10-17T19:00:00-06:00», ver
 * `zonedIsoInstant`— y saca de la misma cadena la fecha del evento y su desfase. Así no hace falta
 * el nombre del huso ni `Intl`, y da lo mismo en el servidor que en el teléfono del invitado.
 *
 * `now` se recibe por la misma razón que en `countdown.ts`: quien llama decide cuándo mira el
 * reloj, y la función se puede probar sin esperar a que llegue ningún día.
 */
export type EventDayPhase = 'before' | 'today' | 'after';

const ZONED_ISO = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

export function eventDayPhase(isoInstant: string | null, now: Date): EventDayPhase {
  /* Sin fecha (por definir) o con una cadena que no se entiende, la invitación sigue abierta:
     cerrar las confirmaciones por un dato mal leído sería peor que dejarlas abiertas un día más. */
  const match = isoInstant ? ZONED_ISO.exec(isoInstant.trim()) : null;

  if (!match) return 'before';

  const [, eventDate, offset] = match;
  const offsetMinutes = offset === 'Z' ? 0 : offsetToMinutes(offset);
  /* La hora de reloj del evento ahora mismo: el instante corrido por el desfase y leído en UTC. */
  const today = new Date(now.getTime() + offsetMinutes * 60_000).toISOString().slice(0, 10);

  if (today < eventDate) return 'before';

  return today === eventDate ? 'today' : 'after';
}

/** Si las confirmaciones siguen abiertas: solo antes del día del evento. */
export function acceptsReplies(phase: EventDayPhase): boolean {
  return phase === 'before';
}

function offsetToMinutes(offset: string): number {
  const sign = offset.startsWith('-') ? -1 : 1;
  const [hours, minutes] = offset.slice(1).split(':').map(Number);

  return sign * (hours * 60 + minutes);
}

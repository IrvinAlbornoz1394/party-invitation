import type { EventDayPhase } from '@/domain/invitation/event-day';

/**
 * La franja de arriba de la invitación el día del evento y después.
 *
 * No todas las plantillas traen cuenta regresiva, y la confirmación puede quedar al final: esta
 * franja es lo que garantiza que quien abre la invitación ese día sepa de entrada que **hoy se
 * celebra** (o que ya se celebró y las confirmaciones cerraron), sea cual sea el diseño. En los
 * colores del tema, para que se lea como parte de la invitación.
 *
 * La pinta el servidor, con la hora del evento (ver `domain/invitation/event-day.ts`).
 */
export function EventDayRibbon({ phase }: { readonly phase: EventDayPhase }) {
  if (phase === 'before') return null;

  return (
    <p
      role="status"
      className="m-0 bg-inv-primary px-5 py-2.5 text-center font-inv-body text-[12.5px] tracking-[0.18em] text-inv-on-primary uppercase"
    >
      {phase === 'today' ? '¡Hoy es el gran día! · Te esperamos' : 'Ya lo celebramos · Gracias por acompañarnos'}
    </p>
  );
}

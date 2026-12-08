import { z } from 'zod';

/**
 * Los avisos a quienes llevan un evento: un push cuando una familia responde y, cada semana, la
 * cuenta por push y por correo.
 *
 * Quién los recibe lo decide la base de datos (`app.event_recipient_user_ids`): toda cuenta activa
 * con acceso al evento. Aquí solo están las formas que cruzan entre capas.
 */

/** Lo que pinta el sistema operativo: título, texto y adónde lleva al tocarlo. */
export interface PushMessage {
  readonly title: string;
  readonly body: string;
  /** Ruta del panel, relativa al sitio. */
  readonly url: string;
  /** Avisos con la misma etiqueta se reemplazan en vez de apilarse. */
  readonly tag: string;
}

/**
 * Manda un push a todas las suscripciones de quienes llevan el evento. Devuelve cuántos salieron.
 *
 * Nunca lanza: la respuesta de la familia ya está guardada y un aviso que no sale no puede
 * deshacerla ni enseñarle un error a quien solo quería confirmar.
 */
export interface EventPushSender {
  sendToEvent(eventId: string, message: PushMessage): Promise<number>;
}

/**
 * Los servicios de push de los navegadores: Chrome/Android, Firefox, Safari/iOS y Edge. El servidor
 * hace un POST al `endpoint` en cada aviso, así que solo se aceptan estos: cualquier otra URL
 * convertiría el servidor en un mensajero hacia direcciones que eligió quien se suscribió.
 */
const PUSH_SERVICE_HOSTS = [
  'fcm.googleapis.com',
  'android.googleapis.com',
  'push.services.mozilla.com',
  'push.apple.com',
  'notify.windows.com',
] as const;

export function isPushServiceEndpoint(endpoint: string): boolean {
  try {
    const { protocol, hostname } = new URL(endpoint);
    return (
      protocol === 'https:' &&
      PUSH_SERVICE_HOSTS.some((host) => hostname === host || hostname.endsWith(`.${host}`))
    );
  } catch {
    return false;
  }
}

/** La suscripción tal como la entrega el navegador (`PushSubscription.toJSON()`). */
export const pushSubscriptionSchema = z.object({
  endpoint: z.url().max(2048).refine(isPushServiceEndpoint, 'Servicio de push desconocido.'),
  keys: z.object({
    p256dh: z.string().min(1).max(200),
    auth: z.string().min(1).max(100),
  }),
});

export type PushSubscriptionInput = z.output<typeof pushSubscriptionSchema>;

export interface PushSubscriptionRepository {
  save(userId: string, subscription: PushSubscriptionInput, userAgent: string | null): Promise<void>;
  remove(userId: string, endpoint: string): Promise<void>;
}

/** Lo que pasó al responder una familia, para redactar el aviso. */
export interface RsvpReplyNotice {
  readonly eventId: string;
  readonly eventTitle: string;
  readonly family: string;
  readonly attending: boolean;
  readonly attendees: number;
  /** Los lugares que tiene apartados la familia. */
  readonly seats: number;
}

/** La cuenta de la semana de un evento. */
export interface RsvpWeeklySummary {
  readonly eventId: string;
  readonly eventTitle: string;
  /** Personas confirmadas. */
  readonly attendees: number;
  readonly declinedFamilies: number;
  readonly pendingFamilies: number;
}

export interface EventAlertDirectory {
  listWeeklySummaries(): Promise<readonly RsvpWeeklySummary[]>;
  listNoticeEmails(eventId: string): Promise<readonly string[]>;
}

/** El correo del resumen semanal. Nunca lanza; devuelve si salió. */
export interface WeeklySummaryMailer {
  sendWeeklySummary(to: readonly string[], summary: RsvpWeeklySummary, panelUrl: string): Promise<boolean>;
}

/** «Familia Montes confirmó: van 4 de 4» / «Tía Lupe y Beto no podrán ir». */
export function rsvpReplyMessage(notice: RsvpReplyNotice): PushMessage {
  const body = notice.attending
    ? `${notice.family} confirmó: ${notice.attendees === 1 ? 'va 1' : `van ${notice.attendees}`} de ${notice.seats}`
    : `${notice.family} ${notice.seats === 1 ? 'no podrá ir' : 'no podrán ir'}`;

  return {
    title: notice.eventTitle,
    body,
    url: confirmationsPath(notice.eventId),
    tag: `rsvp-${notice.eventId}`,
  };
}

/** «87 confirmados, 6 no asistirán y 12 faltan por responder». */
export function weeklySummaryLine(summary: RsvpWeeklySummary): string {
  const people = summary.attendees === 1 ? '1 confirmado' : `${summary.attendees} confirmados`;
  const declined =
    summary.declinedFamilies === 1 ? '1 familia no asistirá' : `${summary.declinedFamilies} familias no asistirán`;
  const pending = summary.pendingFamilies === 1 ? '1 falta por responder' : `${summary.pendingFamilies} faltan por responder`;

  return `${people}, ${declined} y ${pending}`;
}

export function weeklySummaryMessage(summary: RsvpWeeklySummary): PushMessage {
  return {
    title: `Tu semana · ${summary.eventTitle}`,
    body: weeklySummaryLine(summary),
    url: confirmationsPath(summary.eventId),
    tag: `summary-${summary.eventId}`,
  };
}

export function confirmationsPath(eventId: string): string {
  return `/panel/eventos/${eventId}/confirmaciones`;
}

/**
 * The plan feature that turns on RSVP notices for an event. Push and summaries only exist where
 * replies are stored online, which is what `rsvp` grants (Premium today). The SQL recipient rule
 * (`app.event_recipient_user_ids`) checks the same key.
 */
export const PUSH_NOTICES_FEATURE = 'rsvp';

import { z } from 'zod';
import { WHATSAPP_NUMBER_HINT, normalizeWhatsappNumber } from '../events/whatsapp-number';

/**
 * Una familia invitada: la unidad con la que se invita y con la que se confirma.
 *
 * Es lo que vende la gestión de Premium. Cada familia recibe **su propio enlace** —el mismo
 * formato `/<slug>/<código>` que el general, con el código de la familia— y desde él responde
 * por todos los suyos: si van, cuántos, y si no, por qué. El enlace general de la invitación
 * sigue funcionando para verla, pero no registra respuestas: confirma por WhatsApp, como en los
 * planes sin gestión. Así ninguna respuesta guardada llega sin saber de quién es.
 *
 * ## Lugares y no adultos y niños
 *
 * El esquema separa `max_adults` y `max_children`, y aquí se trabaja con **un solo número**: los
 * lugares apartados. Es lo que se le pregunta al organizador —«¿cuántos son?»— y lo que se le
 * pregunta a la familia —«¿cuántos van?»—. Se guarda en `max_adults` con `max_children` a cero,
 * y la respuesta en `adults_count`; el día que haga falta distinguir, las columnas ya están.
 */

/** El tope de lugares por familia. Más que esto ya no es una familia, es un salón. */
export const MAX_GROUP_SEATS = 30;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value.length === 0 ? null : value))
    .nullable();

/** Lo que el organizador captura de una familia. */
export const guestGroupDraftSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Escribe cómo se llama esta familia o invitado.')
    .max(120, 'El nombre es demasiado largo.'),
  seats: z.coerce
    .number({ error: 'Indica cuántos lugares tiene apartados.' })
    .int('Los lugares van en número entero.')
    .min(1, 'Cada invitación aparta al menos un lugar.')
    .max(MAX_GROUP_SEATS, `Como máximo ${MAX_GROUP_SEATS} lugares por invitación.`),
  /* El WhatsApp de la familia. **Obligatorio**: es por donde se le manda su invitación, y una
     familia sin número es una invitación que nadie va a recibir. */
  phone: z
    .string()
    .trim()
    .min(1, 'Agrega el WhatsApp de la familia: es por donde le mandas su invitación.')
    .max(40, WHATSAPP_NUMBER_HINT)
    .transform((value) => normalizeWhatsappNumber(value) ?? '')
    .refine((value) => value !== '', WHATSAPP_NUMBER_HINT),
  notes: optionalText(500),
});

export type GuestGroupDraft = z.output<typeof guestGroupDraftSchema>;

/** Lo que una familia respondió por última vez. */
export interface GuestGroupReply {
  readonly status: 'confirmed' | 'declined';
  /** Cuántos van. Cero cuando no van. */
  readonly attendees: number;
  /** El motivo que dejaron al no poder ir. Opcional, y solo existe al declinar. */
  readonly message: string | null;
  readonly respondedAt: Date;
}

export interface GuestGroup {
  readonly id: string;
  readonly name: string;
  readonly inviteCode: string;
  readonly seats: number;
  /** `null` solo en familias dadas de alta cuando el número era opcional. */
  readonly phone: string | null;
  readonly notes: string | null;
  /** Cuándo se le mandó su enlace. `null`: todavía no se le envía. */
  readonly sentAt: Date | null;
  /** Cuándo se le recordó subir sus fotos, pasado el evento. `null`: todavía no. */
  readonly photoReminderSentAt: Date | null;
  /** La respuesta vigente: la última. `null` mientras no responda. */
  readonly reply: GuestGroupReply | null;
}

/** La lista de invitados de un evento, con lo necesario para componer sus enlaces. */
export interface GuestList {
  readonly eventId: string;
  /** El título interno del panel. Solo lo lee el organizador: nunca va en lo que recibe una familia. */
  readonly eventTitle: string;
  /** A quién se celebra, como lo nombra la invitación: «María y José». Es lo que lee el invitado. */
  readonly celebrant: string;
  readonly eventSlug: string;
  readonly eventStatus: string;
  /** El mensaje de WhatsApp elegido para este evento. `null`: el sugerido. */
  readonly inviteMessage: string | null;
  /** El recordatorio de fotos. `null`: el plan del evento no incluye las fotos de invitados. */
  readonly photoReminder: PhotoReminder | null;
  readonly groups: readonly GuestGroup[];
}

/**
 * En qué momento está el recordatorio de fotos:
 *
 * - `upcoming`: el día del evento no ha pasado (o no hay fecha). Todavía no se ofrece: recordar
 *   unas fotos que nadie ha tomado no tiene sentido.
 * - `open`: desde el día siguiente al evento y mientras la página de fotos siga recibiendo.
 * - `closed`: la página de fotos ya cerró; el enlace no serviría de nada.
 */
export type PhotoReminderPhase = 'upcoming' | 'open' | 'closed';

/** Lo que hace falta para recordarle a cada familia que suba sus fotos. */
export interface PhotoReminder {
  readonly phase: PhotoReminderPhase;
  /** El código de la página de fotos (el del QR). `null`: el QR está apagado o nunca se generó. */
  readonly photoCode: string | null;
  /** El último día en que la página recibe fotos (AAAA-MM-DD, hora del evento). `null` sin fecha. */
  readonly closesOn: string | null;
}

/** Las cifras que importan para organizar: cuántos vienen y cuántos faltan por responder. */
export interface RsvpSummary {
  readonly families: number;
  readonly seats: number;
  readonly confirmedFamilies: number;
  readonly attendees: number;
  readonly declinedFamilies: number;
  readonly pendingFamilies: number;
  /** Los lugares de las familias que no han respondido: lo que todavía puede llegar. */
  readonly pendingSeats: number;
  /** Las familias a las que todavía no se les manda su invitación. */
  readonly unsentFamilies: number;
}

export function summarizeGuestList(groups: readonly GuestGroup[]): RsvpSummary {
  let seats = 0;
  let confirmedFamilies = 0;
  let attendees = 0;
  let declinedFamilies = 0;
  let pendingFamilies = 0;
  let pendingSeats = 0;
  let unsentFamilies = 0;

  for (const group of groups) {
    seats += group.seats;
    if (group.sentAt === null) unsentFamilies += 1;

    if (group.reply?.status === 'confirmed') {
      confirmedFamilies += 1;
      attendees += group.reply.attendees;
    } else if (group.reply?.status === 'declined') {
      declinedFamilies += 1;
    } else {
      pendingFamilies += 1;
      pendingSeats += group.seats;
    }
  }

  return {
    families: groups.length,
    seats,
    confirmedFamilies,
    attendees,
    declinedFamilies,
    pendingFamilies,
    pendingSeats,
    unsentFamilies,
  };
}

/**
 * El mensaje con el que el organizador le manda a una familia su enlace.
 *
 * Se puede cambiar por evento (`events.guest_invite_message`); sin cambiar, va el sugerido, que
 * vive **aquí** y no en la base: mejorarlo llega a todos los eventos que no lo tocaron.
 *
 * Va en primera persona porque lo manda quien celebra, desde su propio WhatsApp. Nombra a la
 * familia y dice que el enlace es suyo: es lo que hace que respondan desde ese y no desde el
 * general que les reenvió alguien más.
 *
 * Las marcas `{familia}`, `{festejado}` y `{enlace}` se cambian por lo de cada familia al enviar.
 * Si alguien borra `{enlace}`, el enlace se añade al final: un mensaje sin él no sirve de nada.
 */
export const DEFAULT_GUEST_INVITE_MESSAGE =
  '¡Hola, {familia}! Con muchísimo cariño les comparto la invitación a mi celebración. Me haría muy feliz que me acompañaran.\n\nEste enlace es solo para ustedes; ahí mismo pueden confirmar su asistencia:\n{enlace}';

/** El tope del mensaje. Un WhatsApp de invitación que pasa de esto ya nadie lo lee entero. */
export const MAX_GUEST_INVITE_MESSAGE = 1000;

/** Las marcas que se pueden poner en el mensaje, en el orden en que se ofrecen. */
export const GUEST_MESSAGE_TOKENS = [
  { token: '{familia}', label: 'Nombre de la familia' },
  { token: '{festejado}', label: 'Quién celebra' },
  { token: '{enlace}', label: 'Su enlace' },
] as const;

/** Lo que se guarda: vacío o igual al sugerido es `null` (seguir con el sugerido). */
export const guestInviteMessageSchema = z
  .string()
  .max(MAX_GUEST_INVITE_MESSAGE, `El mensaje puede tener hasta ${MAX_GUEST_INVITE_MESSAGE} caracteres.`)
  .transform((value) => value.replace(/\r\n/g, '\n').trim())
  .transform((value) => (value.length === 0 || value === DEFAULT_GUEST_INVITE_MESSAGE ? null : value));

/** El mensaje listo para mandar a una familia. `template` `null` es el sugerido. */
export function guestInviteMessage(
  template: string | null,
  values: { readonly family: string; readonly celebrant: string; readonly url: string },
): string {
  const text = template ?? DEFAULT_GUEST_INVITE_MESSAGE;
  const filled = text
    .replaceAll('{familia}', values.family)
    .replaceAll('{festejado}', values.celebrant)
    .replaceAll('{enlace}', values.url);

  return text.includes('{enlace}') ? filled : `${filled}\n\n${values.url}`;
}

/**
 * El mensaje para compartir el enlace **general** de la invitación (planes sin lista de
 * invitados): sin nombre de familia, porque no se sabe a quién va. En primera persona, como el
 * de las familias: lo manda quien celebra desde su WhatsApp.
 */
export function generalInviteMessage(url: string): string {
  return `¡Hola! Con muchísimo cariño te comparto la invitación a mi celebración. Me haría muy feliz que me acompañaras.\n\nAquí la puedes ver y confirmar tu asistencia:\n${url}`;
}

/**
 * El mensaje con el que se le recuerda a una familia que suba sus fotos, pasado el evento.
 *
 * En primera persona, como la invitación: lo manda quien celebró desde su WhatsApp. El enlace es
 * el de la página de fotos del evento —el mismo del QR de las mesas—, no uno por familia: ahí
 * nadie se identifica. Dice hasta cuándo recibe fotos porque es lo que hace que no lo dejen para
 * después.
 */
export function photoReminderMessage(values: {
  readonly family: string;
  readonly url: string;
  /** El último día para subir, ya escrito («29 de diciembre»). `null`: no se menciona. */
  readonly lastDay: string | null;
}): string {
  const deadline = values.lastDay ? `\n\nPueden subirlas hasta el ${values.lastDay}.` : '';

  return `¡Hola, ${values.family}! Muchas gracias por acompañarme en mi celebración. Me encantaría tener las fotos que tomaron ese día: las pueden subir desde su teléfono en este enlace:\n${values.url}${deadline}`;
}

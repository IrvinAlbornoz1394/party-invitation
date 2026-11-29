import { canAdministerPlatform, type ClientActor } from '@/domain/auth/actor';
import type { PlatformCredentials } from '@/domain/auth/platform-credentials';
import type { EventNotifier } from '@/domain/events/event-notifier';
import type { EventRepository } from '@/domain/events/event-repository';
import { DEFAULT_EVENT_TIME_ZONE } from '@/domain/events/event-time-zone';
import type { ManageContentLink } from './manage-content-link';

/**
 * Después de enviar, la edición se cierra; volver a cambiar algo es una conversación con la
 * plataforma. Estos dos casos de uso son sus dos lados.
 */

export type RequestChangesResult =
  | { readonly outcome: 'requested'; readonly notified: boolean }
  /** Todavía está en borrador: puede cambiarlo él mismo, no hay nada que pedir. */
  | { readonly outcome: 'not-needed' }
  | { readonly outcome: 'not-found' };

/**
 * El cliente pide poder cambiar algo. Queda anotado en el evento —el admin lo ve en la lista— y se
 * avisa por correo a la plataforma. Como el aviso de envío, el correo no puede tumbar la petición:
 * si falla, la petición ya está guardada y se ve en el admin.
 */
export class RequestContentChanges {
  constructor(
    private readonly events: EventRepository,
    private readonly notifier: EventNotifier,
    private readonly siteUrl: string,
  ) {}

  async execute(actor: ClientActor, eventId: string, note: string | null): Promise<RequestChangesResult> {
    const event = await this.events.findForClient(actor, eventId);

    if (event === null) return { outcome: 'not-found' };
    if (event.status === 'draft') return { outcome: 'not-needed' };

    const trimmed = note?.trim().slice(0, 1000) || null;
    const saved = await this.events.requestChanges(actor, eventId, trimmed);

    if (!saved) return { outcome: 'not-needed' };

    const notified = await this.notifier.notifyChangesRequested({
      to: await this.events.listPlatformNoticeEmails(),
      clientName: actor.name ?? actor.email,
      eventTitle: event.title,
      note: trimmed,
      reviewUrl: `${this.siteUrl}/admin/eventos/${eventId}/contenido`,
    });

    return { outcome: 'requested', notified };
  }
}

/** La plataforma le devuelve la edición al cliente. Ver `EventRepository.reopenForClient`. */
export class ReopenContentForClient {
  constructor(private readonly events: EventRepository) {}

  async execute(
    credentials: PlatformCredentials,
    clientId: string,
    eventId: string,
  ): Promise<'reopened' | 'forbidden' | 'not-found'> {
    if (!canAdministerPlatform(credentials.actor)) return 'forbidden';

    return (await this.events.reopenForClient(credentials, clientId, eventId)) ? 'reopened' : 'not-found';
  }
}

export type RequestCorrectionsResult =
  | {
      readonly outcome: 'requested';
      readonly url: string;
      readonly expiresAt: Date;
      /** A quién se le escribió, o `null` si el cliente no tiene correo. */
      readonly emailTo: string | null;
      /** Si el correo salió de verdad (sin proveedor configurado, va a la consola y es `false`). */
      readonly emailed: boolean;
    }
  | { readonly outcome: 'invalid'; readonly message: string }
  /** No está en revisión ni publicado: no hay nada que devolverle. */
  | { readonly outcome: 'not-reviewable' }
  | { readonly outcome: 'forbidden' };

/** El tope de las observaciones: lo que cabe leer con calma en un correo. */
export const CORRECTION_NOTES_MAX = 2000;

/**
 * La plataforma revisa lo que envió el cliente y le pide correcciones.
 *
 * En un solo paso: guarda las observaciones en el evento, le devuelve el formulario (con lo que ya
 * había guardado), emite su enlace nuevo —el anterior ya se usó al enviar— y le manda el correo con
 * las observaciones y el enlace. Devuelve el enlace para que el admin también pueda pegarlo en
 * WhatsApp. Como en los otros avisos, un correo que falla no deshace la petición.
 */
export class RequestCorrections {
  constructor(
    private readonly events: EventRepository,
    private readonly links: ManageContentLink,
    private readonly notifier: EventNotifier,
  ) {}

  async execute(
    credentials: PlatformCredentials,
    clientId: string,
    eventId: string,
    eventTitle: string,
    rawNotes: string,
  ): Promise<RequestCorrectionsResult> {
    if (!canAdministerPlatform(credentials.actor)) return { outcome: 'forbidden' };

    const notes = rawNotes.trim();
    if (notes.length === 0) {
      return { outcome: 'invalid', message: 'Escribe qué tiene que corregir el cliente.' };
    }
    if (notes.length > CORRECTION_NOTES_MAX) {
      return { outcome: 'invalid', message: `Las observaciones no pueden pasar de ${CORRECTION_NOTES_MAX} caracteres.` };
    }

    const reopened = await this.events.requestCorrections(credentials, clientId, eventId, notes);
    if (!reopened) return { outcome: 'not-reviewable' };

    const link = await this.links.generate(credentials, clientId, eventId);
    if (link.outcome !== 'active') return { outcome: 'forbidden' };

    const contact = await this.events.findClientContact(credentials, clientId);
    const emailed = contact?.email
      ? await this.notifier.notifyCorrectionsRequested({
          to: { email: contact.email, phone: contact.phone },
          clientName: contact.name,
          eventTitle,
          notes,
          contentUrl: link.url,
          expiresLabel: new Intl.DateTimeFormat('es-MX', {
            dateStyle: 'long',
            timeZone: DEFAULT_EVENT_TIME_ZONE,
          }).format(link.expiresAt),
        })
      : false;

    return {
      outcome: 'requested',
      url: link.url,
      expiresAt: link.expiresAt,
      emailTo: contact?.email ?? null,
      emailed,
    };
  }
}

'use server';

import { revalidatePath } from 'next/cache';
import {
  findEventForPlatform,
  manageContentLink,
  reopenContentForClient,
  requestCorrections,
} from '@/infrastructure/container';
import { requirePlatformCredentials } from '@/lib/auth/current-session';

/**
 * El enlace del cliente y la reapertura, desde cualquier pantalla del admin.
 *
 * Viven aparte de las acciones de la ficha de contenido porque se llaman desde tres sitios —la
 * ficha del cliente, la lista de eventos y la ficha de contenido— y no pertenecen a ninguno. El
 * `clientId` se resuelve en el servidor a partir del evento, como en el resto del admin: del
 * navegador solo llega el identificador del evento.
 */

/** Lo que pinta el modal. Fechas como ISO: cruzan la frontera de la acción como texto. */
export type ContentLinkView =
  | { readonly status: 'active'; readonly url: string; readonly expiresAt: string; readonly openedAt: string | null }
  | { readonly status: 'none' }
  /**
   * El cliente ya envió (`submitted`) o la invitación está publicada (`published`): el formulario
   * está cerrado y no hay enlace que compartir hasta habilitar la edición de nuevo.
   */
  | {
      readonly status: 'locked';
      readonly reason: 'submitted' | 'published';
      readonly changeRequestedAt: string | null;
      readonly changeRequestNote: string | null;
    }
  | { readonly status: 'error'; readonly message: string };

/**
 * El enlace que hay que compartir **ahora**, sin que el admin elija: el vigente si lo hay; si
 * venció (o nunca hubo), uno nuevo en ese momento. Si el formulario está cerrado, lo dice en vez
 * de emitir un enlace que el cliente no podría usar.
 */
export async function shareContentLinkAction(eventId: string): Promise<ContentLinkView> {
  const credentials = await requirePlatformCredentials();
  const event = await findEventForPlatform.execute(credentials, eventId);

  if (event === null) return { status: 'error', message: 'Este evento ya no está disponible.' };

  if (event.status !== 'draft') {
    return {
      status: 'locked',
      reason: event.status === 'review' ? 'submitted' : 'published',
      changeRequestedAt: event.clientProgress.changeRequestedAt?.toISOString() ?? null,
      changeRequestNote: event.clientProgress.changeRequestNote,
    };
  }

  const current = await manageContentLink.current(credentials, event.clientId, eventId);
  if (current.outcome !== 'none') return toView(current);

  return issue(credentials, event.clientId, eventId);
}

/** Genera uno nuevo aunque haya vigente: para cuando el anterior se mandó a quien no era. */
export async function generateContentLinkAction(eventId: string): Promise<ContentLinkView> {
  const credentials = await requirePlatformCredentials();
  const event = await findEventForPlatform.execute(credentials, eventId);

  if (event === null) return { status: 'error', message: 'Este evento ya no está disponible.' };

  return issue(credentials, event.clientId, eventId);
}

/**
 * Le devuelve el formulario al cliente y emite su enlace nuevo, en un solo paso: es lo que se
 * hace cuando pide correcciones después de enviar o de publicar. El enlace anterior ya se usó.
 */
export async function reopenAndShareAction(eventId: string): Promise<ContentLinkView> {
  const credentials = await requirePlatformCredentials();
  const event = await findEventForPlatform.execute(credentials, eventId);

  if (event === null) return { status: 'error', message: 'Este evento ya no está disponible.' };

  const reopened = await reopenContentForClient.execute(credentials, event.clientId, eventId);
  if (reopened !== 'reopened') return { status: 'error', message: 'No se pudo habilitar la edición.' };

  return issue(credentials, event.clientId, eventId);
}

async function issue(
  credentials: Awaited<ReturnType<typeof requirePlatformCredentials>>,
  clientId: string,
  eventId: string,
): Promise<ContentLinkView> {
  const result = await manageContentLink.generate(credentials, clientId, eventId);

  revalidatePath(`/admin/clientes/${clientId}`);
  revalidatePath('/admin/eventos');
  revalidatePath(`/admin/eventos/${eventId}/contenido`);

  return result.outcome === 'none'
    ? { status: 'error', message: 'No se pudo generar el enlace.' }
    : toView(result);
}

/** Devuelve la edición al cliente: el evento vuelve a borrador y su enlace vuelve a abrir. */
export async function reopenForClientAction(eventId: string): Promise<{ readonly ok: boolean; readonly message: string }> {
  const credentials = await requirePlatformCredentials();
  const event = await findEventForPlatform.execute(credentials, eventId);

  if (event === null) return { ok: false, message: 'Este evento ya no está disponible.' };

  const result = await reopenContentForClient.execute(credentials, event.clientId, eventId);

  revalidatePath(`/admin/clientes/${event.clientId}`);
  revalidatePath('/admin/eventos');
  revalidatePath(`/admin/eventos/${eventId}/contenido`);

  return result === 'reopened'
    ? {
        ok: true,
        message:
          'Listo: el cliente ya puede editar de nuevo. Compártele su enlace nuevo desde «Enlace para el cliente».',
      }
    : { ok: false, message: 'No se pudo habilitar la edición.' };
}

/** Lo que pinta la confirmación de «Solicitar correcciones». */
export type CorrectionsResult =
  | {
      readonly status: 'sent';
      readonly url: string;
      readonly expiresAt: string;
      readonly emailTo: string | null;
      readonly emailed: boolean;
    }
  | { readonly status: 'error'; readonly message: string };

/**
 * Al revisar lo que envió el cliente: le pide correcciones con observaciones. Le devuelve el
 * formulario, genera su enlace nuevo y le manda el correo. Ver `RequestCorrections`.
 */
export async function requestCorrectionsAction(eventId: string, notes: string): Promise<CorrectionsResult> {
  const credentials = await requirePlatformCredentials();
  const event = await findEventForPlatform.execute(credentials, eventId);

  if (event === null) return { status: 'error', message: 'Este evento ya no está disponible.' };

  const result = await requestCorrections.execute(credentials, event.clientId, eventId, event.title, notes);

  revalidatePath(`/admin/clientes/${event.clientId}`);
  revalidatePath('/admin/eventos');
  revalidatePath(`/admin/eventos/${eventId}/contenido`);

  switch (result.outcome) {
    case 'requested':
      return {
        status: 'sent',
        url: result.url,
        expiresAt: result.expiresAt.toISOString(),
        emailTo: result.emailTo,
        emailed: result.emailed,
      };
    case 'invalid':
      return { status: 'error', message: result.message };
    case 'not-reviewable':
      return { status: 'error', message: 'El evento ya no está en revisión: recarga la página.' };
    case 'forbidden':
      return { status: 'error', message: 'No tienes permiso para esto.' };
  }
}

function toView(
  state: Awaited<ReturnType<typeof manageContentLink.current>>,
): ContentLinkView {
  switch (state.outcome) {
    case 'active':
      return {
        status: 'active',
        url: state.url,
        expiresAt: state.expiresAt.toISOString(),
        openedAt: state.openedAt?.toISOString() ?? null,
      };
    case 'none':
      return { status: 'none' };
    case 'forbidden':
      return { status: 'error', message: 'No tienes permiso para esto.' };
  }
}

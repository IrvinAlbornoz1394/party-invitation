'use server';

import { siteUrl } from '@/components/dashboard/site-url';
import { guestPhotosUrl } from '@/domain/photos/guest-photo';
import { findEventForPlatform, manageGuestPhotoQrForPlatform } from '@/infrastructure/container';
import { requirePlatformCredentials } from '@/lib/auth/current-session';

/**
 * El QR de las mesas desde el admin: desde la lista de eventos y desde el editor de contenido.
 *
 * Como el resto del admin, del navegador solo llega el evento; el cliente se resuelve aquí. Es el
 * mismo código que ve el anfitrión en su panel: generarlo aquí no crea un segundo QR.
 */
export type PhotoQrView =
  | {
      readonly status: 'ok';
      readonly url: string;
      readonly slug: string;
      readonly title: string;
      readonly celebrantName: string;
      readonly closesOn: string | null;
      readonly uploadsClosed: boolean;
    }
  | { readonly status: 'error'; readonly message: string };

export async function photoQrAction(eventId: string, mode: 'ensure' | 'renew'): Promise<PhotoQrView> {
  const credentials = await requirePlatformCredentials();
  const event = await findEventForPlatform.execute(credentials, eventId);

  if (event === null) return { status: 'error', message: 'Este evento ya no está disponible.' };

  const result = await manageGuestPhotoQrForPlatform.execute(credentials, event.clientId, eventId, mode);

  switch (result.outcome) {
    case 'ok':
      return {
        status: 'ok',
        url: guestPhotosUrl(siteUrl(), result.slug, result.code),
        slug: result.slug,
        title: result.title,
        celebrantName: result.celebrantName,
        closesOn: result.closesOn,
        uploadsClosed: result.uploadsClosed,
      };
    case 'not-published':
      return { status: 'error', message: 'El QR se genera cuando la invitación está publicada.' };
    case 'no-plan':
      return {
        status: 'error',
        message: `El plan de este evento (${event.planKey}) no incluye fotos de invitados.`,
      };
    case 'not-found':
      return { status: 'error', message: 'Este evento ya no está disponible.' };
  }
}

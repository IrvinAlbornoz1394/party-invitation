'use server';

import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import type { ActionState } from '@/app/action-state';
import type { GalleryOpenMode } from '@/domain/photos/guest-photo';
import {
  deleteGuestPhotos,
  publishGuestPhotos,
  setGuestGalleryCode,
  setGuestGalleryMode,
  setGuestPhotoCode,
} from '@/infrastructure/container';
import { requireEventAccess } from '@/lib/auth/current-session';

/**
 * Generar el QR (el primero, o uno nuevo que deja sin efecto el impreso) o apagarlo.
 *
 * Empieza por `requireEventAccess()` aunque la pantalla ya lo haga: una Server Action se puede
 * invocar sin pasar por ella. El visor no puede (`scope === null`); el plan lo mira el caso de uso.
 */
export async function setGuestPhotoCodeAction(
  eventId: string,
  action: 'generate' | 'disable',
): Promise<ActionState> {
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  const result = await setGuestPhotoCode.execute(scope, eventId, action);

  if (result === false) notFound();

  revalidatePath(`/panel/eventos/${eventId}/fotos`, 'layout');

  return {
    status: 'success',
    message: action === 'generate' ? 'Listo: tu QR está activo.' : 'Apagamos el QR: ya no recibe fotos.',
  };
}

function photos(count: number) {
  return count === 1 ? '1 foto' : `${count} fotos`;
}

export async function deleteGuestPhotosAction(eventId: string, photoIds: string[]): Promise<ActionState> {
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  const removed = await deleteGuestPhotos.execute(scope, eventId, photoIds);

  if (removed === false) notFound();

  revalidatePath(`/panel/eventos/${eventId}/fotos`, 'layout');

  return { status: 'success', message: removed === 1 ? 'Borramos la foto.' : `Borramos ${photos(removed)}.` };
}

/** Publicar (pasan al álbum) o regresar a revisión (dejan de verse en el álbum). */
export async function publishGuestPhotosAction(
  eventId: string,
  photoIds: string[],
  published: boolean,
): Promise<ActionState> {
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  const changed = await publishGuestPhotos.execute(scope, eventId, photoIds, published);

  if (changed === false) notFound();

  revalidatePath(`/panel/eventos/${eventId}/fotos`, 'layout');

  return {
    status: 'success',
    message: published ? `Agregamos ${photos(changed)} al álbum.` : `Sacamos ${photos(changed)} del álbum: quedan en «Por revisar».`,
  };
}

const MODE_MESSAGES: Record<GalleryOpenMode, string> = {
  auto: 'El álbum se abrirá solo en su fecha.',
  open: 'Listo: el álbum ya está abierto.',
  closed: 'Cerramos el álbum: nadie lo puede ver.',
};

export async function setGuestGalleryModeAction(eventId: string, mode: GalleryOpenMode): Promise<ActionState> {
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  if (!(await setGuestGalleryMode.execute(scope, eventId, mode))) notFound();

  revalidatePath(`/panel/eventos/${eventId}/fotos`, 'layout');

  return { status: 'success', message: MODE_MESSAGES[mode] };
}

/** Cambiar el enlace del álbum: el anterior deja de abrir, por si se mandó a quien no tocaba. */
export async function renewGuestGalleryCodeAction(eventId: string): Promise<ActionState> {
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  if ((await setGuestGalleryCode.execute(scope, eventId)) === false) notFound();

  revalidatePath(`/panel/eventos/${eventId}/fotos`, 'layout');

  return { status: 'success', message: 'Listo: el álbum tiene un enlace nuevo; el anterior ya no abre.' };
}

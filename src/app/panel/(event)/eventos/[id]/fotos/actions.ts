'use server';

import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import type { ActionState } from '@/app/action-state';
import { deleteGuestPhoto, setGuestGalleryCode, setGuestPhotoCode } from '@/infrastructure/container';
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

  revalidatePath(`/panel/eventos/${eventId}/fotos`);

  return {
    status: 'success',
    message: action === 'generate' ? 'Listo: tu QR está activo.' : 'Apagamos el QR: ya no recibe fotos.',
  };
}

export async function deleteGuestPhotoAction(eventId: string, photoId: string): Promise<ActionState> {
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  if (!(await deleteGuestPhoto.execute(scope, eventId, photoId))) notFound();

  revalidatePath(`/panel/eventos/${eventId}/fotos`);

  return { status: 'success', message: 'Quitamos la foto del álbum.' };
}

/**
 * Compartir el álbum animado (crear o cambiar su enlace) o dejar de compartirlo. Cambiar el enlace
 * deja sin efecto el anterior, por si se mandó a quien no tocaba.
 */
export async function setGuestGalleryCodeAction(
  eventId: string,
  action: 'share' | 'stop',
): Promise<ActionState> {
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  const result = await setGuestGalleryCode.execute(scope, eventId, action);

  if (result === false) notFound();

  revalidatePath(`/panel/eventos/${eventId}/fotos`);

  return {
    status: 'success',
    message: action === 'share' ? 'Listo: ya puedes compartir el álbum.' : 'Dejamos de compartir el álbum.',
  };
}

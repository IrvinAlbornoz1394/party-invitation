'use server';

import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import type { ActionState } from '@/app/action-state';
import { deleteGuestPhoto, setGuestPhotoCode } from '@/infrastructure/container';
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

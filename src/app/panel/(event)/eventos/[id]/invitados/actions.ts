'use server';

import { revalidatePath } from 'next/cache';
import { notFound } from 'next/navigation';
import type { ActionState } from '@/app/action-state';
import {
  deleteGuestGroup,
  markInvitationSent,
  markPhotoReminderSent,
  saveGuestGroup,
  saveGuestInviteMessage,
} from '@/infrastructure/container';
import { requireEventAccess } from '@/lib/auth/current-session';

/**
 * Dar de alta o editar una familia.
 *
 * Empieza por `requireEventAccess()` aunque el layout ya lo haga: una Server Action es un
 * endpoint que se puede invocar sin pasar por ninguna pantalla. `scope === null` es el visor,
 * que puede ver la lista y no tocarla. El plan lo comprueba el caso de uso.
 */
export async function saveGuestGroupAction(
  _previous: ActionState,
  formData: FormData,
): Promise<ActionState> {
  const eventId = readText(formData, 'eventId');
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  const groupId = readText(formData, 'groupId') || null;

  const result = await saveGuestGroup.execute(scope, {
    eventId,
    groupId,
    name: readText(formData, 'name'),
    seats: readText(formData, 'seats'),
    phone: readText(formData, 'phone'),
    notes: readText(formData, 'notes'),
  });

  if (result.outcome === 'not-found') notFound();
  if (result.outcome === 'invalid') return { status: 'error', message: result.reason };

  revalidateGuests(eventId);

  return {
    status: 'success',
    message: groupId ? 'Guardamos los cambios.' : 'Listo. Ya puedes mandarle su enlace.',
  };
}

export async function deleteGuestGroupAction(
  eventId: string,
  groupId: string,
): Promise<ActionState> {
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  const deleted = await deleteGuestGroup.execute(scope, eventId, groupId);

  if (!deleted) notFound();

  revalidateGuests(eventId);

  return { status: 'success', message: 'Quitamos la invitación de la lista.' };
}

/**
 * Marcar que a una familia ya se le envió su invitación (o quitar la marca).
 *
 * El botón «Enviar por WhatsApp» la llama al abrir WhatsApp: no hay forma de saber desde la web
 * si el mensaje salió, así que el menú de la fila deja corregirlo a mano.
 */
export async function markInvitationSentAction(
  eventId: string,
  groupId: string,
  sent: boolean,
): Promise<ActionState> {
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  const marked = await markInvitationSent.execute(scope, eventId, groupId, sent);

  if (!marked) notFound();

  revalidatePath(`/panel/eventos/${eventId}/invitados`);

  return {
    status: 'success',
    message: sent ? 'Marcada como enviada.' : 'Marcada como pendiente de enviar.',
  };
}

/**
 * Marcar que a una familia ya se le recordó subir sus fotos (o quitar la marca). Como con la
 * invitación, la llama el botón al abrir WhatsApp y el menú de la fila deja corregirla a mano.
 */
export async function markPhotoReminderSentAction(
  eventId: string,
  groupId: string,
  sent: boolean,
): Promise<ActionState> {
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  const marked = await markPhotoReminderSent.execute(scope, eventId, groupId, sent);

  if (!marked) notFound();

  revalidatePath(`/panel/eventos/${eventId}/invitados`);

  return {
    status: 'success',
    message: sent ? 'Marcada como recordada.' : 'Marcada como pendiente de recordar.',
  };
}

/** Guardar el mensaje de WhatsApp de las invitaciones. Vacío vuelve al sugerido. */
export async function saveGuestInviteMessageAction(eventId: string, message: string): Promise<ActionState> {
  const { scope } = await requireEventAccess(eventId);

  if (scope === null) notFound();

  const result = await saveGuestInviteMessage.execute(scope, eventId, message);

  if (result.outcome === 'not-found') notFound();
  if (result.outcome === 'invalid') return { status: 'error', message: result.reason };

  revalidatePath(`/panel/eventos/${eventId}/invitados`);

  return { status: 'success', message: 'Guardamos tu mensaje.' };
}

/** La lista y todo lo que cuenta con ella: el resumen de confirmaciones y la ficha del evento. */
function revalidateGuests(eventId: string): void {
  revalidatePath(`/panel/eventos/${eventId}/invitados`);
  revalidatePath(`/panel/eventos/${eventId}/confirmaciones`);
  revalidatePath(`/panel/eventos/${eventId}`);
}

/** Igual que en el resto de acciones del panel: `FormData` devuelve `File | string | null`. */
function readText(formData: FormData, key: string): string {
  const value = formData.get(key);

  return typeof value === 'string' ? value.trim() : '';
}

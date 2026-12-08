'use server';

import { subscribeToPush, unsubscribeFromPush } from '@/infrastructure/container';
import { getRequestUserAgent, requireClientAccount } from '@/lib/auth/current-session';

/**
 * Activar y desactivar los avisos push del navegador desde el que se pide. Va con sesión: la
 * suscripción queda a nombre de la cuenta que la aceptó. Lo que manda el navegador se valida en
 * el caso de uso.
 */
export async function subscribePushAction(subscription: unknown): Promise<{ readonly ok: boolean }> {
  const account = await requireClientAccount();
  const result = await subscribeToPush.execute(account.userId, subscription, await getRequestUserAgent());
  return { ok: result.outcome === 'saved' };
}

export async function unsubscribePushAction(endpoint: unknown): Promise<void> {
  const account = await requireClientAccount();
  await unsubscribeFromPush.execute(account.userId, endpoint);
}

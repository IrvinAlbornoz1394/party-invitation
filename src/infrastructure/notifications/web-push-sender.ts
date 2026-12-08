import 'server-only';
import webpush from 'web-push';
import type { EventPushSender, PushMessage } from '@/domain/notifications/event-alerts';
import type { StoredPushSubscription } from '../repositories/drizzle-push-repository';

export interface VapidKeys {
  readonly publicKey: string;
  readonly privateKey: string;
  /** `mailto:` o `https:` de contacto: los servicios de push lo piden para avisar de abusos. */
  readonly subject: string;
}

interface SubscriptionSource {
  listForEvent(eventId: string): Promise<readonly StoredPushSubscription[]>;
  forget(endpoint: string): Promise<void>;
}

/**
 * Los avisos por Web Push (VAPID). Los entregan gratis los servicios de cada navegador (Google,
 * Apple, Mozilla); aquí solo se cifran y se les entregan.
 *
 * Una suscripción que responde 404 o 410 ya no existe —el navegador la dio de baja o se
 * desinstaló la app— y se borra para no volver a intentarlo.
 */
/**
 * web-push requires the VAPID subject to be a URL (`mailto:` or `https:`). A bare email is the
 * natural thing to type in the environment, and without the prefix every send fails, so it is
 * added here instead of trusting the configuration.
 */
export function vapidSubjectUrl(subject: string): string {
  const value = subject.trim();
  return /^(mailto:|https:)/i.test(value) ? value : `mailto:${value}`;
}

export class WebPushSender implements EventPushSender {
  private readonly vapid: VapidKeys;

  constructor(
    private readonly source: SubscriptionSource,
    vapid: VapidKeys,
  ) {
    this.vapid = { ...vapid, subject: vapidSubjectUrl(vapid.subject) };
  }

  async sendToEvent(eventId: string, message: PushMessage): Promise<number> {
    try {
      const subscriptions = await this.source.listForEvent(eventId);
      const payload = JSON.stringify(message);
      const results = await Promise.all(subscriptions.map((subscription) => this.deliver(subscription, payload)));
      return results.filter(Boolean).length;
    } catch (error) {
      console.error('[push] no se pudo avisar del evento', eventId, error);
      return 0;
    }
  }

  private async deliver(subscription: StoredPushSubscription, payload: string): Promise<boolean> {
    try {
      await webpush.sendNotification(subscription, payload, {
        vapidDetails: this.vapid,
        TTL: 60 * 60 * 24,
        urgency: 'normal',
        /* Un servicio de push que no responde no puede retener el aviso de una respuesta ni el
           resumen de los demás eventos. */
        timeout: 10_000,
      });
      return true;
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await this.source.forget(subscription.endpoint).catch(() => undefined);
      } else {
        console.error('[push] falló un envío', status ?? error);
      }
      return false;
    }
  }
}

/** Sin claves VAPID (desarrollo): el aviso sale por consola. */
export class ConsolePushSender implements EventPushSender {
  async sendToEvent(eventId: string, message: PushMessage): Promise<number> {
    console.info(`[push] (sin claves VAPID) evento ${eventId}: ${message.title} — ${message.body}`);
    return 0;
  }
}

import {
  confirmationsPath,
  pushSubscriptionSchema,
  rsvpReplyMessage,
  weeklySummaryMessage,
  type EventAlertDirectory,
  type EventPushSender,
  type PushSubscriptionRepository,
  type RsvpReplyNotice,
  type WeeklySummaryMailer,
} from '@/domain/notifications/event-alerts';

/** El push a quienes llevan el evento cuando una familia responde. */
export class NotifyRsvpReply {
  constructor(private readonly push: EventPushSender) {}

  async execute(notice: RsvpReplyNotice): Promise<number> {
    return this.push.sendToEvent(notice.eventId, rsvpReplyMessage(notice));
  }
}

/**
 * El resumen de la semana: a cada evento con confirmación en línea, un push y un correo a quienes
 * lo llevan. Un evento que falla no detiene a los demás.
 */
export class SendWeeklySummaries {
  constructor(
    private readonly directory: EventAlertDirectory,
    private readonly push: EventPushSender,
    private readonly mailer: WeeklySummaryMailer,
    private readonly siteUrl: string,
  ) {}

  async execute(): Promise<{ readonly events: number; readonly pushes: number; readonly emails: number }> {
    const summaries = await this.directory.listWeeklySummaries();
    let pushes = 0;
    let emails = 0;

    for (const summary of summaries) {
      try {
        pushes += await this.push.sendToEvent(summary.eventId, weeklySummaryMessage(summary));
        const to = await this.directory.listNoticeEmails(summary.eventId);
        const panelUrl = new URL(confirmationsPath(summary.eventId), this.siteUrl).toString();
        if (to.length > 0 && (await this.mailer.sendWeeklySummary(to, summary, panelUrl))) emails += 1;
      } catch (error) {
        console.error('[resumen semanal] falló un evento', summary.eventId, error);
      }
    }

    return { events: summaries.length, pushes, emails };
  }
}

export type PushSubscriptionResult = { readonly outcome: 'saved' } | { readonly outcome: 'invalid' };

/** Guardar que esta cuenta aceptó avisos en este navegador. */
export class SubscribeToPush {
  constructor(private readonly subscriptions: PushSubscriptionRepository) {}

  async execute(userId: string, subscription: unknown, userAgent: string | null): Promise<PushSubscriptionResult> {
    const parsed = pushSubscriptionSchema.safeParse(subscription);
    if (!parsed.success) return { outcome: 'invalid' };
    await this.subscriptions.save(userId, parsed.data, userAgent);
    return { outcome: 'saved' };
  }
}

/** Dejar de recibir avisos en este navegador. */
export class UnsubscribeFromPush {
  constructor(private readonly subscriptions: PushSubscriptionRepository) {}

  async execute(userId: string, endpoint: unknown): Promise<void> {
    if (typeof endpoint !== 'string' || endpoint.length === 0 || endpoint.length > 2048) return;
    await this.subscriptions.remove(userId, endpoint);
  }
}

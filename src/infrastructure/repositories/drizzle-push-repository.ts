import 'server-only';
import { sql } from 'drizzle-orm';
import type {
  EventAlertDirectory,
  PushSubscriptionInput,
  PushSubscriptionRepository,
  RsvpWeeklySummary,
} from '@/domain/notifications/event-alerts';
import { db } from '../db/client';

/** Una suscripción lista para cifrar y enviar. */
export interface StoredPushSubscription {
  readonly endpoint: string;
  readonly keys: { readonly p256dh: string; readonly auth: string };
}

/**
 * Todo pasa por las funciones SECURITY DEFINER de `sql/0001_security.sql`: `push_subscriptions`
 * está sellada para el rol de la aplicación, y quién recibe los avisos de un evento se resuelve sin
 * sesión (quien lo dispara es una familia desde su enlace).
 */
export class DrizzlePushRepository implements PushSubscriptionRepository, EventAlertDirectory {
  async save(userId: string, subscription: PushSubscriptionInput, userAgent: string | null): Promise<void> {
    await db.execute(
      sql`select app.save_push_subscription(${userId}::uuid, ${subscription.endpoint},
            ${subscription.keys.p256dh}, ${subscription.keys.auth}, ${userAgent})`,
    );
  }

  async remove(userId: string, endpoint: string): Promise<void> {
    await db.execute(sql`select app.delete_push_subscription(${userId}::uuid, ${endpoint})`);
  }

  async forget(endpoint: string): Promise<void> {
    await db.execute(sql`select app.forget_push_subscription(${endpoint})`);
  }

  async listForEvent(eventId: string): Promise<readonly StoredPushSubscription[]> {
    const result = await db.execute<{ endpoint: string; p256dh: string; auth: string }>(
      sql`select endpoint, p256dh, auth from app.list_event_push_subscriptions(${eventId}::uuid)`,
    );

    return result.rows.map((row) => ({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }));
  }

  async listWeeklySummaries(): Promise<readonly RsvpWeeklySummary[]> {
    const result = await db.execute<{
      event_id: string;
      title: string;
      attendees: number;
      declined_families: number;
      pending_families: number;
    }>(sql`select * from app.list_rsvp_weekly_summaries()`);

    return result.rows.map((row) => ({
      eventId: row.event_id,
      eventTitle: row.title,
      attendees: Number(row.attendees),
      declinedFamilies: Number(row.declined_families),
      pendingFamilies: Number(row.pending_families),
    }));
  }

  async listNoticeEmails(eventId: string): Promise<readonly string[]> {
    const result = await db.execute<{ email: string }>(
      sql`select email from app.list_event_notice_emails(${eventId}::uuid)`,
    );

    return result.rows.map((row) => row.email);
  }
}

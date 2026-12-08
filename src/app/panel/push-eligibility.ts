import 'server-only';
import { PUSH_NOTICES_FEATURE } from '@/domain/notifications/event-alerts';
import { loadPlanFeatures, vapidPublicKey } from '@/infrastructure/container';

/**
 * The VAPID key to offer push with, or null when the account has no event that sends notices.
 *
 * A client with only Basic events is never asked: notices only come from events whose plan
 * includes online RSVP. The day they get a Premium event, the next panel visit offers it.
 */
export async function pushKeyForEvents(
  events: readonly { readonly planKey: string | null }[],
): Promise<string | null> {
  const key = vapidPublicKey();
  if (key === null) return null;

  const plans = [...new Set(events.map((event) => event.planKey))];
  const features = await Promise.all(plans.map((plan) => loadPlanFeatures.execute(plan)));

  return features.some((set) => set.has(PUSH_NOTICES_FEATURE)) ? key : null;
}

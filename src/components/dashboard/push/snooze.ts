/**
 * The "Ahora no" of the panel's push welcome, stored per browser.
 *
 * A step that was dismissed rests for a week, but only within the same session: the login screen
 * calls `clearPushSnoozes()`, so whoever signs in again is reminded until they accept. A step
 * that was accepted is not shown again regardless, because the welcome checks the real state
 * (subscription, standalone mode) and not this flag.
 */

export type PushStep = 'notify' | 'install' | 'ios-install';

const STEPS: readonly PushStep[] = ['notify', 'install', 'ios-install'];
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const snoozeKey = (step: PushStep) => `mievento.push.snoozed.${step}`;

export function snoozed(step: PushStep): boolean {
  try {
    const at = Number(localStorage.getItem(snoozeKey(step)) ?? 0);
    return Date.now() - at < SNOOZE_MS;
  } catch {
    return false;
  }
}

export function snooze(step: PushStep): void {
  try {
    localStorage.setItem(snoozeKey(step), String(Date.now()));
  } catch {
    /* No storage: the welcome shows again next time, nothing else. */
  }
}

export function clearPushSnoozes(): void {
  try {
    for (const step of STEPS) localStorage.removeItem(snoozeKey(step));
  } catch {
    /* No storage: nothing was saved either. */
  }
}

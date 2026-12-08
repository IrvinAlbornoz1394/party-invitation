'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { subscribePushAction, unsubscribePushAction } from '@/app/panel/push-actions';

/**
 * El estado de los avisos push y de la instalación del panel en este navegador.
 *
 * - En Android y en computadora se puede pedir permiso desde el navegador, y Chrome además ofrece
 *   instalar con un botón (`beforeinstallprompt`).
 * - En iPhone los avisos solo existen con el panel instalado en la pantalla de inicio (iOS 16.4+):
 *   en Safari `PushManager` ni siquiera aparece. Por eso allí el orden es instalar y luego activar.
 */

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ readonly outcome: 'accepted' | 'dismissed' }>;
}

/* El aviso de instalación puede llegar antes de que monte React: se guarda aquí desde que carga el
   módulo y los componentes se suscriben. */
let installPrompt: InstallPromptEvent | null = null;
const installListeners = new Set<() => void>();

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event as InstallPromptEvent;
    installListeners.forEach((listener) => listener());
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    installListeners.forEach((listener) => listener());
  });
}

function subscribeInstall(listener: () => void) {
  installListeners.add(listener);
  return () => installListeners.delete(listener);
}

const SYNC_KEY = 'mievento.push.synced';

export function isIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isAndroid(): boolean {
  return typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent);
}

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function keyToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register('/sw.js', { scope: '/panel' });
  return navigator.serviceWorker.ready;
}

/**
 * Al cerrar sesión: este navegador deja de recibir los avisos de esa cuenta. Sin esto, quien entra
 * después en la misma computadora seguiría viendo las confirmaciones de otro hasta volver a iniciar
 * sesión. Nunca bloquea la salida: si algo falla o tarda, se sale igual.
 */
export async function dropBrowserSubscription(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  const work = (async () => {
    const reg = await navigator.serviceWorker.getRegistration('/panel');
    const subscription = await reg?.pushManager.getSubscription();
    if (!subscription) return;
    /* Primero en el navegador, que no depende de la red: aunque el servidor no conteste a tiempo,
       este navegador ya no recibe nada. La fila del servidor se borra aquí o, si no alcanza, el
       servicio de push responde 410 en el próximo envío y se olvida sola. */
    const { endpoint } = subscription;
    await subscription.unsubscribe();
    sessionStorage.removeItem(SYNC_KEY);
    await unsubscribePushAction(endpoint);
  })().catch(() => undefined);
  await Promise.race([work, new Promise((resolve) => setTimeout(resolve, 2500))]);
}

export interface PushState {
  /** `false` hasta montar: en el servidor no se sabe nada del navegador. */
  readonly ready: boolean;
  readonly supported: boolean;
  readonly permission: NotificationPermission;
  readonly subscribed: boolean;
  readonly standalone: boolean;
  readonly ios: boolean;
  readonly canPromptInstall: boolean;
  readonly busy: boolean;
  enable(): Promise<boolean>;
  disable(): Promise<void>;
  install(): Promise<boolean>;
}

export function usePush(vapidKey: string | null): PushState {
  const [ready, setReady] = useState(false);
  const [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [subscribed, setSubscribed] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [ios, setIos] = useState(false);
  const [busy, setBusy] = useState(false);
  const canPromptInstall = useSyncExternalStore(subscribeInstall, () => installPrompt !== null, () => false);

  useEffect(() => {
    const ok = pushSupported();
    setSupported(ok);
    setIos(isIos());
    setStandalone(isStandalone());
    if (ok) setPermission(Notification.permission);
    /* Sin soporte o sin claves no hay suscripción que mirar; con ellos, `ready` espera a saber si
       ya hay una, para que la bienvenida no ofrezca activar lo que ya está activado. */
    if (!ok || !vapidKey) {
      setReady(true);
      return;
    }

    let cancelled = false;
    registration()
      .then((reg) => reg.pushManager.getSubscription())
      .then(async (subscription) => {
        if (cancelled) return;
        setSubscribed(subscription !== null);
        setReady(true);
        /* Una vez por sesión se vuelve a guardar: si la cuenta cambió en este navegador, o la fila
           se borró, el servidor vuelve a saber a quién avisar. */
        if (subscription && Notification.permission === 'granted' && !sessionStorage.getItem(SYNC_KEY)) {
          await subscribePushAction(subscription.toJSON());
          sessionStorage.setItem(SYNC_KEY, '1');
        }
      })
      .catch(() => {
        if (!cancelled) setReady(true);
      });

    const media = window.matchMedia('(display-mode: standalone)');
    const onChange = () => setStandalone(isStandalone());
    media.addEventListener('change', onChange);
    return () => {
      cancelled = true;
      media.removeEventListener('change', onChange);
    };
  }, [vapidKey]);

  const enable = useCallback(async () => {
    if (!vapidKey || !pushSupported()) return false;
    setBusy(true);
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result !== 'granted') return false;
      const reg = await registration();
      const subscription =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(vapidKey) }));
      const saved = await subscribePushAction(subscription.toJSON());
      setSubscribed(saved.ok);
      if (saved.ok) sessionStorage.setItem(SYNC_KEY, '1');
      return saved.ok;
    } catch {
      return false;
    } finally {
      setBusy(false);
    }
  }, [vapidKey]);

  const disable = useCallback(async () => {
    setBusy(true);
    try {
      const reg = await registration();
      const subscription = await reg.pushManager.getSubscription();
      if (subscription) {
        await unsubscribePushAction(subscription.endpoint);
        await subscription.unsubscribe();
      }
      setSubscribed(false);
    } finally {
      setBusy(false);
    }
  }, []);

  const install = useCallback(async () => {
    const prompt = installPrompt;
    if (!prompt) return false;
    await prompt.prompt();
    const choice = await prompt.userChoice;
    installPrompt = null;
    installListeners.forEach((listener) => listener());
    return choice.outcome === 'accepted';
  }, []);

  return { ready, supported, permission, subscribed, standalone, ios, canPromptInstall, busy, enable, disable, install };
}

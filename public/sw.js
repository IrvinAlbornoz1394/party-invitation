/*
 * El service worker del panel de MiEvento. Solo hace dos cosas: enseñar los avisos push
 * (confirmaciones y resumen semanal) y, al tocarlos, abrir el panel en la página del aviso.
 * No guarda nada en caché: el panel siempre se sirve fresco del servidor.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }

  event.waitUntil(
    self.registration.showNotification(data.title || 'MiEvento', {
      body: data.body || '',
      icon: '/pwa/icon-192.png',
      badge: '/pwa/icon-192.png',
      tag: data.tag,
      renotify: Boolean(data.tag),
      data: { url: data.url || '/panel' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/panel', self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      /* Solo una ventana del panel (la que este worker controla): una invitación abierta en otra
         pestaña no se puede llevar al panel, y si navegar falla se abre una ventana nueva. */
      const panel = windows.find((client) => client.url.startsWith(self.registration.scope));
      if (panel) {
        return panel
          .focus()
          .then(() => panel.navigate(target))
          .catch(() => self.clients.openWindow(target));
      }
      return self.clients.openWindow(target);
    }),
  );
});

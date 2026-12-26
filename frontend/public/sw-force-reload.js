/* Imported by the generated service worker. Pages running an older build are
   reloaded once when this one takes over; a first install reloads nothing. */
let replacing = false;
self.addEventListener('install', () => {
  replacing = Boolean(self.registration.active);
  self.skipWaiting();
});
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data.json(); } catch { /* empty push */ }
  event.waitUntil(self.registration.showNotification(data.title || 'HarvQ', {
    body: data.body || '',
    icon: '/icon-192.png',
    badge: '/favicon-32.png',
    data: { url: data.url || '/' },
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((pages) => (pages[0]
      ? pages[0].focus().then((page) => page.navigate(url)).catch(() => null)
      : self.clients.openWindow(url)))
  );
});
self.addEventListener('activate', (event) => {
  if (!replacing) return;
  event.waitUntil(
    self.clients.claim()
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((pages) => Promise.all(pages.map((page) => page.navigate(page.url).catch(() => null))))
  );
});

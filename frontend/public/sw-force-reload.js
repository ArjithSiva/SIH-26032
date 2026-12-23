/* Imported by the generated service worker. Pages running an older build are
   reloaded once when this one takes over; a first install reloads nothing. */
let replacing = false;
self.addEventListener('install', () => {
  replacing = Boolean(self.registration.active);
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  if (!replacing) return;
  event.waitUntil(
    self.clients.claim()
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((pages) => Promise.all(pages.map((page) => page.navigate(page.url).catch(() => null))))
  );
});

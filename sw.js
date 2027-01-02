// Northpoint service worker: notifications only (no caching, no offline, no fetch handler).
// push-send (Supabase function) sends { title, body, url, tag }; clicking opens or focuses My tickets.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'IT Help', {
    body: d.body || 'IT replied to your ticket.', icon: '/assets/apple-touch-icon.png',
    tag: d.tag || undefined, renotify: !!d.tag, data: { url: d.url || '/my-tickets/' },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/my-tickets/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    const w = ws.find(c => new URL(c.url).pathname.startsWith('/my-tickets'));
    if (w) return w.focus().then(c => (c && c.navigate ? c.navigate(url) : c));
    return self.clients.openWindow(url);
  }));
});

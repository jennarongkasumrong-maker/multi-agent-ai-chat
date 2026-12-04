// sw.js
const CACHE_NAME = 'multi-agent-pwa-v2';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const resClone = res.clone();
        caches.open(CACHE_NAME).then((cache) => {
          if (event.request.url.startsWith(self.location.origin)) {
            cache.put(event.request, resClone);
          }
        });
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});

// รับการแจ้งเตือน Web Push แม้พับหน้าจอหรือปิดแอปสนิท
self.addEventListener('push', (event) => {
  let data = {
    title: '💬 ข้อความใหม่จากทีมผู้ช่วย AI',
    body: 'แตะเพื่อเปิดอ่านข้อความ',
    url: './'
  };

  try {
    if (event.data) {
      data = { ...data, ...event.data.json() };
    }
  } catch (_) {
    if (event.data) data.body = event.data.text();
  }

  const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 192 192"><rect width="192" height="192" rx="44" fill="#059669"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" font-size="96">🤖</text></svg>`;
  const defaultIcon = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(iconSvg)}`;

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: data.icon || defaultIcon,
      badge: data.icon || defaultIcon,
      vibrate: [200, 100, 200],
      data: { url: data.url || './' }
    })
  );
});

// กดที่แบนเนอร์แจ้งเตือนแล้วเด้งเปิดหน้าแอป
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || './';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(targetUrl);
    })
  );
});

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// ข้ามการดักจับ Network ทั้งหมด เพื่อให้คุยกับ Supabase และ AI ได้โดยตรงไม่ติด Failed to fetch
self.addEventListener('fetch', () => {
  return;
});

function sanitizeTargetUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return './';
  try {
    const resolved = new URL(rawUrl, self.location.origin);
    if (resolved.origin === self.location.origin) {
      return resolved.href;
    }
  } catch (_) {}
  return './';
}

async function clearBadgeIfSupported() {
  try {
    if (self.registration && typeof self.registration.clearAppBadge === 'function') {
      await self.registration.clearAppBadge();
    } else if (typeof self.clearAppBadge === 'function') {
      await self.clearAppBadge();
    }
  } catch (_) {}
}

// รับการแจ้งเตือน Web Push เมื่อพับหน้าจอหรือปิดแอป
self.addEventListener('push', (event) => {
  let data = {
    title: 'ทีมผู้ช่วย AI',
    body: 'มีข้อความตอบกลับใหม่!',
    tag: 'ai-chat-notification',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        data = { ...data, ...parsed };
      }
    } catch (_) {
      data.body = event.data.text();
    }
  }

  const targetUrl = sanitizeTargetUrl(data.url || './');
  const notifyTag = typeof data.tag === 'string' && data.tag.trim()
    ? data.tag.trim()
    : 'ai-chat-notification';

  event.waitUntil(
    self.registration.showNotification(data.title || 'ทีมผู้ช่วย AI', {
      body: data.body || 'มีข้อความตอบกลับใหม่!',
      icon: data.icon || './app-icon.jpg',
      badge: data.badge || './app-icon.jpg',
      tag: notifyTag,
      renotify: true,
      vibrate: [200, 100, 200],
      data: { url: targetUrl }
    })
  );
});

// กดที่แบนเนอร์แจ้งเตือนแล้วเด้งเข้าห้องแชททันที
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = sanitizeTargetUrl(event.notification.data?.url || './');

  event.waitUntil(
    (async () => {
      await clearBadgeIfSupported();
      const clientList = await clients.matchAll({ type: 'window', includeUncontrolled: true });

      for (const client of clientList) {
        if ('focus' in client) {
          await client.focus();
          client.postMessage({ type: 'CLEAR_UNREAD_BADGE' });
          if ('navigate' in client && client.url !== targetUrl) {
            try {
              await client.navigate(targetUrl);
            } catch (_) {}
          }
          return;
        }
      }

      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })()
  );
});

// แจ้งหน้าเว็บเมื่อเบราว์เซอร์อัปเดต Push Subscription ในพื้นหลัง
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        client.postMessage({
          type: 'PUSH_SUBSCRIPTION_CHANGED',
          newSubscription: event.newSubscription ? event.newSubscription.toJSON() : null,
        });
      }
    })
  );
});

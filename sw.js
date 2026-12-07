self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// ข้ามการดักจับ Network ทั้งหมด เพื่อให้คุยกับ Supabase และ AI ได้โดยตรงไม่ติด Failed to fetch
self.addEventListener('fetch', (event) => {
  return;
});

// รับการแจ้งเตือน Web Push เมื่อพับหน้าจอหรือปิดแอป
self.addEventListener('push', (event) => {
  let data = { title: 'ทีมผู้ช่วย AI', body: 'มีข้อความตอบกลับใหม่!' };
  if (event.data) {
    try {
      data = event.data.json();
    } catch (_) {
      data.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(data.title || 'ทีมผู้ช่วย AI', {
      body: data.body || 'มีข้อความตอบกลับใหม่!',
      icon: data.icon || './app-icon.jpg',
      badge: data.badge || './app-icon.jpg',
      vibrate: [200, 100, 200],
      data: { url: data.url || './' }
    })
  );
});

// กดที่แบนเนอร์แจ้งเตือนแล้วเด้งเข้าห้องแชททันที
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

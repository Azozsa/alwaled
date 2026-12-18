self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// استقبال إشعارات Web Push الحقيقية (والصفحة مغلقة)
self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_) {
    payload = { body: event.data ? event.data.text() : 'لديك إشعار جديد' };
  }

  const title = payload.title || 'مؤسسة الوليد للإنسانية';
  const options = {
    body: payload.body || 'لديك رسالة أو تحديث جديد',
    icon: payload.icon || '/assets/media/setlogo-mxshlb3g.webp',
    badge: payload.badge || '/assets/media/setfavicon-mxshl6ja-oips.webp',
    tag: payload.tag || 'org-notify',
    renotify: true,
    vibrate: [180, 80, 180],
    data: { url: payload.url || '/chat.html' }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// عرض إشعار من الصفحة عبر postMessage (أفضل توافق مع الهواتف)
self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type !== 'SHOW_NOTIFICATION') return;

  const title = data.title || 'مؤسسة الوليد للإنسانية';
  const options = {
    body: data.body || '',
    icon: data.icon || '/assets/media/setlogo-mxshlb3g.webp',
    badge: data.badge || '/assets/media/setfavicon-mxshl6ja-oips.webp',
    tag: data.tag || 'org-local-notify',
    renotify: true,
    vibrate: [180, 80, 180],
    data: { url: data.url || '/chat.html' }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/chat.html';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});

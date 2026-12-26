const CACHE_NAME = 'my-investment-advisor-v2.0.0';

const APP_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/app.js',
  './js/db.js',
  './js/seed-data.js',
  './js/data-service.js',
  './js/analysis-engine.js',
  './js/ai-service.js',
  './js/notifications.js',
  './js/charts.js',
  './js/ui-helpers.js',
  './js/pages/home.js',
  './js/pages/fx.js',
  './js/pages/egx.js',
  './js/pages/portfolio.js',
  './js/pages/alerts.js',
  './js/pages/settings.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // External APIs AND live-snapshot.json: always network-first so data stays genuinely live
  if (url.origin !== self.location.origin || url.pathname.includes('/data/live-snapshot.json')) {
    event.respondWith(
      fetch(request, { cache: 'no-store' })
        .then((response) => {
          if (response && response.ok && url.pathname.includes('/data/live-snapshot.json')) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./data/live-snapshot.json', clone));
          }
          return response;
        })
        .catch(() => caches.match(url.pathname.includes('/data/live-snapshot.json') ? './data/live-snapshot.json' : request))
    );
    return;
  }

  // App shell: stale-while-revalidate for fast loading & offline support
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'My Investment Advisor – تطور اقتصادي جديد',
    body: 'هناك تطور مهم قد يؤثر على الدولار أو قراراتك الاستثمارية.',
    tag: 'mia-alert',
    url: './index.html#alerts'
  };

  try {
    if (event.data) {
      payload = { ...payload, ...event.data.json() };
    }
  } catch {
    if (event.data) payload.body = event.data.text();
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: './icons/icon-192.png',
      badge: './icons/icon-192.png',
      dir: 'rtl',
      lang: 'ar',
      tag: payload.tag || 'mia-alert',
      data: { url: payload.url || './index.html#alerts' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || './index.html#alerts';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          client.postMessage({ type: 'NAVIGATE', url: targetUrl });
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});

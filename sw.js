/* Ethiopian Calendar – Service Worker
   - Works offline: the app files are saved on the phone the first time.
   - Weather: newest data from the internet, last saved forecast when offline.
   - Fonts and holiday photos are cached after the first load.
   Change CACHE_VERSION every time you publish new files, so phones get the update. */

const CACHE_VERSION = 'v16.4.0';
const APP_CACHE = 'etcal-app-' + CACHE_VERSION;
const RUNTIME_CACHE = 'etcal-runtime-' + CACHE_VERSION;

const APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './script.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-192.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-48.png',
  './fonts/noto-ethiopic-400.woff2',
  './fonts/noto-ethiopic-500.woff2',
  './fonts/noto-ethiopic-700.woff2',
  './fonts/roboto-400.woff2',
  './fonts/roboto-500.woff2',
  './fonts/roboto-700.woff2',
  'images/meskel.jpg','images/timket.jpg','images/genna.jpg','images/newyear.jpg','images/easter.jpg','images/mawlid.jpg','images/adha.jpg','images/patriots.jpg','images/goodfriday.jpg','images/fitr.jpg','images/adwa.jpg','images/martyrs.jpg','images/peoples.jpg'
];

/* Install: save the app files */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

/* Activate: delete caches from older versions */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith('etcal-') && k !== APP_CACHE && k !== RUNTIME_CACHE)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

/* Let the page ask the new version to take over right away */
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 1) Opening the app (page navigation): internet first, saved copy when offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => { putCache(APP_CACHE, './index.html', res.clone()); return res; })
        .catch(() => caches.match('./index.html', { ignoreSearch: true }).then((r) => r || caches.match('./')))
    );
    return;
  }

  // 2) Weather (Open-Meteo): internet first, last forecast when offline
  if (url.hostname === 'api.open-meteo.com') {
    event.respondWith(networkFirst(req, RUNTIME_CACHE));
    return;
  }

  // 3) Google Fonts: saved copy first (they never change)
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(cacheFirst(req, RUNTIME_CACHE));
    return;
  }

  // 4) Our own files (css, js, icons, holiday photos): show saved copy fast, update in background
  if (url.origin === self.location.origin) {
    event.respondWith(staleWhileRevalidate(req, url.pathname.includes('/images/') ? RUNTIME_CACHE : APP_CACHE));
    return;
  }

  // 5) Everything else (news, football, other sites): normal internet, no caching
});

/* ---------- strategies ---------- */
function putCache(name, key, res) {
  if (!res || (res.status !== 200 && res.type !== 'opaque')) return;
  caches.open(name).then((c) => c.put(key, res)).catch(() => {});
}

function networkFirst(req, cacheName) {
  return fetch(req)
    .then((res) => { putCache(cacheName, req, res.clone()); return res; })
    .catch(() => caches.match(req).then((r) => r || offlineJson()));
}

function cacheFirst(req, cacheName) {
  return caches.match(req).then((cached) => cached || fetch(req).then((res) => {
    putCache(cacheName, req, res.clone());
    return res;
  }));
}

function staleWhileRevalidate(req, cacheName) {
  return caches.match(req, { ignoreSearch: true }).then((cached) => {
    const fresh = fetch(req).then((res) => {
      if (res.status === 200) putCache(cacheName, req, res.clone());
      return res;
    }).catch(() => cached || new Response('', { status: 504, statusText: 'Offline' }));
    return cached || fresh;
  });
}

function offlineJson() {
  return new Response(JSON.stringify({ error: true, reason: 'offline' }), {
    status: 503,
    headers: { 'Content-Type': 'application/json' }
  });
}

// Service worker: lets the POS open and work with no internet once it has been loaded once.
const VERSION = 'ugs-v1';
const CORE = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/icon.svg',
  'js/app.js', 'js/auth.js', 'js/calc.js', 'js/charts.js', 'js/closeday.js', 'js/crypto.js', 'js/help.js',
  'js/i18n.js', 'js/receipt.js', 'js/sample.js', 'js/store.js', 'js/ui.js', 'js/util.js',
  'js/views/dashboard.js', 'js/views/sell.js', 'js/views/products.js', 'js/views/customers.js',
  'js/views/suppliers.js', 'js/views/reports.js', 'js/views/settings.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const fonts = url.host === 'fonts.googleapis.com' || url.host === 'fonts.gstatic.com';
  if (!sameOrigin && !fonts) return;
  if (fonts) {
    // fonts: cache first, refresh in background
    e.respondWith(caches.open(VERSION).then(async (c) => {
      const hit = await c.match(req);
      const net = fetch(req).then((r) => { c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  // app files: network first so updates arrive, fall back to the cache when offline
  e.respondWith(
    fetch(req).then((r) => {
      const copy = r.clone();
      caches.open(VERSION).then((c) => c.put(req, copy));
      return r;
    }).catch(() => caches.match(req).then((hit) => hit || caches.match('index.html')))
  );
});

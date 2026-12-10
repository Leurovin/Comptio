/* Service worker : fonctionnement hors ligne.
   Pour forcer la mise à jour chez les utilisateurs après une modification, change le numéro de CACHE. */
const CACHE = 'baobar-101226-1317';
const ASSETS = [
  './', './index.html', './manifest.webmanifest',
  './css/style.css',
  './js/core.js', './js/clocks.js', './js/groups.js', './js/counters.js', './js/dice.js', './js/display.js', './js/vendor/jszip.min.js', './js/vendor/qrcode.js', './js/part-common.js', './js/participation.js', './vote.html', './js/welcome.js', './js/desk.js', './js/sessions.js', './js/app.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  /* Réseau d'abord (version à jour), cache en secours hors ligne */
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});

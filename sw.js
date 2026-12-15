// Service Worker: macht die App offline nutzbar. Er speichert nur den App-Code,
// nie deine Daten (die liegen in IndexedDB).
// WICHTIG: Bei jeder neuen Version VERSION erhöhen (gleich wie VERSION in js/views/woche.js),
// und jede neue Datei in ASSETS eintragen. Sonst bekommt das iPhone die neue Version nicht.

const VERSION = 'miki-v1.1.0';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/state.js',
  './js/db.js',
  './js/model.js',
  './js/format.js',
  './js/ui.js',
  './js/chart.js',
  './js/progress.js',
  './js/plan.js',
  './js/backup.js',
  './js/ics.js',
  './js/views/heute.js',
  './js/views/training.js',
  './js/views/gewicht.js',
  './js/views/woche.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => cache.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res.ok && res.type === 'basic') cache.put(req, res.clone());
        return res;
      } catch (e) {
        if (req.mode === 'navigate') {
          const shell = await cache.match('./index.html');
          if (shell) return shell;
        }
        throw e;
      }
    }),
  );
});

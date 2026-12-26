const CACHE_NAME = 'sf6-pocket-v10';
const IMG_CACHE = 'sf6-pocket-portraits-v1';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './js/notation.js',
  './js/dataService.js',
  './js/app.js',
  './js/moveImages.js',
  './data/SF6FrameData.json',
  './data/combos.json',
  './data/sc-combos.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    // cache: 'reload' skips the browser's HTTP cache (GitHub Pages caches files
    // for 10 minutes), so a new version never gets filled with old files.
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL.map((u) => new Request(u, { cache: 'reload' }))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== IMG_CACHE)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Fighter headshots: cache-first so they keep working offline
  if (
    url.hostname === 'raw.githubusercontent.com' &&
    url.pathname.includes('/public/assets/images/characters/sf6/')
  ) {
    event.respondWith(
      caches.open(IMG_CACHE).then((cache) =>
        cache.match(req).then(
          (cached) =>
            cached ||
            fetch(req).then((res) => {
              if (res && res.status === 200) cache.put(req, res.clone());
              return res;
            })
        )
      )
    );
    return;
  }

  // Other external APIs (GitHub raw, SuperCombo Wiki): network-first
  if (url.origin !== self.location.origin) {
    event.respondWith(fetch(req));
    return;
  }

  // Local files: network-first so a new release shows on the next open.
  // The cached copy is only used when offline.
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});

/* Album Studio shell. Album folders under /a/ are left alone - each album has its own worker. */
const VERSION = 'v1';
const CACHE = 'album-studio-shell-' + VERSION;
const PRECACHE = [
  './',
  './index.html',
  './app.css',
  './core.js',
  './build.js',
  './publish.js',
  './ui.js',
  './ui2.js',
  './main.js',
  './album.css',
  './album-runtime.js',
  './manifest.webmanifest',
  './assets/bokeh.jpg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(PRECACHE.map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'reload' });
        if (res.ok) await cache.put(url, res);
      } catch (e) { /* a missing file must not block install */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE && k.indexOf('album-studio-shell-') === 0).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  /* never touch published albums - each album has its own worker */
  if (url.pathname.indexOf('/a/') >= 0) return;

  /* network first so an update lands immediately, cache as the offline fallback */
  event.respondWith((async () => {
    try {
      const res = await fetch(req, { cache: 'no-store' });
      if (res && res.ok) {
        const cache = await caches.open(CACHE);
        cache.put(req, res.clone());
      }
      return res;
    } catch (e) {
      const hit = await caches.match(req);
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const shell = await caches.match('./index.html');
        if (shell) return shell;
      }
      throw e;
    }
  })());
});

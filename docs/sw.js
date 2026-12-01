/* Service worker: lets the installed game start without internet.
   tools/build.mjs replaces 0bff455853 with the build id and fills FILES with every file of that build (the page, the
   icons, and the fingerprinted game files in assets/ – including chunks loaded only later, like the physics engine).
   Installing stores them all, so the whole game works offline from the first visit. Every new build gets a fresh
   cache and old ones are removed. Saved robots are NOT here: they live in localStorage. */
const CACHE = 'robotami-BUILD';
const FILES = ["./","index.html","manifest.webmanifest","icon-192.png","icon-512.png","icon-maskable-512.png","apple-touch-icon.png","assets/game-E4JZFPDN.js","assets/chunk-VJJTFWPR.js","assets/exo-2-latin-700-normal-SRC3FXF3.woff2","assets/nunito-latin-800-normal-ZLC45ULI.woff2","assets/app-B7QSPMKJ.css"];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('robotami-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // The page: network first (so updates arrive), the cached copy when offline.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => {
      const copy = res.clone(); caches.open(CACHE).then(c => c.put('index.html', copy));
      return res;
    }).catch(() => caches.match('index.html')));
    return;
  }
  // Everything else: the stored copy first (game files never change under the same name), the network otherwise.
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});

/* Service worker: lets the installed game start without internet.
   tools/build.mjs stamps the cache name with the build id and fills FILES with every file of that build (the page,
   the icons, and the fingerprinted game files in assets/ – including chunks loaded only later, like the physics
   engine). Installing stores them all, so the whole game works offline from the first visit.
   Updates: each build has its own cache. The one before it is kept too, so a page that was left open (an iPad app
   can sleep for days) still finds its own lazily loaded files after an update; older caches are removed.
   Saved robots are NOT here: they live in localStorage. */
const CACHE = 'robotami-d2fc02b11e';
const FILES = ["./","index.html","manifest.webmanifest","icon-192.png","icon-512.png","icon-maskable-512.png","apple-touch-icon.png","assets/game-DX4PEN26.js","assets/chunk-BUIN6YNP.js","assets/oxanium-latin-700-normal-JQROCSFN.woff2","assets/nunito-latin-800-normal-ZLC45ULI.woff2","assets/andika-latin-700-normal-D2RPVM4Y.woff2","assets/atkinson-hyperlegible-latin-700-normal-FHYJOTYL.woff2","assets/lexend-latin-700-normal-NRQL6SY6.woff2","assets/app-PESU7MGH.css"];

self.addEventListener('install', e => {
  // 'reload' skips the browser's own HTTP cache, so a fresh deploy never stores yesterday's page
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => {
      const older = keys.filter(k => k.startsWith('robotami-') && k !== CACHE);     // oldest first
      return Promise.all(older.slice(0, -1).map(k => caches.delete(k)));           // keep the newest older one
    })
    .then(() => self.clients.claim()));
});

/** This build's own copy of the page (it matches this build's game files). */
const storedPage = () => caches.open(CACHE).then(c => c.match('index.html'));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // The page: network first (so updates arrive), this build's stored page when offline or the server fails.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => (res.ok ? res : storedPage())).catch(storedPage));
    return;
  }
  // Everything else: the stored copy first (game files never change under the same name), the network otherwise.
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});

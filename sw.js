// App files: one saved set per version, all downloaded together, so a weak signal can never mix old and new files.
//   The app always opens from the saved set (instant, works offline); a new version installs in the background
//   and the page reloads into it when no route is open.
// Map style and sprites (other sites): network first, saved copy after 4 s or offline.
// Map tiles + fonts (.pbf): cache first, so areas you've viewed work without signal.
// TomTom and the fuel price monitor (live data): never cached.
const VERSION = '1895c84c18'; // run `node stamp.mjs` before each commit; a test checks it's current
const APP = `app-${VERSION}`, TILES = 'tiles-v1';
const FILES = ['./', 'index.html', 'app.js', 'route.js', 'data/towns.json', 'data/counties.json', 'data/cameras.json', 'manifest.webmanifest', 'icon-180.png',
  'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'vendor/fonts/fonts.css', 'vendor/fonts/barlow-sc-500-latin.woff2', 'vendor/fonts/barlow-sc-600-latin.woff2', 'vendor/fonts/barlow-sc-700-latin.woff2'];

self.addEventListener('install', e => {
  // no-cache: ask GitHub for the current files, not its 10-minute cached copies. Any failure: stay on the old version.
  e.waitUntil(caches.open(APP).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('app-') && k !== APP).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.hostname === 'api.tomtom.com' || url.hostname === 'monitorulpreturilor.info') return; // live data, never cached

  if (url.pathname.endsWith('.pbf')) {
    // shortcut: tile cache grows without limit, add pruning or a "download Romania" pack in stage 2
    e.respondWith(caches.open(TILES).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone());
      return res;
    }));
    return;
  }

  if (url.origin === location.origin) { // this version's saved copy; anything not in the set straight from the network
    e.respondWith(caches.open(APP).then(c => c.match(req, { ignoreSearch: true })).then(hit => hit || fetch(req)));
    return;
  }

  // Map style and sprites: network first; weak signal, the saved copy after 4 s; no copy, keep waiting.
  const net = fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open('other').then(c => c.put(req, copy)); }
    return res;
  });
  net.catch(() => {});
  const cached = () => caches.open('other').then(c => c.match(req));
  const slow = new Promise(ok => setTimeout(ok, 4000)).then(cached);
  e.respondWith(Promise.race([net, slow]).then(res => res || net).catch(cached));
});

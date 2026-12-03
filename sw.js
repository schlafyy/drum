// App files: network first (so updates show), cache as fallback when offline.
// Map tiles + fonts (.pbf): cache first, so areas you've viewed work without signal.
// TomTom (live traffic/search): never cached.
const APP = 'app-v2', TILES = 'tiles-v1';
let slowUntil = 0;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(['./', 'index.html', 'app.js', 'route.js', 'data/towns.json', 'data/counties.json', 'data/cameras.json', 'manifest.webmanifest', 'icon-180.png',
    'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'vendor/fonts/fonts.css', 'vendor/fonts/barlow-sc-500-latin.woff2', 'vendor/fonts/barlow-sc-600-latin.woff2', 'vendor/fonts/barlow-sc-700-latin.woff2'])));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== APP && k !== TILES).map(k => caches.delete(k)))));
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

  // no-cache: ask GitHub whether the file changed instead of using its 10-minute cached copy
  const net = (url.origin === location.origin ? fetch(req.url, { cache: 'no-cache' }) : fetch(req)).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(APP).then(c => c.put(req, copy)); }
    return res;
  });
  net.catch(() => {});
  const cached = () => caches.match(req, { ignoreSearch: url.origin === location.origin });
  // Weak signal: after 4 s use the saved copy (the update still lands in the cache for next time); no copy, keep waiting.
  // After one slow answer, use saved copies straight away for a minute, or each file in the chain waits its own 4 s.
  if (Date.now() < slowUntil) return e.respondWith(cached().then(res => res || net));
  const slow = new Promise(ok => setTimeout(ok, 4000)).then(cached).then(res => (res && (slowUntil = Date.now() + 60000), res));
  e.respondWith(Promise.race([net, slow]).then(res => res || net).catch(cached));
});

// App files: network first (so updates show), cache as fallback when offline.
// Map tiles + fonts (.pbf): cache first, so areas you've viewed work without signal.
// TomTom (live traffic/search): never cached.
const APP = 'app-v1', TILES = 'tiles-v1';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(['./', 'index.html', 'app.js', 'route.js', 'data/towns.json', 'data/counties.json', 'data/cameras.json', 'manifest.webmanifest', 'icon-180.png'])));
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
  const fresh = url.origin === location.origin ? fetch(req.url, { cache: 'no-cache' }) : fetch(req);
  e.respondWith(fresh.then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(APP).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: url.origin === location.origin })));
});

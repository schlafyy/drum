import { routeFeatures, fmtDuration } from './route.js';

const LANG = 'en-GB'; // TomTom also supports 'ro-RO'
const REFRESH_MS = 5 * 60 * 1000; // re-check traffic every 5 minutes
const $ = s => document.querySelector(s);
const q = $('#q'), results = $('#results'), card = $('#card');

const map = new maplibregl.Map({
  container: 'map',
  style: 'https://tiles.openfreemap.org/styles/liberty',
  center: [25, 45.9], // Romania
  zoom: 6,
});
const geo = new maplibregl.GeolocateControl({
  trackUserLocation: true,
  showUserHeading: true,
  positionOptions: { enableHighAccuracy: true },
});
map.addControl(geo, 'bottom-right');

let here = null, dest = null, timer = null, lock = null;
geo.on('geolocate', p => { here = p.coords; });

map.on('load', () => {
  geo.trigger();
  map.addSource('route', { type: 'geojson', data: routeFeatures([]) });
  map.addLayer({
    id: 'route', type: 'line', source: 'route',
    layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['get', 'z'] },
    paint: { 'line-color': ['get', 'color'], 'line-width': 7 },
  });
});

// --- TomTom ---
function askKey() {
  const k = prompt('Paste your TomTom API key (developer.tomtom.com):', localStorage.tomtomKey || '');
  if (k?.trim()) localStorage.tomtomKey = k.trim();
}
$('#key').onclick = askKey;

async function api(path) {
  if (!localStorage.tomtomKey) askKey();
  if (!localStorage.tomtomKey) throw new Error('A TomTom key is needed (⚙)');
  const res = await fetch(`https://api.tomtom.com/${path}&key=${encodeURIComponent(localStorage.tomtomKey)}`);
  if (res.status === 401 || res.status === 403) throw new Error('TomTom rejected the key (⚙ to change it)');
  if (!res.ok) throw new Error(`TomTom error ${res.status}`);
  return res.json();
}

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 3500);
}

// --- Search ---
let typing;
q.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => search().catch(e => toast(e.message)), 350); });

async function search() {
  const text = q.value.trim();
  if (text.length < 3) return results.replaceChildren();
  const near = here ? `&lat=${here.latitude}&lon=${here.longitude}` : '';
  const data = await api(`search/2/search/${encodeURIComponent(text)}.json?countrySet=RO&typeahead=true&limit=6&language=${LANG}${near}`);
  if (text !== q.value.trim()) return; // user kept typing, a newer search is coming
  results.replaceChildren(...data.results.map(r => {
    const name = r.poi?.name || r.address.freeformAddress;
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.innerHTML = '<span></span><br><small></small>';
    b.firstChild.textContent = name;
    b.lastChild.textContent = r.address.freeformAddress;
    b.onclick = () => go(r, name);
    li.append(b);
    return li;
  }));
}

// --- Route ---
async function go(place, name) {
  results.replaceChildren();
  q.value = name;
  q.blur();
  dest = place.position;
  try { await route(true); } catch (e) { return toast(e.message); }
  clearInterval(timer);
  timer = setInterval(() => route(false).catch(() => {}), REFRESH_MS); // no signal: keep the last route
  keepAwake();
}

const currentPosition = () => new Promise((ok, fail) =>
  navigator.geolocation.getCurrentPosition(p => ok(p.coords), () => fail(new Error('No GPS position yet')), { enableHighAccuracy: true, timeout: 15000 }));

async function route(fit) {
  const from = here || await currentPosition();
  const data = await api(`routing/1/calculateRoute/${from.latitude},${from.longitude}:${dest.lat},${dest.lon}/json?traffic=true&sectionType=traffic&instructionsType=text&language=${LANG}`);
  if (!dest) return; // ended while waiting
  const r = data.routes[0], s = r.summary;
  const points = r.legs.flatMap(l => l.points);
  map.getSource('route').setData(routeFeatures(points, r.sections));

  const arrive = new Date(s.arrivalTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const jams = r.sections.filter(x => x.sectionType === 'TRAFFIC').length;
  $('#eta').textContent = `${fmtDuration(s.travelTimeInSeconds)} · ${arrive}`;
  $('#info').textContent = [
    `${(s.lengthInMeters / 1000).toFixed(s.lengthInMeters < 10000 ? 1 : 0)} km`,
    s.trafficDelayInSeconds >= 60 ? `+${fmtDuration(s.trafficDelayInSeconds)} traffic` : 'no traffic delays',
    jams ? `${jams} slowdown${jams > 1 ? 's' : ''}` : '',
  ].filter(Boolean).join(' · ');
  card.hidden = false;

  if (fit) {
    const b = new maplibregl.LngLatBounds();
    points.forEach(p => b.extend([p.longitude, p.latitude]));
    map.jumpTo({ center: map.getCenter() }); // a non-zoom move takes the locate button out of "follow me", which would snap back to you
    map.fitBounds(b, { padding: { top: 90, bottom: 160, left: 40, right: 40 } });
  }
}

$('#clear').onclick = () => {
  dest = null;
  clearInterval(timer);
  map.getSource('route').setData(routeFeatures([]));
  card.hidden = true;
  q.value = '';
  lock?.release();
  lock = null;
};

// Keep the screen on while a route is active (needed: web apps lose GPS when the screen locks).
async function keepAwake() {
  try { lock = await navigator.wakeLock?.request('screen'); } catch {}
}
document.addEventListener('visibilitychange', () => {
  if (dest && document.visibilityState === 'visible') keepAwake();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

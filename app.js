import { routeFeatures, fmtDuration, fmtDistance, spokenDistance, cumulative, locate } from './route.js';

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

let here = null, dest = null, timer = null, lock = null, trip = null, driving = false, following = true;
geo.on('geolocate', p => { here = p.coords; if (driving && trip) drive(p.coords); });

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
  // the direction we're driving, so a re-route doesn't start with a U-turn
  const heading = from.speed > 2 && Number.isFinite(from.heading) ? `&vehicleHeading=${Math.round(from.heading)}` : '';
  const data = await api(`routing/1/calculateRoute/${from.latitude},${from.longitude}:${dest.lat},${dest.lon}/json?traffic=true&sectionType=traffic&instructionsType=text&language=${LANG}${heading}`);
  if (!dest) return; // ended while waiting
  const r = data.routes[0], s = r.summary;
  const points = r.legs.flatMap(l => l.points);
  map.getSource('route').setData(routeFeatures(points, r.sections));
  trip = {
    points, cum: cumulative(points), steps: r.guidance?.instructions ?? [],
    total: s.lengthInMeters, time: s.travelTimeInSeconds, delay: s.trafficDelayInSeconds,
    jams: (r.sections ?? []).filter(x => x.sectionType === 'TRAFFIC').length, // TomTom leaves sections out when there's no traffic
    i: 0, off: 0, spoken: trip?.spoken ?? new Set(), // kept across traffic refreshes so nothing is said twice
  };
  showTrip(s.lengthInMeters, s.travelTimeInSeconds);
  card.hidden = false;

  if (fit) {
    const b = new maplibregl.LngLatBounds();
    points.forEach(p => b.extend([p.longitude, p.latitude]));
    unfollow();
    map.fitBounds(b, { padding: { top: 90, bottom: 220, left: 40, right: 40 } });
  }
}

function showTrip(metres, seconds) {
  const arrive = new Date(Date.now() + seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  $('#eta').textContent = `${fmtDuration(seconds)} · ${arrive}`;
  $('#info').textContent = [
    `${(metres / 1000).toFixed(metres < 10000 ? 1 : 0)} km`,
    trip.delay >= 60 ? `+${fmtDuration(trip.delay)} traffic` : 'no traffic delays',
    trip.jams ? `${trip.jams} slowdown${trip.jams > 1 ? 's' : ''}` : '',
  ].filter(Boolean).join(' · ');
}

// A move without zooming takes the locate button out of "follow me", which would fight our camera.
const unfollow = () => map.jumpTo({ center: map.getCenter() });

// --- Driving ---
const muteBtn = $('#mute');
const showMute = () => (muteBtn.textContent = localStorage.muted ? '🔇 Muted' : '🔊 Sound');
showMute();
muteBtn.onclick = () => {
  if (localStorage.muted) delete localStorage.muted; else localStorage.muted = '1';
  showMute();
  if (localStorage.muted) speechSynthesis.cancel();
};

function say(text) {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-GB';
  u.volume = localStorage.muted ? 0 : 1; // still speak silently when muted, so iPhone keeps speech unlocked
  speechSynthesis.cancel(); // the newest instruction wins
  speechSynthesis.speak(u);
}

$('#go').onclick = () => {
  driving = following = true;
  document.body.classList.add('driving');
  document.body.classList.remove('free');
  $('#next').hidden = false;
  say('Starting route'); // iPhone only allows speech after a tap, this unlocks it
  unfollow();
  if (here) drive(here);
};

let rerouted = 0;
function drive(c) {
  const t = trip;
  const at = locate(t.points, t.cum, c, t.i);
  t.i = at.index;

  // Off the route for 3 GPS fixes in a row: ask for a new route (at most every 20 s).
  if (at.offBy > Math.max(50, c.accuracy)) {
    if (++t.off >= 3 && Date.now() - rerouted > 20000) {
      rerouted = Date.now();
      say('Rerouting');
      route(false).catch(() => {}); // no signal: tried again 20 s later
    }
  } else t.off = 0;

  const left = Math.max(0, t.total - at.along);
  showTrip(left, t.time * left / t.total);

  const v = Math.max(c.speed || 0, 8); // m/s, at least ~30 km/h so warnings never come too late
  const step = t.steps.find(x => x.routeOffsetInMeters > at.along);
  if (step) {
    const k = step.point ? `${step.point.latitude},${step.point.longitude}` : step.message; // same turn after a refresh = same key
    const dist = step.routeOffsetInMeters - at.along;
    const soon = Math.max(300, v * 25), now = Math.max(40, v * 5);
    $('#ndist').textContent = fmtDistance(dist);
    $('#nmsg').textContent = step.message;
    if (dist <= now && !t.spoken.has(k + 'now')) {
      t.spoken.add(k + 'now').add(k + 'soon');
      say(step.message);
    } else if (dist <= soon && dist > now * 1.5 && !t.spoken.has(k + 'soon')) {
      t.spoken.add(k + 'soon');
      say(step.instructionType === 'LOCATION_ARRIVAL'
        ? `Your destination is in ${spokenDistance(dist)}`
        : `In ${spokenDistance(dist)}, ${step.message}`);
    }
  } else {
    $('#ndist').textContent = '';
    $('#nmsg').textContent = 'You have arrived';
  }

  if (following) map.easeTo({
    center: [c.longitude, c.latitude],
    bearing: c.speed > 2 && Number.isFinite(c.heading) ? c.heading : map.getBearing(),
    pitch: 50,
    zoom: v > 20 ? 15 : 16.5,
    padding: { top: 300, bottom: 0, left: 0, right: 0 }, // puts you low on the screen, road ahead visible
    duration: 900,
  });
}

// Dragging the map while driving stops the camera following you until you tap Re-centre.
map.on('dragstart', () => {
  if (!driving) return;
  following = false;
  document.body.classList.add('free');
});
$('#centre').onclick = () => {
  following = true;
  document.body.classList.remove('free');
  if (here) drive(here);
};

$('#clear').onclick = () => {
  dest = trip = null;
  driving = false;
  document.body.classList.remove('driving', 'free');
  $('#next').hidden = true;
  speechSynthesis.cancel();
  clearInterval(timer);
  map.getSource('route').setData(routeFeatures([]));
  map.easeTo({ pitch: 0, bearing: 0, padding: { top: 0, bottom: 0, left: 0, right: 0 } });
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

// Home-screen apps have no reload button: reopening the app with no route open loads the newest version.
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (!dest && Date.now() - hiddenAt > 60000) location.reload();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');

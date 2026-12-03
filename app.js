import {
  routeFeatures, line, fmtDuration, fmtDistance, spokenDistance, cumulative, locate, distance,
  incidentText, incidentIcon, incidentSevere, closedPasses, tilesAlong, turnAngle, gaugeTime,
} from './route.js';

const LANG = 'en-GB'; // TomTom also supports 'ro-RO'
const REFRESH_MS = 5 * 60 * 1000; // re-check traffic every 5 minutes while driving
const ROUTE_PARAMS = `traffic=true&sectionType=traffic&sectionType=speedLimit&instructionsType=text&language=${LANG}`;
const $ = s => document.querySelector(s);
const q = $('#q'), results = $('#results'), card = $('#card');
const load = k => JSON.parse(localStorage[k] || '[]');
const keep = (k, v) => (localStorage[k] = JSON.stringify(v));
// An icon from the sprite in index.html.
function icon(name, cls = '') {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), use = document.createElementNS(ns, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  svg.setAttribute('class', `i ${cls}`);
  svg.setAttribute('aria-hidden', 'true');
  return svg;
}

// --- Map (dark style when the iPhone is in dark mode, e.g. "Automatic" switches at sunset) ---
const dark = matchMedia('(prefers-color-scheme: dark)');
const styleUrl = () => `https://tiles.openfreemap.org/styles/${dark.matches ? 'fiord' : 'liberty'}`;
const map = new maplibregl.Map({ container: 'map', style: styleUrl(), center: [25, 45.9], zoom: 6, attributionControl: { compact: true } }); // Romania
dark.addEventListener('change', () => map.setStyle(styleUrl(), { diff: false }));

const geo = new maplibregl.GeolocateControl({
  trackUserLocation: true,
  showUserHeading: true,
  positionOptions: { enableHighAccuracy: true },
});
map.addControl(geo, 'bottom-right');
map.once('load', () => {
  geo.trigger();
  document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'); // credits folded into the ⓘ
});

let routeData = routeFeatures([]);
map.on('style.load', () => { // first load and after every day/night switch
  map.addSource('route', { type: 'geojson', data: routeData });
  map.addLayer({
    id: 'route', type: 'line', source: 'route',
    layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['get', 'z'] },
    paint: { 'line-color': ['get', 'color'], 'line-width': ['case', ['has', 'alt'], 6, 7] },
  });
});
const setRoute = data => { routeData = data; map.getSource('route')?.setData(data); };

let here = null, dest = null, stops = [], choices = [], trip = null, markers = [], log = null;
let timer = null, lock = null, driving = false, following = true;

geo.on('geolocate', p => {
  const c = p.coords;
  here = c;
  if (log && c.accuracy < 30 && (c.speed ?? 1) > 1) { // trip log: count only real movement, not GPS jitter
    if (log.last) log.m += distance(log.last, c);
    log.last = c;
  }
  if (driving && trip) drive(c);
});

// --- TomTom ---
function askKey() {
  const k = prompt('Paste your TomTom API key (my.tomtom.com/keys):', localStorage.tomtomKey || '');
  if (k?.trim()) localStorage.tomtomKey = k.trim();
}

async function api(path, body) {
  if (!localStorage.tomtomKey) askKey();
  if (!localStorage.tomtomKey) throw new Error('Add your TomTom key: Menu, then TomTom key');
  const res = await fetch(`https://api.tomtom.com/${path}&key=${encodeURIComponent(localStorage.tomtomKey)}`,
    body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (res.status === 401 || res.status === 403) throw new Error('TomTom rejected the key. Change it in Menu, then TomTom key');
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

// A list row: main text, small grey line, and an optional extra button on the right.
function listItem(main, sub, onTap, extra) {
  const li = document.createElement('li');
  const b = document.createElement('button');
  b.append(...[main].flat());
  if (sub) {
    const s = document.createElement('small');
    s.textContent = sub;
    b.append(document.createElement('br'), s);
  }
  b.onclick = onTap;
  li.append(b);
  if (extra) {
    const x = document.createElement('button');
    x.append(...[extra[0]].flat());
    x.onclick = extra[1];
    li.append(x);
  }
  return li;
}

function sheet(title, items) {
  const d = $('#sheet');
  if (d.open) d.close();
  d.querySelector('h3').textContent = title;
  d.querySelector('ul').replaceChildren(...items);
  d.showModal();
}

// --- Search, saved places, recent ---
const place = r => ({ name: r.poi?.name || r.address.freeformAddress, lat: r.position.lat, lon: r.position.lon });

function shortcuts() {
  if (q.value.trim()) return;
  const saved = load('places');
  const recent = load('recent').filter(r => !saved.some(s => s.name === r.name));
  results.replaceChildren(
    ...saved.map(p => listItem([icon('star', 'lead'), p.name], '', () => go(p), [icon('close'), () => {
      keep('places', load('places').filter(s => s.name !== p.name));
      shortcuts();
    }])),
    ...recent.map(p => listItem([icon('clock', 'lead'), p.name], '', () => go(p))),
  );
}
q.addEventListener('focus', shortcuts);
map.on('click', () => { results.replaceChildren(); q.blur(); });

let typing;
q.addEventListener('input', () => {
  clearTimeout(typing);
  if (!q.value.trim()) return shortcuts();
  typing = setTimeout(() => search().catch(e => toast(e.message)), 350);
});

async function search() {
  const text = q.value.trim();
  if (text.length < 3) return results.replaceChildren();
  const near = here ? `&lat=${here.latitude}&lon=${here.longitude}` : '';
  const data = await api(`search/2/search/${encodeURIComponent(text)}.json?countrySet=RO&typeahead=true&limit=6&language=${LANG}${near}`);
  if (text !== q.value.trim()) return; // user kept typing, a newer search is coming
  results.replaceChildren(...data.results.map(r => {
    const p = place(r);
    return listItem(p.name, r.address.freeformAddress, () => go(p), dest && [[icon('plus'), 'Stop'], () => addStop(p)]);
  }));
  if (!data.results.length) results.replaceChildren(listItem(`Nothing found for “${text}”`, 'Check the spelling, or add the town name'));
}

// --- Route ---
async function go(p) {
  results.replaceChildren();
  q.value = p.name;
  q.blur();
  dest = p;
  stops = [];
  keep('recent', [p, ...load('recent').filter(r => r.name !== p.name)].slice(0, 8));
  await start();
}

async function addStop(p) {
  results.replaceChildren();
  $('#sheet').close();
  q.value = dest.name;
  q.blur();
  stops.push(p);
  await start();
  toast(`Stop added: ${p.name}`);
}

async function start() {
  toast('Finding routes…');
  try { await plan(!driving); } catch (e) { return toast(e.message); }
  $('#toast').hidden = true;
  clearInterval(timer);
  timer = setInterval(() => driving && refresh().catch(() => {}), REFRESH_MS); // no signal: keep the last route
  keepAwake();
}

const currentPosition = () => new Promise((ok, fail) =>
  navigator.geolocation.getCurrentPosition(p => ok(p.coords), () => fail(new Error('No GPS position yet')), { enableHighAccuracy: true, timeout: 15000 }));

// A fresh route from where we are, through the stops, to the destination.
async function plan(fit) {
  const from = here || await currentPosition();
  // the direction we're driving, so a re-route doesn't start with a U-turn
  const heading = from.speed > 2 && Number.isFinite(from.heading) ? `&vehicleHeading=${Math.round(from.heading)}` : '';
  const locs = [[from.latitude, from.longitude], ...[...stops, dest].map(p => [p.lat, p.lon])].join(':');
  const data = await api(`routing/1/calculateRoute/${locs}/json?${ROUTE_PARAMS}${heading}${fit ? '&maxAlternatives=2' : ''}`);
  if (!dest) return; // ended while waiting
  choices = data.routes;
  pick(0, fit);
}

// Traffic refresh that keeps you on the route you're driving, and offers a faster one if TomTom finds it.
async function refresh() {
  if (!trip || !here) return;
  if (stops.length) return plan(false); // shortcut: with stops we re-plan instead of keeping the exact route
  const rest = trip.points.slice(trip.i + 1);
  if (rest.length < 2) return;
  let data;
  try {
    data = await api(`routing/1/calculateRoute/${here.latitude},${here.longitude}:${dest.lat},${dest.lon}/json?${ROUTE_PARAMS}&maxAlternatives=1&alternativeType=betterRoute`,
      { supportingPoints: [{ latitude: here.latitude, longitude: here.longitude }, ...rest] });
  } catch {
    return plan(false); // TomTom couldn't rebuild our route: plan a fresh one instead
  }
  if (!dest) return;
  const [mine, better] = data.routes;
  choices = [mine];
  pick(0, false);
  const saves = better ? mine.summary.travelTimeInSeconds - better.summary.travelTimeInSeconds : 0;
  if (saves >= 180) offer(better, saves);
}

// Worth a marker and a spoken warning: anything but small jams.
const notable = x => x.simpleCategory !== 'JAM' || x.magnitudeOfDelay >= 2;

let chosen = 0;
function pick(n, fit) {
  chosen = n;
  const r = choices[n], s = r.summary, sections = r.sections ?? []; // TomTom leaves sections out when there are none
  const points = r.legs.flatMap(l => l.points);
  let legEnd = 0;
  trip = {
    points, cum: cumulative(points), steps: r.guidance?.instructions ?? [],
    total: s.lengthInMeters, time: s.travelTimeInSeconds, delay: s.trafficDelayInSeconds,
    traffic: sections.filter(x => x.sectionType === 'TRAFFIC'),
    limits: sections.filter(x => x.sectionType === 'SPEED_LIMIT'),
    legEnds: r.legs.slice(0, -1).map(l => (legEnd += l.summary.lengthInMeters)), // where each stop is
    passes: closedPasses(points, new Date()),
    at: Date.now(), i: 0, off: 0,
    spoken: trip?.spoken ?? new Set(), // kept across refreshes so nothing is said twice
  };

  const alts = choices.flatMap((c, k) => {
    if (k === n) return [];
    const f = line(c.legs.flatMap(l => l.points), '#94a3b8', -1);
    f.properties.alt = k;
    return [f];
  });
  setRoute({ type: 'FeatureCollection', features: [...alts, ...routeFeatures(points, trip.traffic).features] });

  markers.forEach(m => m.remove());
  markers = trip.traffic.filter(notable).map(x => {
    const el = document.createElement('div');
    el.className = incidentSevere(x) ? 'incident severe' : 'incident';
    el.append(icon(incidentIcon(x)));
    el.title = incidentText(x);
    const p = points[x.startPointIndex];
    return new maplibregl.Marker({ element: el }).setLngLat([p.longitude, p.latitude]).addTo(map);
  });

  showTrip(trip.total, trip.time);
  $('#warn').replaceChildren(...trip.passes.flatMap((p, k) => [k ? '\n' : '', icon('alert'), `${p.name}: ${p.note}`]));
  $('#choices').replaceChildren(...(choices.length > 1 ? choices.map((c, k) => {
    const b = document.createElement('button');
    const time = document.createElement('b'), km = document.createElement('small');
    time.textContent = fmtDuration(c.summary.travelTimeInSeconds);
    km.textContent = `${Math.round(c.summary.lengthInMeters / 1000)} km`;
    b.append(time, km);
    b.className = k === n ? 'on' : '';
    b.onclick = () => pick(k, false);
    return b;
  }) : []));
  card.hidden = false;
  $('#save').classList.toggle('on', load('places').some(p => p.lat === dest.lat && p.lon === dest.lon)); // filled star = already saved

  if (fit) {
    const b = new maplibregl.LngLatBounds();
    choices.forEach(c => c.legs.forEach(l => l.points.forEach(p => b.extend([p.longitude, p.latitude]))));
    unfollow();
    map.fitBounds(b, { padding: { top: 90, bottom: 280, left: 40, right: 40 } });
  }
}
map.on('click', 'route', e => {
  const alt = e.features[0]?.properties.alt;
  if (alt != null && !driving) pick(alt, false);
});

function showTrip(metres, seconds) {
  const arrive = new Date(Date.now() + seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const jams = trip.traffic.length;
  [$('#gleft').textContent, $('#gleftunit').textContent] = gaugeTime(seconds);
  $('#garrive').textContent = arrive;
  $('#gkm').textContent = (metres / 1000).toFixed(metres < 10000 ? 1 : 0);
  const facts = [
    trip.delay >= 60 ? [`+${fmtDuration(trip.delay)} in traffic`, 'late'] : ['No traffic delays'],
    jams && [`${jams} slowdown${jams > 1 ? 's' : ''}`],
    stops.length && [`${stops.length} stop${stops.length > 1 ? 's' : ''}`],
  ].filter(Boolean);
  $('#info').replaceChildren(...facts.map(([text, cls]) => {
    const span = document.createElement('span');
    span.textContent = text;
    if (cls) span.className = cls;
    return span;
  }));
}

function offer(route, saves) {
  const o = $('#offer');
  o.querySelector('span').textContent = `Faster route found: saves ${fmtDuration(saves)}`;
  o.hidden = false;
  $('#take').onclick = () => {
    o.hidden = true;
    choices = [route];
    pick(0, false);
  };
  $('#skip').onclick = () => (o.hidden = true);
  setTimeout(() => (o.hidden = true), 30000);
}

// A move without zooming takes the locate button out of "follow me", which would fight our camera.
const unfollow = () => map.jumpTo({ center: map.getCenter() });

// --- Driving ---
const muteBtn = $('#mute');
const showMute = () => {
  muteBtn.replaceChildren(icon(localStorage.muted ? 'muted' : 'sound'));
  muteBtn.setAttribute('aria-label', localStorage.muted ? 'Voice off' : 'Voice on');
};
showMute();
muteBtn.onclick = () => {
  if (localStorage.muted) delete localStorage.muted; else localStorage.muted = '1';
  showMute();
  if (localStorage.muted) speechSynthesis.cancel();
};

// The voice only gives directions (and "Rerouting"); everything else is on screen.
function say(text, silent = false) {
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-GB';
  u.volume = silent || localStorage.muted ? 0 : 1; // silent speech still keeps iPhone's speech unlocked
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}

$('#go').onclick = () => {
  driving = following = true;
  document.body.classList.add('driving');
  document.body.classList.remove('free');
  $('#next').hidden = $('#speedo').hidden = false;
  say('Starting route', true); // iPhone only allows speech after a tap: this silent sentence unlocks it
  log = { start: Date.now(), m: 0, last: null, to: dest.name };
  if (choices.length > 1) { choices = [choices[chosen]]; pick(0, false); } // drop the grey alternatives
  unfollow();
  if (Date.now() - trip.at > 120000) refresh().catch(() => {}); // route was planned a while ago: fresh traffic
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
      plan(false).catch(() => {}); // no signal: tried again 20 s later
    }
  } else t.off = 0;

  while (t.legEnds.length && at.along > t.legEnds[0] - 50) { // reached a stop
    t.legEnds.shift();
    stops.shift();
  }

  const left = Math.max(0, t.total - at.along);
  showTrip(left, t.time * left / t.total);
  const v = Math.max(c.speed || 0, 8); // m/s, at least ~30 km/h so warnings never come too late

  // Speed limit, with a little leeway for GPS error.
  const kmh = c.speed != null && c.speed >= 0 ? Math.round(c.speed * 3.6) : null;
  const limit = t.limits.find(x => x.startPointIndex <= at.index && at.index < x.endPointIndex)?.maxSpeedLimitInKmh;
  const over = limit && kmh > limit + 5;
  $('#limit').textContent = limit ?? '';
  $('#speed').textContent = kmh ?? '–';
  $('#speedo').classList.toggle('over', !!over);

  // Turn-by-turn.
  const step = t.steps.find(x => x.routeOffsetInMeters > at.along);
  if (step) {
    const k = step.point ? `${step.point.latitude},${step.point.longitude}` : step.message; // same turn after a refresh = same key
    const dist = step.routeOffsetInMeters - at.along;
    const soon = Math.max(300, v * 25), now = Math.max(40, v * 5);
    $('#ndist').textContent = fmtDistance(dist);
    $('#nmsg').textContent = step.message;
    $('#arrow').style.transform = `rotate(${turnAngle(step.maneuver)}deg)`;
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
    $('#ndist').textContent = 'Arrived';
    $('#nmsg').textContent = dest.name;
    $('#arrow').style.transform = '';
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
  if (log && log.m > 300) {
    keep('trips', [{ to: log.to, date: log.start, km: log.m / 1000, min: (Date.now() - log.start) / 60000 }, ...load('trips')].slice(0, 100));
  }
  log = dest = trip = null;
  stops = [];
  choices = [];
  driving = false;
  document.body.classList.remove('driving', 'free');
  $('#next').hidden = $('#speedo').hidden = $('#offer').hidden = true;
  speechSynthesis.cancel();
  clearInterval(timer);
  markers.forEach(m => m.remove());
  markers = [];
  setRoute(routeFeatures([]));
  map.easeTo({ pitch: 0, bearing: 0, padding: { top: 0, bottom: 0, left: 0, right: 0 } });
  card.hidden = true;
  q.value = '';
  lock?.release();
  lock = null;
};

// --- Card buttons ---
$('#save').onclick = () => {
  const name = prompt('Save this place as (e.g. Home):', dest.name)?.trim();
  if (!name) return;
  keep('places', [...load('places').filter(p => p.name !== name), { ...dest, name }]);
  toast(`Saved as ${name}`);
  $('#save').classList.add('on');
};

$('#fuel').onclick = async () => {
  toast('Looking for fuel…');
  const from = trip.points[trip.i];
  let found;
  try {
    const rest = trip.points.slice(trip.i);
    const every = Math.ceil(rest.length / 500); // shortcut: at most ~500 route points, plenty to find stations
    found = (await api(`search/2/searchAlongRoute/petrol%20station.json?maxDetourTime=600&limit=10&categorySet=7311&language=${LANG}`,
      { route: { points: rest.filter((_, k) => k % every === 0).map(p => ({ lat: p.latitude, lon: p.longitude })) } })).results;
  } catch {
    try { // nearest stations instead
      found = (await api(`search/2/categorySearch/petrol%20station.json?categorySet=7311&limit=10&language=${LANG}&lat=${from.latitude}&lon=${from.longitude}`)).results;
    } catch (e) { return toast(e.message); }
  }
  sheet('Fuel on your route', found.length ? found.map(r => listItem(
    place(r).name,
    [r.detourTime != null && `+${Math.round(r.detourTime / 60)} min detour`, r.dist != null && fmtDistance(r.dist), r.address?.freeformAddress].filter(Boolean).join(', '),
    () => addStop(place(r)),
  )) : [listItem('No stations found nearby', '')]);
};

$('#offline').onclick = async () => {
  const url = map.getSource('openmaptiles')?.tiles?.[0];
  if (!url) return toast('Map not ready yet, try again');
  const tiles = tilesAlong(trip.points, [6, 7, 8, 9, 10, 11, 12, 13, 14]), total = tiles.length;
  let done = 0, failed = 0;
  toast(`Saving map: 0/${total}`);
  const worker = async () => {
    for (let t; (t = tiles.pop());) {
      const [z, x, y] = t.split('/');
      try { if (!(await fetch(url.replace('{z}', z).replace('{x}', x).replace('{y}', y))).ok) failed++; } catch { failed++; }
      if (++done % 25 === 0) toast(`Saving map: ${done}/${total}`);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker)); // the service worker stores each piece as it passes
  toast(failed ? `Saved, but ${failed} of ${total} pieces failed (no signal?)` : 'Map along the route saved for offline');
};

// --- Menu ---
function showTrips() {
  const trips = load('trips');
  sheet('Trips', trips.length ? trips.map(t => listItem(t.to, [
    new Date(t.date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }),
    `${t.km.toFixed(1)} km`, fmtDuration(t.min * 60), `${Math.round(t.km / (t.min / 60))} km/h average`,
  ].join(', '))) : [listItem('No trips yet', 'A trip is saved when you tap End after driving')]);
}
$('#menu').onclick = () => sheet('Drum', [
  listItem([icon('clock', 'lead'), 'Trips'], `${load('trips').length} saved`, showTrips),
  listItem([icon('key', 'lead'), 'TomTom key'], localStorage.tomtomKey ? 'Added' : 'Not added yet', () => { $('#sheet').close(); askKey(); }),
]);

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

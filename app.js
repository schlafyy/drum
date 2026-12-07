import {
  routeFeatures, line, fmtDuration, fmtDistance, cumulative, locate, distance,
  incidentText, incidentIcon, incidentSevere, closedPasses, tollsOn, tilesAlong, gaugeTime,
  sampleAlong, countyAt, odoDigits, breakClock, BREAK_AFTER, tulip, incidentFacts, searchCentres, fuelAhead, townsOn, pickCategories, hoursText,
  laneSvg, weatherEvents, wxKind, alongRoute, lastLpg, sunUp, lowSun, borderWaits, bordersOn, pointAt, bearing, limitAt, nightStyle,
} from './route.js';

const LANG = 'en-GB'; // TomTom also supports 'ro-RO'
const REFRESH_MS = 5 * 60 * 1000; // re-check traffic every 5 minutes while driving
const ROUTE_PARAMS = `traffic=true&sectionType=traffic&sectionType=speedLimit&sectionType=lanes&sectionType=urban&sectionType=motorway&instructionsType=text&language=${LANG}`;
const $ = s => document.querySelector(s);
const q = $('#q'), results = $('#results'), card = $('#card');
const load = (k, empty = []) => (localStorage[k] ? JSON.parse(localStorage[k]) : empty);
const keep = (k, v) => (localStorage[k] = JSON.stringify(v));
// Error log: uncaught errors are kept (the last 20) and go into the "Send last drive" file.
const logError = msg => keep('errors', [[Date.now(), String(msg).slice(0, 300)], ...load('errors')].slice(0, 20));
addEventListener('error', e => logError(`${e.message} (${e.filename?.split('/').pop()}:${e.lineno})`));
addEventListener('unhandledrejection', e => logError(e.reason?.stack ?? e.reason));
const seenCounties = () => load('counties', {}); // county -> first visit time
let TOWNS = [], COUNTIES = [], CAMERAS = [], RAILS = [];
fetch('data/towns.json').then(r => r.json()).then(t => (TOWNS = t)).catch(() => {});
fetch('data/counties.json').then(r => r.json()).then(c => (COUNTIES = c)).catch(() => {});
fetch('data/cameras.json').then(r => r.json()).then(c => (CAMERAS = c)).catch(() => {});
fetch('data/crossings.json').then(r => r.json()).then(c => (RAILS = c)).catch(() => {}); // [lat, lon, 0 no barrier or lights, 1 lights only, 2 barrier, null not known]
// An icon from the sprite in index.html.
function icon(name, cls = '') {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), use = document.createElementNS(ns, 'use');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  svg.setAttribute('class', `i ${cls}`);
  svg.setAttribute('aria-hidden', 'true');
  return svg;
}

// --- Map: the night style from sunset to sunrise where you are (the phone's dark mode until we have a position) ---
const dark = matchMedia('(prefers-color-scheme: dark)');
let night = dark.matches;
// One detailed map style (OpenFreeMap "liberty"); at night it's recoloured into the cluster's navy (nightStyle).
const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const loadStyle = () => map.setStyle(STYLE, { diff: false, transformStyle: (_, next) => (night ? nightStyle(next) : next) });
const map = new maplibregl.Map({ container: 'map', style: { version: 8, sources: {}, layers: [] }, // the real style follows: loadStyle()
  center: [25, 45.9], zoom: 6, pixelRatio: Math.min(devicePixelRatio, 2), // 3x screens: half the drawing work, looks the same
  attributionControl: { compact: true,
  customAttribution: 'Towns: GeoNames (CC BY). Counties: geoBoundaries (CC BY). Altitude and weather: Open-Meteo. Speed cameras and railway crossings: OpenStreetMap contributors. Border waits: Poliția de Frontieră' } }); // Romania
loadStyle();
function checkNight() {
  const now = here ? !sunUp(Date.now(), here.latitude, here.longitude) : dark.matches;
  if (now !== night) { night = now; loadStyle(); }
}
dark.addEventListener('change', checkNight);
setInterval(checkNight, 5 * 60 * 1000);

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
// The route line, like a road painted on the map: a dark edge around a bright core, wider as you zoom in;
// alternatives thinner and grey; the part already driven turns grey under the car.
const lineWidth = extra => ['interpolate', ['exponential', 1.5], ['zoom'],
  8, ['case', ['has', 'alt'], 3 + extra, 5 + extra], 13, ['case', ['has', 'alt'], 5.5 + extra, 8.5 + extra],
  16, ['case', ['has', 'alt'], 10 + extra, 16 + extra], 19, ['case', ['has', 'alt'], 18 + extra, 30 + extra]];
let drivenData = routeFeatures([]), townData = routeFeatures([]);
map.on('style.load', () => { // first load and after every day/night switch
  map.addSource('route', { type: 'geojson', data: routeData });
  map.addSource('towns', { type: 'geojson', data: townData });
  map.addSource('driven', { type: 'geojson', data: drivenData });
  map.addSource('mine', { type: 'geojson', data: mineData });
  const round = { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['get', 'z'] };
  // the route goes over every road, bridge and building but under street names and road numbers (the map's last labels)
  const all = map.getStyle().layers, labels = all[all.findLastIndex(l => l.type !== 'symbol') + 1]?.id;
  map.addLayer({ id: 'route-edge', type: 'line', source: 'route', layout: round,
    paint: { 'line-color': ['case', ['has', 'alt'], '#4A5670', '#0A2259'], 'line-width': lineWidth(6) } }, labels);
  map.addLayer({ id: 'route', type: 'line', source: 'route', layout: round, paint: { 'line-color': ['get', 'color'], 'line-width': lineWidth(0) } }, labels);
  map.addLayer({ id: 'driven', type: 'line', source: 'driven', layout: round,
    paint: { 'line-color': '#7D8AA3', 'line-width': lineWidth(0) } }, labels);
  map.addLayer({ id: 'mine-edge', type: 'line', source: 'mine', layout: round, paint: { 'line-color': '#0A2259', 'line-width': lineWidth(1) } }, labels);
  map.addLayer({ id: 'mine', type: 'line', source: 'mine', layout: round, paint: { 'line-color': '#FFB020', 'line-width': lineWidth(-2) } }, labels); // your roads
  // the towns the chosen route goes through, marked on the map (drawn on top, so they win over the map's own labels)
  map.addLayer({ id: 'towns-dot', type: 'circle', source: 'towns',
    paint: { 'circle-radius': 5, 'circle-color': '#FFFFFF', 'circle-stroke-color': '#0A2259', 'circle-stroke-width': 2.5 } });
  map.addLayer({ id: 'towns-name', type: 'symbol', source: 'towns',
    layout: { 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Bold'], 'text-size': 15, 'text-offset': [0, -1.2], 'text-anchor': 'bottom', 'symbol-sort-key': ['get', 'rank'] },
    paint: { 'text-color': '#FFFFFF', 'text-halo-color': '#0A2259', 'text-halo-width': 2 } });
  drivingMap();
});
// While driving: buildings lie flat (3D ones cost a lot to draw on a tilted map and hide the road ahead), and shops
// and other points of interest are hidden, so the roads and your route stand out.
function drivingMap() {
  for (const id of ['poi_r20', 'poi_r7', 'poi_r1', 'poi_transit']) map.getLayer(id) && map.setLayoutProperty(id, 'visibility', driving ? 'none' : 'visible');
  if (!map.getLayer('building-3d')) return; // the night map has flat buildings already
  map.setLayoutProperty('building-3d', 'visibility', driving ? 'none' : 'visible');
  map.setLayerZoomRange('building', 13, driving ? 24 : 14);
}
const setRoute = data => { routeData = data; map.getSource('route')?.setData(data); };
const setDriven = data => { drivenData = data; map.getSource('driven')?.setData(data); };
const setTowns = towns => { // the 12 biggest, so a long route isn't crowded; the biggest win when labels overlap
  townData = { type: 'FeatureCollection', features: towns.slice(0, 12).map((t, rank) => ({ type: 'Feature', properties: { name: t.name, rank },
    geometry: { type: 'Point', coordinates: [t.p.longitude, t.p.latitude] } })) };
  map.getSource('towns')?.setData(townData);
};
// The route behind the car, up to `along` metres: drawn grey over the route.
function showDriven(along) {
  const i = trip.cum.findIndex(c => c > along);
  setDriven(routeFeatures([...trip.points.slice(0, i < 0 ? trip.points.length : i), pointAt(trip.points, trip.cum, along)]));
}

let here = null, dest = null, stops = [], choices = [], trip = null, markers = [], log = null;
let timer = null, lock = null, driving = false, following = true, countyCheck = 0;
for (const el of [card, $('#rb')]) { // panel heights, for the map controls and the faster-route offer
  new ResizeObserver(() => document.body.style.setProperty(el === card ? '--card-h' : '--rb-h', `${el.offsetHeight}px`)).observe(el);
}

geo.on('geolocate', p => sim || onFix(p)); // while simulating, real GPS is ignored
// While driving, the locate button re-centres on the car: its own follow mode would pull the camera to the real phone
// on every GPS update (in Debug, away from the pretend car), and drive() takes the camera back from it below.
geo.on('trackuserlocationstart', () => {
  if (!driving) return;
  following = true;
  document.body.classList.remove('free');
});
function onFix(p) {
  const c = p.coords, now = Date.now();
  if (!here) setTimeout(checkNight); // first position: day or night where you are
  here = c;
  lastFix = performance.now();
  rec?.fixes.push([now, +c.latitude.toFixed(6), +c.longitude.toFixed(6), Math.round(c.accuracy), c.speed == null ? null : +c.speed.toFixed(1), c.heading == null ? null : Math.round(c.heading)]);
  if (log && c.accuracy < 30 && (c.speed ?? 1) > 1) { // trip log: count only real movement, not GPS jitter
    if (log.last) log.m += distance(log.last, c);
    log.last = { latitude: c.latitude, longitude: c.longitude }; // plain copy: the log is saved as JSON
    log.top = Math.max(log.top, (c.speed ?? 0) * 3.6);
    const p = log.path?.at(-1); // your roads: a point every 150 m or so, about 11 m precise
    if (log.path && (!p || distance({ latitude: p[0], longitude: p[1] }, c) > 150)) log.path.push([+c.latitude.toFixed(4), +c.longitude.toFixed(4)]);
  }
  if (log) {
    const before = log.since, stoppedAt = log.stillSince;
    Object.assign(log, breakClock(log, (c.speed ?? 0) > 2, now));
    if (log.since !== before) endStage(nearestTown(c) || 'Break', stoppedAt); // back on the road after a real stop
  }
  if (c.accuracy < 200 && now - countyCheck > 20000) { countyCheck = now; visitCounty(c); }
  if (driving && trip) drive(c);
  if (log && now - saveDrive.t > 10000) saveDrive();
}

// No position for 12 s while driving (tunnel, weak GPS): say so instead of showing frozen numbers as current.
let lastFix = 0; // performance.now(), which the debug clock doesn't speed up
setInterval(() => {
  const lost = driving && performance.now() - lastFix > 12000;
  if (lost === $('#lgps').classList.contains('on')) return;
  $('#lgps').classList.toggle('on', lost);
  if (lost) setDial(null, dialLimit);
  fitLamps();
}, 2000);

// A drive in progress survives Safari reloading the page, which it does to tabs left in the background.
function saveDrive() {
  saveDrive.t = Date.now();
  if (log && !sim) keep('active', { at: Date.now(), dest, stops, log: { ...log, counties: [...log.counties], fresh: [...log.fresh] } });
}
saveDrive.t = 0;
const revive = l => ({ ...l, counties: new Set(l.counties), fresh: new Set(l.fresh) });

// Nearest town within 15 km, for naming time-card stages.
function nearestTown(c) {
  let best = 15000, name = null;
  for (const [n, lat, lon] of TOWNS) {
    const d = distance(c, { latitude: lat, longitude: lon });
    if (d < best) { best = d; name = n; }
  }
  return name;
}

// Time card: a stage ends at each stop on the route and at every break of 10 minutes or more.
function endStage(to, at = Date.now()) {
  const s = log.stage, real = log.m - s.m > 100;
  if (real) log.stages.push({ from: s.from, to, km: (log.m - s.m) / 1000, min: (at - s.t) / 60000 });
  log.stage = { from: real ? to : s.from, m: log.m, t: Date.now() };
}

// Counties collected: every county you've been in with the app open.
function visitCounty(c) {
  const name = countyAt(COUNTIES, c.longitude, c.latitude);
  if (!name) return;
  const seen = seenCounties();
  if (!seen[name]) {
    if (!sim) { seen[name] = Date.now(); keep('counties', seen); } // pretend drives don't collect counties
    log?.fresh.add(name);
  }
  log?.counties.add(name);
}

// --- TomTom ---
function askKey() {
  const k = prompt('Paste your TomTom API key (my.tomtom.com/keys):', localStorage.tomtomKey || '');
  if (k?.trim()) localStorage.tomtomKey = k.trim();
}

async function api(path, body) {
  if (!localStorage.tomtomKey) askKey();
  if (!localStorage.tomtomKey) throw new Error('Add your TomTom key: Menu, then TomTom key');
  let res;
  try {
    res = await fetch(`https://api.tomtom.com/${path}&key=${encodeURIComponent(localStorage.tomtomKey)}`, { signal: AbortSignal.timeout(15000),
      ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) });
  } catch (e) {
    throw new Error(e.name === 'TimeoutError' ? 'TomTom took too long to answer, check your signal' : 'Can’t reach TomTom, check your signal');
  }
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

function sheet(title, items, look = '') {
  $('#toast').hidden = true; // a "Looking for…" message is done once its sheet opens
  const d = $('#sheet');
  if (d.open) d.close();
  d.className = `panel ${look}`;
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
  arriveBy = null;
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

const routeLocs = from => [[from.latitude, from.longitude], ...[...stops, dest].map(p => [p.lat, p.lon])].join(':');
// A fresh route from where we are, through the stops, to the destination.
async function plan(fit) {
  const from = here || await currentPosition();
  // the direction we're driving, so a re-route doesn't start with a U-turn
  const heading = from.speed > 2 && Number.isFinite(from.heading) ? `&vehicleHeading=${Math.round(from.heading)}` : '';
  const data = await api(`routing/1/calculateRoute/${routeLocs(from)}/json?${ROUTE_PARAMS}${heading}${fit ? '&maxAlternatives=2' : ''}`);
  if (!dest) return; // ended while waiting
  rec?.routes.push([Date.now(), 'plan', data]);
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
  rec?.routes.push([Date.now(), 'refresh', data]);
  const [mine, better] = data.routes;
  choices = [mine];
  pick(0, false);
  const saves = better ? mine.summary.travelTimeInSeconds - better.summary.travelTimeInSeconds : 0;
  if (saves >= 180) offer(better, saves);
}

// Worth a marker and a lamp: anything but small jams.
const notable = x => x.simpleCategory !== 'JAM' || x.magnitudeOfDelay >= 2;

const showWarn = () => $('#warn').replaceChildren(...trip.passes.flatMap((p, k) => [k ? '\n' : '', icon('alert'), `${p.name}: ${p.note}`]));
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
    lanes: sections.filter(x => x.sectionType === 'LANES'),
    urban: sections.filter(x => x.sectionType === 'URBAN'),
    motorway: sections.filter(x => x.sectionType === 'MOTORWAY'),
    cameras: [], weather: [], arrivalWx: null, rails: alongRoute(points, cumulative(points), RAILS, 20),
    lpg: lpgOnRoute && alongRoute(points, cumulative(points), lpgOnRoute, 2000),
    legEnds: r.legs.slice(0, -1).map(l => (legEnd += l.summary.lengthInMeters)), // where each stop is
    passes: [...closedPasses(points, new Date()), ...tollsOn(points)],
    alt: null,
    ahead: sections.filter(x => x.sectionType === 'TRAFFIC' && notable(x)).sort((a, b) => a.startPointIndex - b.startPointIndex),
    at: Date.now(), i: 0, off: 0,
  };

  const alts = choices.flatMap((c, k) => {
    if (k === n) return [];
    const f = line(c.legs.flatMap(l => l.points), '#9AA8BD', -1);
    f.properties.alt = k;
    return [f];
  });
  setRoute({ type: 'FeatureCollection', features: [...alts, ...routeFeatures(points, trip.traffic).features] });
  setTowns(driving ? [] : townsOn(TOWNS, points));

  markers.forEach(m => m.remove());
  popup?.remove(); // its incident may not be on the new route
  markers = trip.traffic.filter(notable).map(x => {
    const el = document.createElement('div');
    el.className = incidentSevere(x) ? 'incident severe' : 'incident';
    el.append(icon(incidentIcon(x)));
    el.title = incidentText(x);
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', `${incidentText(x)}, show details`);
    el.onclick = e => { e.stopPropagation(); incidentInfo(x); };
    const p = points[x.startPointIndex];
    return new maplibregl.Marker({ element: el }).setLngLat([p.longitude, p.latitude]).addTo(map);
  });

  trip.cameras = alongRoute(points, trip.cum, CAMERAS);
  if (!driving) trip.sun = lowSun(points, trip.cum, 0, trip.total, Date.now(), trip.total / (trip.time * pace()));
  showMine(false);
  showTrip(trip.total, trip.time);
  drawAlt();
  elevation(trip);
  weather(trip);
  borders(trip);
  lpgPrice().then(() => !driving && trip && showTrip(trip.total, trip.time)).catch(() => {});
  showWarn();
  $('#choices').replaceChildren(...(choices.length > 1 ? choices.map((c, k) => {
    const b = document.createElement('button');
    const time = document.createElement('b'), km = document.createElement('small');
    time.textContent = fmtDuration(c.summary.travelTimeInSeconds * pace());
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
    map.fitBounds(b, { padding: { top: 90, bottom: card.offsetHeight + 20, left: 76, right: 50 } });
  }
}
// Info bubble for an incident on the route.
let popup = null;
const facts = x => incidentFacts(x, trip.cum[x.endPointIndex] - trip.cum[x.startPointIndex], trip.cum[x.startPointIndex] - (trip.along ?? 0));
function incidentInfo(x) {
  popup?.remove();
  const box = document.createElement('div'), title = document.createElement('b'), list = document.createElement('ul');
  box.className = 'pop';
  title.className = incidentSevere(x) ? 'severe' : '';
  title.append(icon(incidentIcon(x)), incidentText(x));
  list.append(...facts(x).map(f => Object.assign(document.createElement('li'), { textContent: f })));
  box.append(title, list);
  const p = trip.points[x.startPointIndex];
  popup = new maplibregl.Popup({ offset: 20, closeButton: false, maxWidth: '260px' }).setLngLat([p.longitude, p.latitude]).setDOMContent(box).addTo(map);
}

map.on('click', 'route', e => {
  const alt = e.features[0]?.properties.alt;
  if (alt != null && !driving) pick(alt, false);
});

// Your own pace: how long your trips really took against TomTom's time when you set off (the middle of your last 20
// trips that reached the place without stops; from 5 such trips, and never more than 15% either way)
function pace() {
  const r = load('trips').filter(t => t.arrived && t.eta > t.date && t.min > 5 && (t.stages?.length ?? 1) <= 1).slice(0, 20)
    .map(t => (t.end - t.date) / (t.eta - t.date)).sort((a, b) => a - b);
  return r.length < 5 ? 1 : Math.min(1.15, Math.max(.85, r[r.length >> 1]));
}
const hhmm = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
function showTrip(metres, seconds) {
  seconds *= pace();
  const arrive = new Date(Date.now() + seconds * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const jams = trip.traffic.length;
  [$('#gleft').textContent, $('#gleftunit').textContent] = gaugeTime(seconds);
  $('#garrive').textContent = arrive;
  $('#gkm').textContent = (metres / 1000).toFixed(metres < 10000 ? 1 : 0);
  const facts = [
    trip.delay >= 60 ? [`+${fmtDuration(trip.delay)} in traffic`, 'late'] : ['No traffic delays'],
    jams && [`${jams} slowdown${jams > 1 ? 's' : ''}`],
    stops.length && [`${stops.length} stop${stops.length > 1 ? 's' : ''}`],
    tripCost(metres) && [`≈ ${tripCost(metres)} lei on LPG`],
    trip.arrivalWx && [trip.arrivalWx],
    trip.weather[0] && [wxText(trip.weather[0]), 'late'],
    trip.sun && [`Low sun in your eyes around ${hhmm(trip.sun.time)}`, 'late'],
    arriveBy && (arriveBy.leave > Date.now() ? [`Leave at ${hhmm(arriveBy.leave)} to be there by ${hhmm(arriveBy.at)}`]
      : [`Leave now: about ${fmtDuration((Date.now() - arriveBy.leave) / 1000)} late for ${hhmm(arriveBy.at)}`, 'late']),
  ].filter(Boolean);
  $('#info').replaceChildren(...facts.map(([text, cls]) => {
    const span = document.createElement('span');
    span.textContent = text;
    if (cls) span.className = cls;
    return span;
  }));
  // the driving row (like the last line of a distance sign), shared with the odometer, so updated in place
  const [n, unit] = gaugeTime(seconds);
  [$('#dleft').textContent, $('#dleftu').textContent] = [n, unit.replace(' left', '')];
  $('#deta').textContent = arrive;
  $('#dkm').textContent = Math.max(1, Math.round(metres / 1000));
}

// Altitude along the route (Open-Meteo, free, no key). Skipped quietly without signal.
async function elevation(t) {
  const s = sampleAlong(t.points, t.cum, 100);
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${s.map(p => p.latitude.toFixed(4))}&longitude=${s.map(p => p.longitude.toFixed(4))}`, { signal: AbortSignal.timeout(15000) });
    const e = (await res.json()).elevation;
    if (trip === t && Array.isArray(e)) { t.alt = e; drawAlt(); }
  } catch {}
}
// Weather along the route (Open-Meteo, free, no key): the forecast for when you'll be at each point.
const WX = { rain: 'Rain', snow: 'Snow', fog: 'Fog', storm: 'Thunderstorm' };
const wxText = w => `${WX[w.kind]} ${w.town ? `near ${w.town} ` : ''}around ${new Date(w.eta).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
async function weather(t) {
  const s = sampleAlong(t.points, t.cum, Math.min(20, Math.max(2, Math.ceil(t.total / 25000)))); // about every 25 km
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${s.map(p => p.latitude.toFixed(3))}&longitude=${s.map(p => p.longitude.toFixed(3))}&hourly=temperature_2m,weather_code,visibility&forecast_days=2&timezone=GMT`, { signal: AbortSignal.timeout(15000) });
    const all = [(await res.json())].flat();
    if (trip !== t || all.length !== s.length || !all[0]?.hourly) return;
    const samples = all.map((f, k) => {
      const at = t.total * k / (s.length - 1), eta = t.at + t.time * 1000 * k / (s.length - 1);
      const h = Math.max(0, f.hourly.time.findIndex(x => Date.parse(`${x}Z`) > eta) - 1); // the hour you'll be there
      return { at, eta, code: f.hourly.weather_code[h], vis: f.hourly.visibility?.[h] ?? Infinity, temp: f.hourly.temperature_2m[h], p: s[k] };
    });
    t.weather = weatherEvents(samples).map(w => ({ ...w, town: nearestTown(w.p) }));
    t.temps = samples.map(x => [x.at, x.temp]);
    const end = samples.at(-1);
    t.arrivalWx = `${dest.name.split(',')[0]} ${Math.round(end.temp)}°${wxKind(end.code, end.vis) ? `, ${WX[wxKind(end.code, end.vis)].toLowerCase()}` : ''}`;
    if (!driving) showTrip(t.total, t.time);
  } catch {}
}

// Border crossings on the route with their waiting time now, when the route leaves Romania (fetched at most every 4 min).
let borderList = null;
async function borders(t) {
  if (!sampleAlong(t.points, t.cum, 60).some(p => !countyAt(COUNTIES, p.longitude, p.latitude))) return;
  try {
    if (!borderList || Date.now() - borderList.t > 240000) {
      const res = await fetch('https://www.politiadefrontiera.ro/ro/traficonline/', { signal: AbortSignal.timeout(15000) });
      borderList = { t: Date.now(), list: borderWaits(await res.text()) };
    }
  } catch { return; }
  if (trip !== t) return;
  t.passes.push(...bordersOn(t.points, borderList.list).map(b => ({ name: `${b.name} border`, note: `${b.wait} wait now (Border Police)` })));
  showWarn();
}

// LPG stations along the whole route, looked up once a drive (at Go) when your car runs on LPG, for the "last LPG" lamp.
// The price monitor searches 5 km around a point, so it asks every 9 km, 6 at a time.
let lpgOnRoute = null; // [[lat, lon, brand]]
async function findLpg(t) {
  if (!car().lpg || t.total < 60000) return;
  const centres = searchCentres(t.points, t.cum, 0, Infinity), found = new Map();
  try {
    for (let k = 0; k < centres.length; k += 6)
      (await Promise.all(centres.slice(k, k + 6).map(c => gasAround(c, LPG)))).flat().forEach(s => found.set(s.id, [s.lat, s.lon, s.brand]));
  } catch { return; } // a missing stretch would look like a gap without LPG
  lpgOnRoute = [...found.values()];
  if (trip) trip.lpg = alongRoute(trip.points, trip.cum, lpgOnRoute, 2000);
}

// Trip cost on LPG: your car's use (Menu, Car) times today's LPG price around you.
const car = () => load('car', {});
function tripCost(metres) {
  const { lpg } = car(), price = load('lpgPrice', null)?.v;
  return lpg && price ? Math.round(metres / 1000 * lpg / 100 * price) : 0;
}
async function lpgPrice() {
  const old = load('lpgPrice', null);
  if (!car().lpg || !here || (old && Date.now() - old.t < 12 * 3600e3)) return;
  keepLpgPrice((await gasAround(here, LPG)).map(s => s.price).filter(Boolean));
}
const keepLpgPrice = prices => prices.length && keep('lpgPrice', { v: prices.sort((a, b) => a - b)[prices.length >> 1], t: Date.now() }); // the middle price

function drawAlt() {
  const e = trip?.alt, lo = e && Math.min(...e), hi = e && Math.max(...e);
  $('#alt').hidden = !e || hi - lo < 100; // flat route: keep the space for the map
  if ($('#alt').hidden) return;
  const pts = e.map((v, k) => `${(k / (e.length - 1) * 100).toFixed(1)},${(29 - (v - lo) / (hi - lo) * 26).toFixed(1)}`);
  $('#altpath').setAttribute('d', `M0,30L${pts.join('L')}L100,30Z`);
  $('#altmax').textContent = `${Math.round(hi)} m`;
  if (log) log.altMax = Math.max(log.altMax ?? 0, Math.round(hi));
}

// Odometer: one rolling wheel per digit. Each wheel holds 0-9 twice, so it always rolls forward (9 -> 4 goes through 0).
function setOdo(el, m) {
  const ds = odoDigits(m);
  if (!el.children.length) el.append(...[...ds].map(() => {
    const w = document.createElement('span'), s = document.createElement('span');
    w.className = 'w';
    s.className = 's';
    for (let d = 0; d < 20; d++) s.append(Object.assign(document.createElement('span'), { textContent: d % 10 }));
    w.append(s);
    return w;
  }));
  [...ds].forEach((ch, k) => {
    const s = el.children[k].firstChild, pos = +(s.dataset.p ?? 0), cur = pos % 10, d = +ch;
    if (d === cur) return;
    if (pos >= 10) { // back to the first round without animating, then roll on
      s.style.transition = 'none';
      s.style.transform = `translateY(${-cur * 5}%)`; // 20 digits in the strip: 5% each, whatever the wheel size
      s.offsetHeight;
      s.style.transition = '';
    }
    const to = d > cur ? d : 10 + d;
    s.dataset.p = to;
    s.style.transform = `translateY(${-to * 5}%)`;
  });
  el.setAttribute('aria-label', `${(m / 1000).toFixed(1)} km`);
}

// Speed: the number counts 1 by 1 to each new GPS speed (like a real needle settling); red when over the limit.
let dialLimit = null, shownKmh = null, dialAnim = 0;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
function setDial(kmh, limit) {
  dialLimit = limit;
  cancelAnimationFrame(dialAnim);
  const from = shownKmh ?? kmh, t0 = performance.now(), ms = calm.matches || kmh == null || from == null ? 0 : 900;
  const frame = now => {
    const f = ms ? Math.min(1, (now - t0) / ms) : 1;
    paintDial(kmh == null ? null : Math.round(from + (kmh - from) * f));
    if (f < 1) dialAnim = requestAnimationFrame(frame);
  };
  frame(t0);
}
function paintDial(v) {
  shownKmh = v;
  const over = dialLimit && v > dialLimit + 5; // a little leeway for GPS error
  $('#speed').textContent = v ?? '–';
  $('#dial small').textContent = over ? `+${v - dialLimit} km/h` : 'km/h';
  $('#dial').classList.toggle('over', !!over);
}

const shields = nums => (nums ?? []).slice(0, 3).map(n =>
  Object.assign(document.createElement('span'), { textContent: n, className: `shield${/^DN/.test(n) ? ' dn' : /^E\s?\d/.test(n) ? ' e' : ''}` }));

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
$('#go').onclick = () => startDrive();
function startDrive(old) {
  parkedPin?.remove();
  driving = following = true;
  document.body.classList.add('driving');
  drivingMap();
  setTowns([]); // the road ahead matters now, not the overview
  document.body.classList.remove('free');
  $('#rb').hidden = false;
  log = old ? revive(old) : { start: Date.now(), m: 0, last: null, to: dest.name, top: 0, since: Date.now(), stillSince: null,
    eta: Date.now() + trip.time * 1000, counties: new Set(), fresh: new Set(), arrived: false,
    stages: [], stage: { from: (here && nearestTown(here)) || 'Start', m: 0, t: Date.now() } };
  rec = localStorage.rec ? { app: 'Milestone', started: Date.now(), dest, stops: [...stops], fixes: [], routes: choices.map(c => [Date.now(), 'chosen', { routes: [c] }]).slice(chosen, chosen + 1) } : null;
  if (rec) recTimer = setInterval(saveRec, 60000);
  $('#odo').replaceChildren();
  setOdo($('#odo'), log.m);
  if (here) visitCounty(here);
  log.path ??= [];
  if (choices.length > 1) { choices = [choices[chosen]]; pick(0, false); } // drop the grey alternatives
  findLpg(trip);
  if (Date.now() - trip.at > 120000) refresh().catch(() => {}); // route was planned a while ago: fresh traffic
  if (here) drive(here);
  saveDrive();
  const rov = +localStorage.rovinieta;
  if (!old && rov && rov - Date.now() < 3 * 864e5) toast(rov < Date.now() ? `Your rovinietă ran out on ${rovDay()}: buy one at erovinieta.ro` : `Your rovinietă runs out on ${rovDay()}`);
}

let rerouted = 0;
function drive(c) {
  const t = trip;
  const at = locate(t.points, t.cum, c, t.i);
  t.i = at.index;

  // Off the route for 3 GPS fixes in a row: ask for a new route (at most every 20 s).
  if (at.offBy > Math.max(50, c.accuracy) && !log.arrived) { // past the end of the route at home: no new route back
    if (++t.off >= 3 && Date.now() - rerouted > 20000) {
      rerouted = Date.now();
      plan(false).catch(() => {}); // no signal: tried again 20 s later
    }
  } else t.off = 0;

  t.along = at.along;
  while (t.legEnds.length && at.along > t.legEnds[0] - 50) { // reached a stop
    endStage(stops[0]?.name ?? 'Stop');
    t.legEnds.shift();
    stops.shift();
  }

  const left = Math.max(0, t.total - at.along);
  showTrip(left, t.time * left / t.total);
  $('#elev').hidden = !t.alt;
  if (t.alt) { // the profile's samples are evenly spaced along the route
    const f = Math.min(1, at.along / t.total) * (t.alt.length - 1), k = Math.floor(f);
    $('#elev b').textContent = Math.round(t.alt[k] + ((t.alt[k + 1] ?? t.alt[k]) - t.alt[k]) * (f - k));
  }
  // a long trip in the mountains on a small phone overflows the row: the altitude gets terse, then gives way
  const row = $('#towns'), over = () => row.scrollWidth > row.clientWidth;
  row.classList.remove('tight', 'tighter');
  if (over()) row.classList.add('tight');
  if (over()) row.classList.add('tighter');

  // Speed limit, with a little leeway for GPS error.
  const kmh = c.speed != null && c.speed >= 0 ? Math.round(c.speed * 3.6) : null;
  const { kmh: limit, guess } = limitAt(t, at.index);
  $('#limit').textContent = limit;
  $('#limit').classList.toggle('guess', guess); // no sign on this road: Romania's default, shown as an estimate
  setDial(kmh, limit);

  // Trip computer and tell-tale lamps.
  setOdo($('#odo'), log.m);
  const inc = t.ahead.map(x => ({ x, d: t.cum[x.startPointIndex] - at.along })).find(o => o.d > -200 && o.d < 10000);
  const lamp = $('#linc');
  lamp.className = inc ? `lamp on${incidentSevere(inc.x) ? ' severe' : ''}` : 'lamp';
  lamp.querySelector('use').setAttribute('href', `#i-${inc ? incidentIcon(inc.x) : 'car'}`);
  lampText(lamp, inc ? incidentText(inc.x) : '', inc ? (inc.d > 0 ? fmtDistance(inc.d) : 'here') : '');
  lamp.title = inc ? incidentText(inc.x) : '';
  lamp.dataset.d = inc?.d ?? 0;
  lamp.onclick = inc ? () => toast(`${incidentText(inc.x)}: ${facts(inc.x).join(', ')}`) : null;
  const driven = Date.now() - log.since;
  $('#lbreak').classList.toggle('on', driven > BREAK_AFTER);
  lampText($('#lbreak'), 'Driving', `${Math.floor(driven / 3600e3)}:${String(Math.floor(driven / 60e3) % 60).padStart(2, '0')}`); // without a break

  const cam = t.cameras.map(x => ({ ...x, d: x.at - at.along, limit: x.v })).find(x => x.d > -30 && x.d < 1500);
  const lcam = $('#lcam');
  lcam.classList.toggle('on', !!cam);
  lampText(lcam, 'Camera', cam ? (cam.d > 30 ? fmtDistance(cam.d) : 'here') : '');
  lcam.dataset.d = cam?.d ?? 0;
  lcam.title = cam ? `Speed camera${cam.limit ? `, limit ${cam.limit} km/h` : ''}` : '';
  lcam.onclick = cam ? () => toast(lcam.title) : null;
  // Close to it (20 s away, at least 300 m): the big silent alert, red while you're over the camera's limit.
  const camAlert = $('#camalert'), camLimit = cam?.limit ?? limit, close = !!cam && cam.d < Math.max(300, (c.speed || 0) * 20);
  camAlert.hidden = !close;
  if (close) lcam.classList.remove('on'); // the alert says it bigger
  if (close) {
    $('#camdist').textContent = cam.d > 30 ? fmtDistance(cam.d) : 'here';
    $('#camlimit').textContent = camLimit ?? '';
    camAlert.classList.toggle('over', kmh != null && camLimit != null && kmh > camLimit + 5); // same leeway as the dial
  }

  // Railway crossing in the next 800 m (most have no barrier; OpenStreetMap knows which for only some).
  const rail = t.rails.find(x => x.at - at.along > -20 && x.at - at.along < 800), lrail = $('#lrail');
  lrail.classList.toggle('on', !!rail);
  lampText(lrail, 'Rail', rail ? (rail.at - at.along > 30 ? fmtDistance(rail.at - at.along) : 'here') : '');
  lrail.dataset.d = rail ? rail.at - at.along : 0;
  lrail.title = rail ? ['Railway crossing, no barrier or lights', 'Railway crossing, lights but no barrier', 'Railway crossing with a barrier'][rail.v] ?? 'Railway crossing' : '';
  lrail.onclick = rail ? () => toast(lrail.title) : null;

  // Low sun ahead in the next 10 km (worked out every 30 s for the next 30 km, at the trip's average speed).
  if (!(Date.now() - (t.sunAt ?? 0) < 30000)) Object.assign(t, { sunAt: Date.now(),
    sun: lowSun(t.points, t.cum, at.along, at.along + 30000, Date.now(), Math.max(8, t.total / (t.time * pace()))) });
  const sun = t.sun && t.sun.at - at.along < 10000 ? t.sun : null, lsun = $('#lsun');
  lsun.classList.toggle('on', !!sun);
  lampText(lsun, 'Low sun', sun ? (sun.at - at.along > 30 ? fmtDistance(sun.at - at.along) : 'now') : '');
  lsun.dataset.d = sun ? sun.at - at.along : 0;
  lsun.onclick = sun ? () => toast('The road heads into a low sun: sun visor down') : null;

  const last = lastLpg(t.lpg ?? [], at.along, t.total), llpg = $('#llpg');
  llpg.classList.toggle('on', !!last);
  lampText(llpg, 'Last LPG', last ? (last.at - at.along > 30 ? fmtDistance(last.at - at.along) : 'here') : '');
  llpg.dataset.d = last ? last.at - at.along : 0;
  llpg.title = last ? `Last LPG for ${Math.round(last.gap / 1000)} km: ${last.v}` : '';
  llpg.onclick = last ? () => toast(llpg.title) : null;

  const wx = t.weather.find(w => w.at > at.along - 2000 && w.eta - Date.now() < 30 * 60e3); // within ~30 min of driving
  const lwx = $('#lwx');
  lwx.classList.toggle('on', !!wx);
  if (wx) {
    lwx.querySelector('use').setAttribute('href', `#i-${wx.kind}`);
    lampText(lwx, wx.kind[0].toUpperCase() + wx.kind.slice(1), wx.at > at.along ? fmtDistance(wx.at - at.along) : 'now');
    lwx.title = wxText(wx);
    lwx.dataset.d = wx.at - at.along;
    lwx.onclick = () => toast(wxText(wx));
  }
  fitLamps();

  // The road you're on: TomTom names the road after each turn, so it's the one named at the last turn passed. Its number
  // comes only with the turn onto it, so a later step on the same street (a roundabout) keeps it.
  const past = t.steps.filter(x => x.routeOffsetInMeters <= at.along + 10), cur = past.at(-1);
  const nums = cur?.roadNumbers ?? past.findLast(x => cur?.street && x.street === cur.street && x.roadNumbers)?.roadNumbers;
  // Out of town it reads like a distance sign instead: the next town on the route (7000+ people) and how far.
  if (!t.signs && TOWNS.length) t.signs = alongRoute(t.points, t.cum, TOWNS.map(([n, lat, lon]) => [lat, lon, n]), 3000);
  const town = !t.urban?.some(x => x.startPointIndex <= at.index && at.index < x.endPointIndex) && t.signs?.find(x => x.at > at.along);
  const road = town ? `${town.v} ${Math.max(1, Math.round((town.at - at.along) / 1000))}`
    : cur?.street?.replace(/^Strada /, 'Str. ').replace(/^Bulevardul /, 'Bd. ') ?? '';
  if (road + nums !== t.road) {
    t.road = road + nums;
    $('#road').replaceChildren(road, ...(town ? [Object.assign(document.createElement('small'), { textContent: ' km' })] : []), ...shields(nums));
  }
  // The outside temperature where you are now (the forecast along the route), with the ice warning at 3° like a car's.
  const tp = t.temps ?? [], j = tp.findIndex(x => x[0] > at.along);
  const deg = !tp.length ? null : j < 1 ? tp.at(j)[1] : tp[j - 1][1] + (tp[j][1] - tp[j - 1][1]) * (at.along - tp[j - 1][0]) / (tp[j][0] - tp[j - 1][0]);
  // a real minus a hair apart: Barlow's short hyphen sits right on the digit
  const temp = deg == null ? '' : `${Math.round(deg)}°`.replace('-', '− '), ice = deg != null && deg <= 3;
  if (temp + ice !== t.temp) {
    t.temp = temp + ice;
    $('#temp').classList.toggle('ice', ice);
    $('#temp').title = ice ? 'Ice possible' : 'Outside temperature';
    $('#temp b').textContent = temp;
  }

  // Turn-by-turn.
  const step = t.steps.find(x => x.routeOffsetInMeters > at.along);
  if (step) {
    const dist = step.routeOffsetInMeters - at.along;
    const [n, unit] = fmtDistance(dist).split(' ');
    $('#ndist').replaceChildren(n, Object.assign(document.createElement('small'), { textContent: ` ${unit}` }));
    $('#nat').textContent = `at km ${((log.m + dist) / 1000).toFixed(1)}`; // where the odometer will be, like a rally roadbook
    $('#nmsg').textContent = step.message;
    $('#nshields').replaceChildren(...shields(step.roadNumbers));
    $('#tulip').innerHTML = tulip(step.maneuver);
    // Lane arrows for this junction, under the turn, in the last 1.5 km before it.
    const lanes = dist < 1500 && t.lanes.filter(x => t.cum[x.startPointIndex] > at.along - 20 && t.cum[x.startPointIndex] < step.routeOffsetInMeters + 50).at(-1);
    $('#lanes').hidden = !lanes;
    if (lanes) $('#lanes').innerHTML = lanes.lanes.map(laneSvg).join('');
  } else {
    $('#ndist').replaceChildren(Object.assign(document.createElement('small'), { textContent: 'Arrived' }));
    $('#nat').textContent = '';
    $('#nmsg').textContent = dest.name;
    $('#nshields').replaceChildren();
    $('#tulip').innerHTML = tulip('ARRIVE');
    $('#lanes').hidden = true;
  }
  // Arrived: at the route's end, or parked near the place (the route often runs on round a car park). The time card
  // ends when you stopped there, not when End is tapped.
  if (left < 100 || (!t.legEnds.length && distance(c, { latitude: dest.lat, longitude: dest.lon }) < 150)) {
    log.arrived = true;
    if (!log.arrivedAt || (c.speed ?? 0) > 1) Object.assign(log, { arrivedAt: Date.now(), parked: [c.latitude, c.longitude] });
  }

  glideFix(c, at);
}

// --- Smooth follow, like Google Maps: no satellite needed, just two tricks with the GPS fixes we already get ---
// 1. On the route, each fix is placed onto the route line, so the car stays on the road instead of GPS wobble.
// 2. Between fixes (about one a second) the car drives on along the route at a steady speed, like a real car: each fix
//    only sets that speed (the fix's own speed, plus whatever closes the gap to it over two seconds). So GPS wobble
//    makes it speed up or ease off a little, never jump or roll backwards. The map turns with the road ahead.
// Off the route (a wrong turn), it glides to the raw GPS position instead.
let glide = null, glideRaf = 0; // one animation loop at a time
// A finger on the map pauses the camera: moving it every frame would cancel the drag or pinch in progress.
// Looking around while driving (a drag) re-centres by itself 10 s after the last touch.
let touching = false, backTimer = null;
for (const t of ['touchstart', 'mousedown']) map.getCanvasContainer().addEventListener(t, () => { touching = true; clearTimeout(backTimer); }, { passive: true });
for (const t of ['touchend', 'touchcancel', 'mouseup']) addEventListener(t, e => {
  touching = !!e.touches?.length;
  if (!touching && driving && !following) { clearTimeout(backTimer); backTimer = setTimeout(recentre, 10000); }
}, { passive: true });
// You: a small 3D-rendered car seen from behind and above, at the map camera's angle (made with kiln + Blender, art/).
// car-turns.webp holds it turned on the spot every 5° (12 a row): turning, it shows the car's real side coming into view,
// as a car turning on the road does. Spinning one picture flat on the screen made it look like it was leaning over.
const arrow = new maplibregl.Marker({ element: Object.assign(document.createElement('div'), { className: 'car' }),
  rotationAlignment: 'viewport', pitchAlignment: 'viewport', subpixelPositioning: true }); // otherwise it moves in whole-pixel steps
Object.entries({ role: 'img', 'aria-label': 'Your car' }).forEach(([k, v]) => arrow.getElement().setAttribute(k, v)); // MapLibre calls every marker a button
function glideFix(c, at) {
  const now = performance.now(), g = glide, acc = c.accuracy ?? 0;
  // on the route within 25 m, off it past 50 m: in between it keeps what it was, so GPS hovering at the edge can't flick it
  const on = at.offBy < (g?.on ? Math.max(50, acc) : Math.max(25, acc * .6));
  // the GPS's own speed (from Doppler: steadier than position changes)
  const speed = c.speed >= 0 ? c.speed : g && g.trip === trip ? Math.max(0, (at.along - g.fix) / ((now - g.t) / 1000)) : 0;
  if (!g || g.trip !== trip) { // first fix, or a new route (its distances start again from 0)
    glide = { trip, shown: at.along, vel: speed, frame: now, bearing: map.getBearing(), zoom: map.getZoom(), lat: g?.lat ?? c.latitude, lon: g?.lon ?? c.longitude,
      dLat: 0, dLon: 0, pad: camPadding(), padNow: g?.padNow ?? camPadding(), blend: true }; // a new route: glide from where the car was drawn
    glideRaf ||= requestAnimationFrame(glideFrame);
  }
  const G = glide, gap = at.along - G.shown;
  // off the route, joining or leaving it, or a GPS leap: no racing along the line, and the car glides to its new place
  if (!on || !G.on || Math.abs(gap) > Math.max(200, speed * 3)) Object.assign(G, { shown: at.along, blend: true });
  // close the gap over 2 s while keeping the fix's speed; never backwards (ahead of the fix: just slower)
  Object.assign(G, { fix: at.along, speed, want: Math.max(0, speed + (at.along - G.shown) / 2), t: now, on, raw: c, pad: camPadding() });
  if (!on) G.blend = true; // off the route each fix corrects the guess: glide into it
}
function glideFrame(now) {
  const g = glide;
  if (!driving) { glide = null; glideRaf = 0; arrow.remove(); return; }
  if (g.trip !== trip) { // a new route (fresh traffic every 5 min, a reroute): carry on from where the car is, same speed
    const at = locate(trip.points, trip.cum, { latitude: g.lat, longitude: g.lon }); // waiting for a fix froze it, then it lurched
    Object.assign(g, { trip, shown: at.along, fix: at.along, want: g.vel, speed: g.vel, t: now, on: at.offBy < 25, blend: true });
  }
  // seconds of driving this frame: the simulator is a time-lapse, so its car smooths and accelerates like a real one, just sooner
  const dt = (now - g.frame) / 1000 * (sim?.speedUp ?? 1), k = s => 1 - Math.exp(-dt / s); // smoothing over about s seconds
  const end = trip.cum.at(-1);
  // the speed this frame: closing in on the fix for 2 s, then the fix's speed; no fix for 3 s (tunnel): ease to a stop, don't guess
  const since = (now - g.t) / 1000 * (sim?.speedUp ?? 1), want = since < 2 ? g.want : since < 3 ? g.speed : 0;
  // speed changes ease in, and no harder than a car can (4 m/s² up, 6 down): a GPS fix that cuts a corner can't make it surge
  g.vel += Math.max(-6 * dt, Math.min(4 * dt, (want - g.vel) * k(.4)));
  g.shown = Math.min(end, g.shown + g.vel * dt);
  let heading, to;
  if (g.on) {
    // The route line has sharp corners (a 90° kink at a junction, a polygon round a roundabout). The car rounds them like a
    // real one: its place is the line averaged over a few metres either side, and it points along that curve, so its nose
    // always faces where it's going instead of sliding round the kink and turning afterwards.
    const span = Math.max(6, g.vel * .8), at = s => pointAt(trip.points, trip.cum, Math.max(0, Math.min(end, g.shown + s)));
    let la = 0, lo = 0;
    for (let i = -4; i <= 4; i++) { const p = at(span * i / 4); la += p.latitude; lo += p.longitude; }
    to = { latitude: la / 9, longitude: lo / 9 };
    heading = g.shown < end - 1 ? bearing(at(-span), at(span)) : g.bearing;
  } else { // off the route: carry on from the last fix along its heading at its speed (up to 2 s), not stop-start
    const r = g.raw, moving = r.speed > 1 && Number.isFinite(r.heading), m = moving ? Math.min(since, 2) * g.speed : 0, h = r.heading * Math.PI / 180;
    to = { latitude: r.latitude + m * Math.cos(h) / 111320, longitude: r.longitude + m * Math.sin(h) / (111320 * Math.cos(r.latitude * Math.PI / 180)) };
    heading = moving ? r.heading : g.bearing;
  }
  // a jump in where the car belongs (joining the line, a new fix off it, a new route) becomes a short glide
  if (g.blend) Object.assign(g, { dLat: g.lat - to.latitude, dLon: g.lon - to.longitude, blend: false });
  const fade = 1 - k(.6), cfade = 1 - k(.5); // (before g.frame moves on: k() measures this frame)
  g.dLat *= fade; g.dLon *= fade;
  g.lat = to.latitude + g.dLat; g.lon = to.longitude + g.dLon;
  const turnBy = (from, to, f) => from + (((to - from + 540) % 360) - 180) * f;
  g.bearing = turnBy(g.bearing, heading, k(g.on ? .1 : .3)); // on the line the heading is already smooth
  g.camBearing = turnBy(g.camBearing ?? g.bearing, g.bearing, k(.6)); // the car turns first, the map follows it round
  // Junctions: zoom in from about 10 s before the next turn until just past it, like Google Maps, then back out.
  const base = 16.5 - 1.5 * Math.min(1, Math.max(0, (g.vel - 10) / 12)), turn = g.on && trip.steps.find(s => s.routeOffsetInMeters > g.shown - 25 && !/^(DEPART|STRAIGHT)/.test(s.maneuver));
  const near = turn && turn.routeOffsetInMeters - g.shown < Math.max(150, g.vel * 10);
  g.zoom += ((near ? Math.min(base + 1, 17.5) : base) - g.zoom) * k(near ? 1.2 : 2); // in a little quicker than out
  // grey behind the car, twice a second (plenty under the car); not while it glides to a new place, or the grey would run ahead
  if (g.on && now - (g.drawn ?? 0) > 500 && Math.abs(g.shown - (g.drawnAt ?? -1)) > 1 && Math.abs(g.dLat) + Math.abs(g.dLon) < 2e-5) { g.drawn = now; g.drawnAt = g.shown; showDriven(g.shown); }
  for (const side of ['top', 'bottom']) g.padNow[side] += (g.pad[side] - g.padNow[side]) * k(.3); // the panels changing height: ease
  g.frame = now;
  // jumpTo every frame also ends the locate button's own follow mode, which would pull the camera to the raw GPS
  // the camera eases onto the car when it starts following (Go, Re-centre) instead of jumping there
  if (following && !g.following) { // far away (Go from the route overview): jump there and let the zoom ease in instead
    const c = map.getCenter(), near = Math.abs(c.lat - g.lat) + Math.abs(c.lng - g.lon) < .02;
    Object.assign(g, near ? { cLat: c.lat - g.lat, cLon: c.lng - g.lon } : { cLat: 0, cLon: 0 });
  }
  g.following = following;
  g.cLat = (g.cLat ?? 0) * cfade; g.cLon = (g.cLon ?? 0) * cfade;
  // Battery: stopped at lights or parked, nothing moves, so nothing is redrawn (the map only repaints when asked to)
  const cam = [g.lon + g.cLon, g.lat + g.cLat, g.camBearing, g.zoom, g.padNow.top, g.padNow.bottom, g.bearing, map.getBearing(), following && !touching];
  const still = g.cam && arrow.getElement().isConnected && cam.every((v, i) => Math.abs(v - g.cam[i]) < [1e-7, 1e-7, .02, .001, .5, .5, .02, .02, .5][i]);
  if (!still) {
    g.cam = cam;
    const turn = ((g.bearing - map.getBearing()) % 360 + 360) % 360, pic = Math.round(turn / 5) % 72; // to the right of straight up
    arrow.setLngLat([g.lon, g.lat]).setRotation(((turn - pic * 5 + 180) % 360) - 180); // the last ±2.5° turn the picture: no steps
    if (pic !== g.pic) { g.pic = pic; arrow.getElement().style.backgroundPosition = `${-(pic % 12) * 69}px ${-Math.floor(pic / 12) * 56}px`; }
    if (!arrow.getElement().isConnected) arrow.addTo(map);
  }
  if (following && !touching && !still) map.jumpTo({ center: [g.lon + g.cLon, g.lat + g.cLat], bearing: g.camBearing, pitch: 50, zoom: g.zoom, padding: { ...g.padNow } });
  glideRaf = requestAnimationFrame(glideFrame);
}

// Too many lamps for the row: the farthest lamps keep only their icon.
// Lamps say what they are ("Fog 25 km") while the row has room; when it fills, the farthest drop the word first,
// then their distance too (the nearest always keeps its distance).
function lampText(lamp, word, value) {
  lamp.querySelector('span').replaceChildren(Object.assign(document.createElement('em'), { textContent: `${word} ` }), value);
}
function fitLamps() {
  const row = $('#lamps'), lamps = [...row.querySelectorAll('.lamp.on')].sort((a, b) => (+a.dataset.d || 0) - (+b.dataset.d || 0));
  const fits = () => row.scrollWidth <= row.clientWidth;
  lamps.forEach(l => l.classList.remove('mid', 'short'));
  for (const l of [...lamps].reverse()) { if (fits()) return; l.classList.add('mid'); }
  for (const l of lamps.slice(1).reverse()) { if (fits()) return; l.classList.add('short'); }
}

function camPadding() {
  const top = $('#rb').offsetHeight, bottom = card.offsetHeight, room = Math.max(0, innerHeight - top - bottom);
  return { top: top + room * 0.55, bottom, left: 0, right: 0 };
}

// Dragging the map while driving stops the camera following you until you tap Re-centre (or wait 10 s).
map.on('dragstart', () => {
  if (!driving) return;
  following = false;
  document.body.classList.add('free');
});
function recentre() {
  clearTimeout(backTimer);
  following = true; // the glide loop brings the camera back on the next frame
  document.body.classList.remove('free');
}
$('#centre').onclick = recentre;

$('#clear').onclick = () => endDrive();
function endDrive(end = Date.now()) {
  let done = null;
  if (log?.arrivedAt) end = Math.min(end, log.arrivedAt);
  popup?.remove();
  if (log && log.m > 300) {
    endStage(log.arrived ? log.to : (here && nearestTown(here)) || 'End', end);
    done = { to: log.to, date: log.start, end, km: log.m / 1000, min: (end - log.start) / 60000, top: Math.round(log.top),
      counties: [...log.counties], fresh: [...log.fresh], stages: log.stages, arrived: log.arrived, eta: log.eta, altMax: log.altMax,
      cost: tripCost(log.m), parked: log.parked ?? (here && [here.latitude, here.longitude]) };
    if (!sim) keep('trips', [done, ...load('trips')].slice(0, 100)); // pretend drives show the time card but aren't kept
    if (!sim && log.path?.length > 1) try { keep('roads', [...load('roads'), log.path]); } catch { logError('Your roads: phone storage full'); }
  }
  lpgOnRoute = arriveBy = null;
  if (rec) { saveRec(); clearInterval(recTimer); rec = null; }
  log = dest = trip = null;
  stops = [];
  choices = [];
  driving = false;
  document.body.classList.remove('driving', 'free');
  drivingMap();
  $('#rb').hidden = $('#offer').hidden = $('#camalert').hidden = true;
  clearInterval(timer);
  markers.forEach(m => m.remove());
  markers = [];
  setRoute(routeFeatures([]));
  setDriven(routeFeatures([]));
  setTowns([]);
  map.easeTo({ pitch: 0, bearing: 0, padding: { top: 0, bottom: 0, left: 0, right: 0 } });
  card.hidden = true;
  q.value = '';
  lock?.release();
  lock = null;
  delete localStorage.active;
  if (done) summary(done);
}

// End-of-trip summary as a rally time card on paper. Also opens from Trips.
function summary(t) {
  const el = (tag, text = '', cls = '') => Object.assign(document.createElement(tag), { textContent: text, className: cls });
  const hm = min => `${Math.floor(Math.round(min) / 60)}:${String(Math.round(min) % 60).padStart(2, '0')}`;
  const avg = (km, min) => (min > 0.5 ? String(Math.round(km / (min / 60))) : '–');
  const row = (cells, cls = '', tag = 'td') => {
    const tr = el('tr', '', cls);
    tr.append(...cells.map((c, i) => el(tag, c, tag === 'td' && i === 1 ? 'k' : '')));
    return tr;
  };
  const stages = t.stages ?? [], breaks = t.min - stages.reduce((sum, s) => sum + s.min, 0);
  const late = Math.round((t.end - t.eta) / 60000);
  const day = new Date(t.date).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });

  const table = el('table', '', 'tc');
  table.append(
    row(['Stage', 'km', 'time', 'avg'], '', 'th'),
    ...stages.map(s => row([s.from === s.to ? `Around ${s.from}` : `${s.from} to ${s.to}`, s.km.toFixed(1), hm(s.min), avg(s.km, s.min)])),
    ...(breaks >= 1 && stages.length ? [row(['Breaks', '', hm(breaks), ''], 'dim')] : []),
    row(['Total', t.km.toFixed(1), hm(t.min), avg(t.km, t.min)], 'tot'),
  );
  const card = el('li');
  card.append(table);
  if (t.arrived) {
    const stamp = el('div', '', 'stamp');
    stamp.append(...(late ? [`${Math.abs(late)} min`, el('br'), late > 0 ? 'late' : 'early'] : ['On', el('br'), 'time']));
    card.append(stamp);
  }
  const foot = [
    t.top > 5 && `Top ${t.top} km/h`,
    t.altMax && `highest point ${t.altMax} m`,
    t.cost && `LPG ≈ ${t.cost} lei`,
  ].filter(Boolean).join(', ');
  const counties = t.counties?.length && `Counties: ${t.counties.map(c => (t.fresh?.includes(c) ? `${c} (new)` : c)).join(', ')}`;
  sheet('Time card', [
    el('li', `${stages[0]?.from ?? 'Start'} to ${t.to}, ${day.replace(/ /g, ' ')}`, 'sub'), // keep the date on one line
    card,
    (foot || counties) && el('li', [foot, counties].filter(Boolean).join('\n'), 'foot'),
    t.parked && listItem([icon('car', 'lead'), 'Where you parked'], 'Shows the spot on the map', () => showParked(t.parked)),
  ].filter(Boolean), 'paper');
}
// Your roads: every drive's path (kept since Dec 2026), drawn on the map until the next route.
let mineData = routeFeatures([]);
function showMine(on) {
  if (!on && !mineData.features.length) return;
  const roads = on ? load('roads') : [];
  mineData = { type: 'FeatureCollection', features: roads.map(r => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: r.map(([la, lo]) => [lo, la]) } })) };
  map.getSource('mine')?.setData(mineData);
  if (!roads.length) return;
  const all = roads.flat();
  map.fitBounds([[Math.min(...all.map(p => p[1])), Math.min(...all.map(p => p[0]))], [Math.max(...all.map(p => p[1])), Math.max(...all.map(p => p[0]))]], { padding: 60, maxZoom: 15 });
}
let parkedPin = null;
function showParked([lat, lon]) {
  $('#sheet').close();
  parkedPin?.remove();
  parkedPin = new maplibregl.Marker({ element: Object.assign(document.createElement('div'), { className: 'parked', textContent: 'P', title: 'Where you parked' }) })
    .setLngLat([lon, lat]).addTo(map);
  map.flyTo({ center: [lon, lat], zoom: 17 });
}

// Romania's counties, the ones you've been to filled in.
function countyMap(seen, roads = []) {
  const x = lon => ((lon - 20.2) * 69.6).toFixed(0), y = lat => ((48.3 - lat) * 100).toFixed(0);
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 670 470');
  svg.setAttribute('class', 'ro');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Counties visited: ${seen.join(', ') || 'none yet'}`);
  for (const c of COUNTIES) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', c.rings.map(r => `M${r.map(([lo, la]) => `${x(lo)},${y(la)}`).join('L')}Z`).join(''));
    if (seen.includes(c.name)) p.setAttribute('class', 'on');
    svg.append(p);
  }
  for (const r of roads) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', `M${r.map(([la, lo]) => `${x(lo)},${y(la)}`).join('L')}`);
    p.setAttribute('class', 'road');
    svg.append(p);
  }
  return svg;
}

// --- Card buttons ---
// Arrive by a time: TomTom says when to leave for it, with the traffic it expects then, and your own pace on top.
let arriveBy = null; // { at, leave } in ms
$('#arrive').onclick = async () => {
  const m = prompt('Arrive by what time? (for example 18:30)', '')?.trim().match(/^(\d{1,2})[:.](\d{2})$/);
  if (!m || +m[1] > 23 || +m[2] > 59) return;
  const at = new Date();
  at.setHours(+m[1], +m[2], 0, 0);
  if (at < Date.now()) at.setDate(at.getDate() + 1); // already past today: tomorrow
  const t = trip, pad = n => String(n).padStart(2, '0');
  let seconds = t.time;
  try { // local time with no offset: TomTom takes it in the destination's time zone, Romania's
    const data = await api(`routing/1/calculateRoute/${routeLocs(here || await currentPosition())}/json?traffic=true&routeRepresentation=summaryOnly&arriveAt=${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}:00`);
    seconds = data.routes[0].summary.travelTimeInSeconds;
  } catch {} // no answer: today's traffic instead
  if (trip !== t) return;
  arriveBy = { at: +at, leave: +at - seconds * pace() * 1000 };
  showTrip(t.total, t.time);
  toast(arriveBy.leave > Date.now() ? `Leave at ${hhmm(arriveBy.leave)}` : 'Leave now, you’ll be a little late');
};

$('#save').onclick = () => {
  const name = prompt('Save this place as (e.g. Home):', dest.name)?.trim();
  if (!name) return;
  keep('places', [...load('places').filter(p => p.name !== name), { ...dest, name }]);
  toast(`Saved as ${name}`);
  $('#save').classList.add('on');
};

// Fuel: stations with both petrol and LPG in the next 50 km, with today's prices from the
// Competition Council's price monitor (monitorulpreturilor.info). It has no public API docs:
// shortcut: undocumented backend of its own map, if it changes this breaks; it searches 5 km around a point at most.
const PETROL = 11, LPG = 31; // its catalogue ids: Benzină standard, GPL
async function gasAround(p, product) {
  const res = await fetch(`https://monitorulpreturilor.info/pmonsvc/Gas/GetGasItemsByLatLon?lat=${p.latitude}&lon=${p.longitude}&buffer=5000&CSVGasCatalogProductIds=${product}&OrderBy=dist`, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`Fuel prices: error ${res.status}`);
  const xml = new DOMParser().parseFromString(await res.text(), 'text/xml');
  const kid = (el, ...path) => path.reduce((e, n) => e && [...e.children].find(c => c.localName === n), el)?.textContent?.trim();
  const price = {};
  for (const g of xml.getElementsByTagName('GasProduct')) {
    const id = kid(g, 'Stationid'), v = +kid(g, 'Price');
    if (v > 0) price[id] = Math.min(price[id] ?? Infinity, v);
  }
  return [...xml.getElementsByTagName('GasStation')].map(s => ({
    id: kid(s, 'Id'),
    brand: (kid(s, 'Network', 'Name') || kid(s, 'Name')).replace(/ (România|Romania|Petrol Stations)\b.*$/i, ''),
    addr: kid(s, 'Addr', 'Addrstring'),
    lat: +kid(s, 'Addr', 'Location', 'Lat'), lon: +kid(s, 'Addr', 'Location', 'Lon'),
    price: price[kid(s, 'Id')],
  }));
}

$('#fuel').onclick = async () => {
  toast('Looking for petrol and LPG…');
  const centres = searchCentres(trip.points, trip.cum, trip.i);
  let lists;
  try {
    lists = await Promise.all(centres.flatMap(c => [gasAround(c, PETROL), gasAround(c, LPG)]));
  } catch (e) { return toast(`${e.message.startsWith('Fuel') ? e.message : 'Fuel prices: no answer'}, try again`); }
  const all = new Map();
  lists.forEach((list, k) => list.forEach(s => {
    const had = all.get(s.id) ?? { ...s, petrol: null, lpg: null };
    had[k % 2 ? 'lpg' : 'petrol'] = s.price ?? had[k % 2 ? 'lpg' : 'petrol'];
    all.set(s.id, had);
  }));
  const found = fuelAhead([...all.values()], trip.points, trip.cum, trip.i);
  const lei = v => `${v.toFixed(2)} lei`, cheapest = Math.min(...found.map(s => s.lpg));
  keepLpgPrice(found.map(s => s.lpg));
  sheet('Petrol and LPG ahead', found.length ? found.map(s => listItem(
    found.length > 1 && s.lpg === cheapest ? [s.brand, ' ', Object.assign(document.createElement('small'), { textContent: 'cheapest LPG', className: 'cheap' })] : s.brand,
    [`In ${fmtDistance(s.ahead)}`, s.offBy > 300 && `${fmtDistance(s.offBy)} off the route`, `petrol ${lei(s.petrol)}`, `LPG ${lei(s.lpg)}`, s.addr].filter(Boolean).join(', '),
    () => addStop({ name: `${s.brand}, ${s.addr || 'fuel'}`, lat: s.lat, lon: s.lon }),
  )) : [listItem('No station with both petrol and LPG', 'None within 5 km of your route in the next 50 km')]);
};

// A place's sheet: what it is, its opening hours this week, and Directions / Add as a stop.
function placeSheet(p) {
  const h = hoursText(p.hours), rows = [];
  if (h) {
    const li = listItem([icon('clock', 'lead'), h.status], h.days.map(([d, t]) => `${d}  ${t}`).join('\n'));
    li.querySelector('small').className = 'hours';
    rows.push(li);
  } else rows.push(listItem([icon('clock', 'lead'), 'Opening hours not known'], p.kind));
  rows.push(listItem([icon('recenter', 'lead'), 'Directions'], dest ? 'Instead of the current route' : p.address, () => { $('#sheet').close(); go({ name: p.name, lat: p.lat, lon: p.lon }); }));
  if (dest) rows.push(listItem([icon('plus', 'lead'), 'Add as a stop'], 'On the way to ' + dest.name, () => addStop({ name: p.name, lat: p.lat, lon: p.lon })));
  if (p.phone) rows.push(listItem([icon('share', 'lead'), `Call ${p.phone}`], null, () => (location.href = `tel:${p.phone.replace(/[^+\d]/g, '')}`)));
  sheet(p.name, rows);
}
const fromTomTom = r => ({ name: r.poi?.name ?? r.address?.freeformAddress, lat: r.position.lat, lon: r.position.lon, kind: r.poi?.categories?.[0]?.replace(/^./, c => c.toUpperCase()),
  hours: r.poi?.openingHours, phone: r.poi?.phone, address: r.address?.freeformAddress, away: r.dist });

// Places to visit (castles, caves, parks, zoos, viewpoints...) within 10 km of you, from TomTom.
// TomTom's category numbers are looked up by name once, with the key, and kept.
async function sightCategories() {
  if (!load('sightCats').length) keep('sightCats', pickCategories((await api(`search/2/poiCategories.json?language=${LANG}`)).poiCategories ?? []));
  if (!load('sightCats').length) throw new Error('TomTom has no categories for places to visit'); // never search every shop instead
  return load('sightCats');
}
$('#sights').onclick = async () => {
  const p = here ?? trip.points[trip.i ?? 0];
  toast('Looking for places to visit within 10 km…');
  let found;
  try {
    const cats = await sightCategories();
    found = (await api(`search/2/nearbySearch/.json?lat=${p.latitude}&lon=${p.longitude}&radius=10000&limit=100&categorySet=${cats.map(c => c.id).join(',')}&openingHours=nextSevenDays&language=${LANG}`))
      .results.map(fromTomTom).sort((a, b) => a.away - b.away);
  } catch (e) { return toast(e.message); }
  sheet('Places to visit nearby', found.length ? found.map(s => listItem(s.name, [s.kind, `${fmtDistance(s.away)} away`, hoursText(s.hours)?.status].filter(Boolean).join(', '),
    () => placeSheet(s))) : [listItem('Nothing found', 'No castles, caves, parks, zoos or viewpoints within 10 km')]);
};

// The map's own places (shops, cafés, guesthouses...): a tap opens their sheet, with hours from TomTom when it knows them.
map.on('click', async e => {
  if (driving) return;
  const layers = ['poi_r20', 'poi_r7', 'poi_r1', 'poi_transit'].filter(id => map.getLayer(id)), { x, y } = e.point;
  const f = layers.length && map.queryRenderedFeatures([[x - 16, y - 16], [x + 16, y + 16]], { layers }).find(f => f.properties.name); // a finger-sized area
  if (!f) return;
  const [lon, lat] = f.geometry.coordinates, name = f.properties['name:ro'] || f.properties.name;
  const kind = String(f.properties.subclass || f.properties.class || '').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
  let r = null;
  try { r = (await api(`search/2/search/${encodeURIComponent(name)}.json?lat=${lat}&lon=${lon}&radius=400&limit=1&openingHours=nextSevenDays&language=${LANG}`)).results?.[0]; } catch {}
  placeSheet({ name, lat, lon, kind, ...(r && { hours: r.poi?.openingHours, phone: r.poi?.phone, address: r.address?.freeformAddress }) });
});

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
  const trips = load('trips'), seen = Object.keys(seenCounties());
  const head = document.createElement('li');
  head.className = 'plain';
  head.append(countyMap(seen, load('roads')), `${seen.length} of 42 counties, ${Math.round(trips.reduce((s, t) => s + t.km, 0))} km driven with Milestone`);
  const roads = load('roads').length && listItem([icon('recenter', 'lead'), mineData.features.length ? 'Hide your roads' : 'Your roads on the map'],
    'Every road you’ve driven with the app, in amber', () => { $('#sheet').close(); showMine(!mineData.features.length); });
  sheet('Trips', [head, ...(roads ? [roads] : []), ...(trips.length ? trips.map(t => listItem(t.to, [
    new Date(t.date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }),
    `${t.km.toFixed(1)} km`, fmtDuration(t.min * 60), `${Math.round(t.km / (t.min / 60))} km/h average`,
  ].join(', '), t.stages && (() => summary(t)))) : [listItem('No trips yet', 'A trip is saved when you tap End after driving')])]);
}
function setCar() {
  const ask = (what, now) => {
    const v = parseFloat(prompt(`${what} use, litres per 100 km:`, now ?? '')?.replace(',', '.'));
    return v > 0 && v < 40 ? v : now;
  };
  const c = car();
  keep('car', { lpg: ask('LPG', c.lpg), petrol: ask('Petrol', c.petrol) });
  if (trip && !driving) showTrip(trip.total, trip.time);
  $('#menu').onclick();
}
const carText = () => (car().lpg ? `LPG ${car().lpg} L, petrol ${car().petrol ?? '?'} L per 100 km` : 'Add your fuel use for trip costs');

// Drive recorder: GPS fixes and TomTom's routes during a drive, to replay it on a computer and fix what went wrong.
let rec = null, recTimer = null;
async function saveRec() {
  if (!rec) return;
  const body = JSON.stringify({ ...rec, errors: load('errors') }), name = `drive-${rec.started}.json`; // now: End clears rec while we wait for the cache
  try {
    const c = await caches.open('drum-rec');
    await c.put(name, new Response(body, { headers: { 'Content-Type': 'application/json' } }));
    for (const old of (await c.keys()).slice(0, -10)) await c.delete(old); // the 10 latest drives; keys come oldest first
  } catch {}
}
let recFiles = []; // loaded when the menu opens: iPhone only allows sharing right after a tap, with no waiting in between
async function loadRec() {
  const c = await caches.open('drum-rec').catch(() => null);
  recFiles = c ? await Promise.all((await c.keys()).map(async k => {
    const t = +k.url.match(/drive-(\d+)/)?.[1] || Date.now();
    const at = new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace('T', '-').replace(':', '');
    return new File([await (await c.match(k)).blob()], `milestone-drive-${at}.json`, { type: 'application/json' });
  })) : [];
}
function sendRec() {
  if (!recFiles.length) return toast('No drive recorded yet');
  shareFile(...recFiles).catch(() => {});
}
// The share sheet (save to Files, AirDrop, mail), or a download on a computer.
function shareFile(...files) {
  if (navigator.canShare?.({ files })) return navigator.share({ files });
  for (const file of files) Object.assign(document.createElement('a'), { href: URL.createObjectURL(file), download: file.name }).click();
  return Promise.resolve();
}

// Backup: Safari deletes a website's saved data after 7 days without a visit, so everything can go to a file and back.
function backup() {
  const data = Object.fromEntries(Object.entries(localStorage).filter(([k]) => k !== 'active'));
  const file = new File([JSON.stringify({ app: 'Milestone', at: Date.now(), data })], `milestone-backup-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' });
  shareFile(file).then(() => { localStorage.backupAt = Date.now(); toast('Backed up'); }, () => {});
}
function restore() {
  const pick = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json' });
  pick.onchange = async () => {
    let b = null;
    try { b = JSON.parse(await pick.files[0].text()); } catch {}
    if (!['Milestone', 'Drum'].includes(b?.app) || !b.data || typeof b.data !== 'object') return toast('That file isn’t a Milestone backup'); // backups from before the rename say Drum
    if (!confirm(`Replace the trips and settings on this phone with the backup from ${new Date(b.at).toLocaleDateString()}?`)) return;
    localStorage.clear();
    for (const [k, v] of Object.entries(b.data)) if (typeof v === 'string') localStorage[k] = v;
    location.reload();
  };
  pick.click();
}
// The road vignette: the day it runs out, for a reminder when you set off (Go) in its last 3 days or after.
const rovDay = () => new Date(+localStorage.rovinieta).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const rovText = () => (!localStorage.rovinieta ? 'Add the day it runs out, for a reminder' : `${+localStorage.rovinieta < Date.now() ? 'Ran out' : 'Valid until'} ${rovDay()}`);
function setRov() {
  const v = prompt('Rovinietă valid until (day.month.year), empty to remove:', localStorage.rovinieta ? new Date(+localStorage.rovinieta).toLocaleDateString('ro-RO') : '');
  if (v == null) return;
  const m = /^\s*(\d{1,2})\D(\d{1,2})\D(\d{4})\s*$/.exec(v);
  if (m) localStorage.rovinieta = new Date(+m[3], m[2] - 1, +m[1], 23, 59, 59).getTime(); // valid to the end of that day
  else if (!v.trim()) delete localStorage.rovinieta;
  else return toast('Write the date like 31.12.2027');
  $('#menu').onclick();
}
const backupText = () => (localStorage.backupAt ? `Last one ${new Date(+localStorage.backupAt).toLocaleDateString([], { day: 'numeric', month: 'short' })}` : 'Saves trips and settings to a file');
$('#menu').onclick = () => (loadRec(), sheet('Milestone', [
  listItem([icon('clock', 'lead'), 'Trips'], `${load('trips').length} saved`, showTrips),
  listItem([icon('car', 'lead'), 'Car'], carText(), setCar),
  listItem([icon('key', 'lead'), 'Rovinietă'], rovText(), setRov),
  listItem([icon('rec', 'lead'), 'Record my drives'], localStorage.rec ? 'On: the next drives are recorded' : 'Off', () => {
    if (localStorage.rec) delete localStorage.rec; else localStorage.rec = '1';
    $('#menu').onclick();
  }),
  listItem([icon('share', 'lead'), 'Send recorded drives'], 'The last 10, as files to replay on a computer', sendRec),
  listItem([icon('share', 'lead'), 'Back up'], backupText(), backup),
  listItem([icon('download', 'lead'), 'Restore a backup'], 'Replaces what’s on this phone', restore),
  listItem([icon('sim', 'lead'), 'Debug'], sim ? 'Pretending: GPS is simulated' : 'Pretend position and drives', showDebug),
  listItem([icon('key', 'lead'), 'TomTom key'], localStorage.tomtomKey ? 'Added' : 'Not added yet', () => { $('#sheet').close(); askKey(); }),
]));

// Debug: a pretend position and drive, to try routes and the driving screen from anywhere.
// The fake fixes go through onFix like real GPS, so everything downstream behaves as on the road.
let sim = null;
const realNow = Date.now;
function simOn(at) {
  sim ??= { speedUp: 4, paused: false, wrong: 0, ahead: 0, timer: setInterval(simTick, 1000 / 4), // a fix per pretend second, like GPS
    dot: new maplibregl.Marker({ element: Object.assign(document.createElement('div'), { className: 'simdot' }) }) };
  // The pretend clock runs as fast as the pretend car, so averages, arrival times and the break reminder match the drive.
  // shortcut: replaces Date.now app-wide while simulating, fine for a debug tool
  Date.now = () => realNow() + (sim?.ahead ?? 0);
  sim.pos = { latitude: at.lat, longitude: at.lng, heading: 0 };
  sim.dot.setLngLat(at).addTo(map);
  document.body.classList.add('sim');
  simTick();
}
function simOff() {
  clearInterval(sim.timer);
  sim.dot.remove();
  Date.now = realNow;
  sim = null;
  document.body.classList.remove('sim');
}
function simTick() {
  const t = trip, p = sim.pos;
  let speed = 0;
  if (driving) sim.ahead += 1000 - 1000 / sim.speedUp; // each tick is a pretend second; time passes while stopped too
  if (driving && t && !sim.paused) {
    const at = locate(t.points, t.cum, p, t.i), end = t.cum.at(-1);
    speed = end - at.along > 5 ? limitAt(t, at.index).kmh / 3.6 : 0; // at the speed limit, stopped at the destination
    if (sim.wrong > 0) { // a wrong turn: drive straight on, off the road
      sim.wrong--;
      const h = p.heading * Math.PI / 180, m = Math.max(speed, 30);
      p.latitude += m * Math.cos(h) / 111320;
      p.longitude += m * Math.sin(h) / (111320 * Math.cos(p.latitude * Math.PI / 180));
    } else Object.assign(p, pointAt(t.points, t.cum, Math.min(end, at.along + speed)));
  }
  sim.dot.setLngLat([p.longitude, p.latitude]);
  onFix({ coords: { ...p, accuracy: 5, altitude: null, speed } });
}
$('#debug').onclick = () => showDebug(); // the menu is hidden while driving
function showDebug() {
  const errs = load('errors');
  sheet('Debug', [
    listItem([icon('recenter', 'lead'), sim ? 'Move me to the map centre' : 'Pretend I’m at the map centre'],
      'Real GPS is ignored until you go back to it', () => { simOn(map.getCenter()); $('#sheet').close(); toast('You’re at the map centre now'); }),
    ...(sim ? [
      listItem([icon('car', 'lead'), `Drive at ${sim.speedUp}× speed`], 'Pick a route and tap Go: it drives itself at the speed limit. Tap to change', () => { sim.speedUp = { 1: 4, 4: 16, 16: 1 }[sim.speedUp]; clearInterval(sim.timer); sim.timer = setInterval(simTick, 1000 / sim.speedUp); showDebug(); }),
      listItem([icon('clock', 'lead'), sim.paused ? 'Resume driving' : 'Pause driving'], 'Stands still, as at traffic lights', () => { sim.paused = !sim.paused; showDebug(); }),
      listItem([icon('alert', 'lead'), 'Take a wrong turn'], 'While driving: leaves the route to test rerouting', () => { sim.wrong = 8; sim.pos.heading = (sim.pos.heading + 90) % 360; $('#sheet').close(); }),
      listItem([icon('close', 'lead'), 'Back to real GPS'], 'Stops pretending', () => { simOff(); $('#sheet').close(); toast('Using real GPS again'); }),
    ] : []),
    listItem([icon('alert', 'lead'), 'Error log'], errs.length ? `${errs.length} saved, last: ${errs[0][1]}` : 'No errors so far',
      errs.length ? () => sheet('Error log', [
        listItem([icon('close', 'lead'), 'Clear the log'], 'To see if new errors still appear', () => { localStorage.removeItem('errors'); $('#sheet').close(); toast('Error log cleared'); }),
        ...errs.map(([t, m]) => listItem(m, new Date(t).toLocaleString()))]) : null),
  ]);
}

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
  if (document.hidden) { hiddenAt = Date.now(); saveDrive(); }
  else if (!dest && Date.now() - hiddenAt > 60000) location.reload();
});

if ('serviceWorker' in navigator) {
  const hadOne = !!navigator.serviceWorker.controller; // the very first install isn't an update
  navigator.serviceWorker.register('sw.js');
  navigator.storage?.persist?.(); // asks iOS not to clear the app's data when the phone runs low on space
  // A new version finished downloading and took over: reload into it, unless a route is open (then next time).
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadOne && !dest) location.reload(); });
}

// On opening: a drive Safari interrupted (in the last 6 hours), else a backup reminder every week once you have trips.
let active = null;
try { active = load('active', null); } catch {} // damaged: just don't offer it
if (active && Date.now() - active.at < 6 * 3600e3) {
  sheet('Drive in progress', [
    listItem([icon('car', 'lead'), `Continue to ${active.dest.name}`], `${(active.log.m / 1000).toFixed(1)} km driven so far`, async () => {
      $('#sheet').close();
      dest = active.dest;
      stops = active.stops;
      q.value = dest.name;
      await start();
      if (trip) startDrive(active.log);
    }),
    listItem([icon('close', 'lead'), 'End it'], 'Keeps the trip so far and shows its time card', () => {
      $('#sheet').close();
      dest = active.dest;
      log = revive(active.log);
      endDrive(active.at);
    }),
  ]);
} else if (load('trips').length && Date.now() - (+localStorage.backupAt || 0) > 14 * 864e5 && Date.now() - (+localStorage.nagAt || 0) > 7 * 864e5) {
  localStorage.nagAt = Date.now();
  setTimeout(() => toast('Back up your trips: Menu, then Back up'), 3000);
}

// TomTom magnitudeOfDelay: 0 unknown, 1 minor, 2 moderate, 3 major, 4 closure/undefined
const TRAFFIC_COLORS = ['#f97316', '#facc15', '#f97316', '#dc2626', '#7f1d1d'];

export const line = (points, color, z) => ({
  type: 'Feature',
  properties: { color, z },
  geometry: { type: 'LineString', coordinates: points.map(p => [p.longitude, p.latitude]) },
});

// Route as blue line, with slow/closed parts drawn on top in traffic colours.
export function routeFeatures(points, sections = []) {
  const traffic = sections
    .filter(s => s.sectionType === 'TRAFFIC' && s.endPointIndex > s.startPointIndex)
    .map(s => line(points.slice(s.startPointIndex, s.endPointIndex + 1), TRAFFIC_COLORS[s.magnitudeOfDelay ?? 0], 1));
  return { type: 'FeatureCollection', features: [line(points, '#3D7EFF', 0), ...traffic] };
}

export function fmtDuration(seconds) {
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export const fmtDistance = m => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;

// shortcut: flat-earth maths, accurate enough over the few hundred metres between route points
const R = 6371000, RAD = Math.PI / 180;
const xy = (p, lat0) => [p.longitude * RAD * R * Math.cos(lat0 * RAD), p.latitude * RAD * R];

// Metres from the start of the route to each point.
export function cumulative(points) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = xy(points[i - 1], points[i].latitude), [bx, by] = xy(points[i], points[i].latitude);
    cum.push(cum[i - 1] + Math.hypot(bx - ax, by - ay));
  }
  return cum;
}

// Nearest spot on the route to `pos`: how far along it is, and how far off it we are.
// Searches forward from `from` and stops 2 km ahead once it has a match,
// so a road the route uses twice matches the pass we're on.
export function locate(points, cum, pos, from = 0) {
  const lat0 = pos.latitude, [px, py] = xy(pos, lat0);
  let best = { index: from, along: cum[from] ?? 0, offBy: Infinity };
  for (let i = Math.max(0, from - 2); i < points.length - 1; i++) {
    if (cum[i] - cum[from] > 2000 && best.offBy < 50) break;
    const [ax, ay] = xy(points[i], lat0), [bx, by] = xy(points[i + 1], lat0);
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
    const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
    if (d < best.offBy) best = { index: i, along: cum[i] + t * (cum[i + 1] - cum[i]), offBy: d };
  }
  return best;
}

export const distance = (a, b) => {
  const [ax, ay] = xy(a, a.latitude), [bx, by] = xy(b, a.latitude);
  return Math.hypot(bx - ax, by - ay);
};

// shortcut: TPEG cause codes TomTom puts in traffic sections, only the common ones; the rest fall back to the category
const CAUSES = { 2: 'Accident', 5: 'Road blocked', 6: 'Slippery road', 10: 'Object on the road', 11: 'Animals on the road', 13: 'Broken-down vehicle', 14: 'Wrong-way driver', 15: 'Rockfall' };
const CATEGORIES = { JAM: 'Traffic jam', ROAD_WORK: 'Road works', ROAD_CLOSURE: 'Road closed' };
export const incidentText = s => CAUSES[s.tec?.causes?.[0]?.mainCauseCode] ?? CATEGORIES[s.simpleCategory] ?? 'Incident';
export const incidentIcon = s => ({ 'Traffic jam': 'car', 'Road works': 'cone', 'Road closed': 'closed', 'Road blocked': 'closed' })[incidentText(s)] ?? 'alert';
export const incidentSevere = s => ['Road closed', 'Road blocked', 'Accident', 'Wrong-way driver'].includes(incidentText(s)) || s.magnitudeOfDelay >= 3;

// shortcut: fixed list (Wikipedia + OpenStreetMap, Dec 2026); actual dates change yearly, so the warning says "usually"
export const PASSES = [
  { name: 'Transfăgărășan', at: [45.6033, 24.6170], note: 'Piscu Negru – Bâlea Cascadă is usually closed 1 Nov – 30 Jun',
    closed: d => d.getMonth() >= 10 || d.getMonth() < 5 || (d.getMonth() === 5 && d.getDate() < 30) },
  { name: 'Transalpina', at: [45.3452, 23.6567], note: 'Rânca – Obârșia Lotrului is usually closed in winter',
    closed: d => d.getMonth() >= 10 || d.getMonth() < 5 },
];
const over = (points, at) => points.some(q => Math.abs(q.latitude - at[0]) < 0.01 && Math.abs(q.longitude - at[1]) < 0.014); // about 1 km
// Passes the route goes over (within about 1 km of the summit) that are usually closed on `date`.
export const closedPasses = (points, date) => PASSES.filter(p => p.closed(date) && over(points, p.at));

// Bridges with their own toll on top of the rovinietă (places: OpenStreetMap, Dec 2026; Brăila's bridge is free).
// shortcut: fixed prices from news reports; TollRo was announced to end the A2 and DN2A tolls on 1 Oct 2026, not confirmed
export const TOLLS = [
  { name: 'Fetești–Cernavodă bridge (A2)', at: [44.3386, 28.0224], note: 'toll, 19 lei: SMS "POD" and your plate to 7577, or online, by midnight the next day (may be free since TollRo, Oct 2026)' },
  { name: 'Giurgeni–Vadu Oii bridge (DN2A)', at: [44.7537, 27.8797], note: 'toll, 16 lei at the barrier, cash or card (may be free since TollRo, Oct 2026)' },
  { name: 'Giurgiu–Ruse bridge', at: [43.8937, 26.001], note: 'toll, paid at the booth' },
  { name: 'Calafat–Vidin bridge', at: [44.0068, 22.9471], note: 'toll, about 6 € at the booth' },
];
export const tollsOn = points => TOLLS.filter(p => over(points, p.at));

// The last LPG station before 60 km or more of route without one (to the next station, or to the end), from 10 km
// before it. `stations`: [{ at, v }] in order along the route.
export function lastLpg(stations, along, total) {
  const ahead = stations.filter(s => s.at > along - 100);
  for (const [k, s] of ahead.entries()) {
    const gap = (ahead[k + 1]?.at ?? total) - s.at;
    if (gap >= 60000) return s.at - along < 10000 ? { ...s, gap } : null;
  }
  return null;
}

// Waiting times at the border crossings with checks (Serbia, Moldova, Ukraine), from the marker list in the Border
// Police's live page (politiadefrontiera.ro/ro/traficonline). shortcut: reads its page script; if it changes, none are found.
export const borderWaits = html => [...html.matchAll(/"title": '([^']*)',\s*"lat": '([\d.]+)',\s*"lng": '([\d.]+)',\s*"description": '(.*?)',\s*"marker_color"/gs)]
  .map(([, name, lat, lon, d]) => ({ name, at: [+lat, +lon],
    wait: /suspendat/i.test(d) ? 'traffic stopped for now' : d.match(/a[șş]teptare ([^<]*?)\.?</)?.[1].replace(/\s*ore?|\s*oră/g, ' h') }))
  .filter(b => b.wait);
export const bordersOn = (points, list) => list.filter(b => over(points, b.at));

// Map tiles covering the route (plus `pad` tiles either side) at the given zoom levels, as "z/x/y".
export function tilesAlong(points, zooms, pad = 1) {
  const keys = new Set();
  for (const z of zooms) {
    const n = 2 ** z;
    for (const p of points) {
      const lat = p.latitude * RAD;
      const x = Math.floor((p.longitude + 180) / 360 * n);
      const y = Math.floor((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2 * n);
      for (let dx = -pad; dx <= pad; dx++) for (let dy = -pad; dy <= pad; dy++) keys.add(`${z}/${x + dx}/${y + dy}`);
    }
  }
  return [...keys];
}

// Which way the turn arrow points (degrees, 0 = straight ahead) for TomTom's maneuver codes.
const TURNS = {
  KEEP_RIGHT: 30, BEAR_RIGHT: 45, TURN_RIGHT: 90, SHARP_RIGHT: 135, KEEP_LEFT: -30, BEAR_LEFT: -45, TURN_LEFT: -90, SHARP_LEFT: -135,
  MAKE_UTURN: 180, TRY_MAKE_UTURN: 180, ROUNDABOUT_RIGHT: 90, ROUNDABOUT_LEFT: -90, ROUNDABOUT_BACK: 180,
};
export const turnAngle = m => TURNS[m] ?? (m?.includes('RIGHT') ? 45 : m?.includes('LEFT') ? -45 : 0);

// "42" min or "3:24" h, for the big time gauge.
export function gaugeTime(seconds) {
  const m = Math.round(seconds / 60);
  return m < 60 ? [`${m}`, 'min left'] : [`${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`, 'h left'];
}

// `n` points spread evenly by distance along the route (for the altitude profile).
export function sampleAlong(points, cum, n) {
  const total = cum[cum.length - 1], out = [];
  for (let k = 0, i = 0; k < n; k++) {
    const want = total * k / (n - 1);
    while (i < cum.length - 1 && cum[i] < want) i++;
    out.push(points[i]);
  }
  return out;
}

// Which county a point is in. `counties` is [{ name, rings: [[[lon, lat], ...], ...] }].
const inRing = (ring, x, y) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
export const countyAt = (counties, lon, lat) => counties.find(c => c.rings.some(r => inRing(r, lon, lat)))?.name ?? null;

// Odometer wheels: metres -> "01284" (four km digits, then tenths).
export const odoDigits = m => String(Math.min(99999, Math.floor(m / 100))).padStart(5, '0');

// Time for a break: two hours of driving since the last stop of 10 minutes or more.
export const BREAK_AFTER = 2 * 3600e3, STOP_RESETS = 10 * 60e3;
export function breakClock(s, moving, now) {
  if (moving) return { since: s.stillSince && now - s.stillSince >= STOP_RESETS ? now : s.since, stillSince: null };
  return { since: s.since, stillSince: s.stillSince ?? now };
}

// Roadbook "tulip": you come in from the dot at the bottom and leave along the arrow. Returns SVG markup (60x60 box).
export function tulip(maneuver = '') {
  const a = turnAngle(maneuver) * Math.PI / 180, round = maneuver.startsWith('ROUNDABOUT');
  const r = round ? 11 : 0, ex = 30 + Math.sin(a) * 26, ey = 30 - Math.cos(a) * 26;
  const ax = Math.sin(a), ay = -Math.cos(a), bx = -ay, by = ax; // arrow direction and its normal
  const head = `M${ex + ax * 2},${ey + ay * 2} L${ex - ax * 9 + bx * 6},${ey - ay * 9 + by * 6} L${ex - ax * 9 - bx * 6},${ey - ay * 9 - by * 6}Z`;
  if (maneuver.startsWith('ARRIVE')) return '<path class="road" d="M30 56V24"/><circle class="goal" cx="30" cy="16" r="8"/>';
  if (Math.abs(a) > 3) return '<path class="road" d="M38 56V24a8 8 0 0 0-16 0v20"/><path class="head" d="M22 52l-6-10h12z"/><circle class="dot" cx="38" cy="56" r="4"/>';
  const out = `M${30 + ax * r},${30 + ay * r} L${ex - ax * 6},${ey - ay * 6}`;
  return (round ? '<circle class="ring" cx="30" cy="30" r="11"/>' : Math.abs(a) > 0.1 ? '<path class="other" d="M30 30V6"/>' : '')
    + `<path class="road" d="M30 56V${30 + r} ${out}"/><path class="head" d="${head}"/><circle class="dot" cx="30" cy="56" r="4"/>`;
}

// What a traffic section means for you, as short lines for the info bubble.
export function incidentFacts(s, lengthM, aheadM) {
  return [
    aheadM > 50 ? `In ${fmtDistance(aheadM)}` : 'You are in it now',
    s.magnitudeOfDelay >= 1 && s.magnitudeOfDelay <= 3 && `${['Minor', 'Moderate', 'Major'][s.magnitudeOfDelay - 1]} slowdown`,
    lengthM >= 50 && `${fmtDistance(lengthM)} long`,
    s.delayInSeconds >= 60 && `Adds ${fmtDuration(s.delayInSeconds)}`,
    s.effectiveSpeedInKmh > 0 && `Traffic moving at ${Math.round(s.effectiveSpeedInKmh)} km/h`,
  ].filter(Boolean);
}

// Fuel stops: points every `step` m for the next `upto` m of the route, the centres of the price monitor's 5 km searches.
export function searchCentres(points, cum, from, upto = 50000, step = 9000) {
  const out = [];
  for (let k = from, next = cum[from]; k < points.length && cum[k] - cum[from] <= upto; k++)
    if (cum[k] >= next) { out.push(points[k]); next = cum[k] + step; }
  return out;
}

// Stations that sell both petrol and LPG, on the road ahead (within `near` m of the route), nearest first.
// Only about 1 in 5 stations sells LPG, so allow a short detour.
// `stations`: [{ lat, lon, petrol, lpg, ... }]
export function fuelAhead(stations, points, cum, from, near = 5000) {
  return stations.filter(s => s.petrol && s.lpg)
    .map(s => ({ ...s, ...locate(points, cum, { latitude: s.lat, longitude: s.lon }, from) }))
    .filter(s => s.offBy < near && s.along > cum[from])
    .map(s => ({ ...s, ahead: s.along - cum[from] }))
    .sort((a, b) => a.ahead - b.ahead);
}

// Lane arrows for one lane (TomTom LANES section), as SVG markup in a 24x32 box.
// Directions: STRAIGHT, (SLIGHT_|SHARP_)RIGHT/LEFT, RIGHT_U_TURN, LEFT_U_TURN.
const LANE_ANGLE = { STRAIGHT: 0, SLIGHT_RIGHT: 45, RIGHT: 90, SHARP_RIGHT: 135, SLIGHT_LEFT: -45, LEFT: -90, SHARP_LEFT: -135 };
export function laneSvg(lane) {
  const head = (x, y, a) => { // arrow head pointing along angle a (0 = up)
    const r = a * Math.PI / 180, p = (dx, dy) => `${(x + dx * Math.cos(r) - dy * Math.sin(r)).toFixed(1)},${(y + dx * Math.sin(r) + dy * Math.cos(r)).toFixed(1)}`;
    return `<path class="lh" d="M${p(0, -4)}L${p(4, 2)}L${p(-4, 2)}Z"/>`;
  };
  const arrows = (lane.directions ?? []).map(d => {
    if (d.endsWith('U_TURN')) {
      const s = d.startsWith('RIGHT') ? 1 : -1;
      return `<path class="ls" d="M12 30V12a${4},${4} 0 0 ${s > 0 ? 1 : 0} ${8 * s},0v6"/>${head(12 + 8 * s, 21, 180)}`;
    }
    const a = LANE_ANGLE[d] ?? 0, r = a * Math.PI / 180, x = 12 + 9 * Math.sin(r), y = 14 - 9 * Math.cos(r);
    return `<path class="ls" d="M12 30V14L${x.toFixed(1)},${y.toFixed(1)}"/>${head(x, y, a)}`;
  });
  return `<svg viewBox="0 0 24 32" class="lane${lane.follow ? ' go' : ''}" aria-hidden="true">${arrows.join('')}</svg>`;
}

// Weather: what a WMO weather code (plus visibility in m) means for a driver, or null if nothing to warn about.
export function wxKind(code, vis = Infinity) {
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code === 45 || code === 48 || vis < 1000) return 'fog';
  return null;
}
// Samples along the route [{ at, eta, code, vis, ... }] in order -> the start of each stretch of bad weather.
export function weatherEvents(samples) {
  const out = [];
  let last = null;
  for (const s of samples) {
    const kind = wxKind(s.code, s.vis);
    if (kind && kind !== last) out.push({ ...s, kind });
    last = kind;
  }
  return out;
}

// Speed cameras on the route: [{ at, limit }] with `at` = metres along the route. `cams` is [[lat, lon, limit], ...].
// Things on the route (speed cameras, railway crossings, LPG stations): [lat, lon, value] within `near` m of the line,
// as { at: metres along, v: value }, in order.
export function alongRoute(points, cum, cams, near = 40) {
  if (points.length < 2) return [];
  const lats = points.map(p => p.latitude), lons = points.map(p => p.longitude), pad = Math.max(0.01, near / 70000); // 1° lon ≈ 76 km here
  const [s, n, w, e] = [Math.min(...lats) - pad, Math.max(...lats) + pad, Math.min(...lons) - pad, Math.max(...lons) + pad];
  return cams.filter(([lat, lon]) => lat > s && lat < n && lon > w && lon < e)
    .map(([lat, lon, v]) => ({ ...locate(points, cum, { latitude: lat, longitude: lon }), v }))
    .filter(c => c.offBy < near)
    .map(({ along, v }) => ({ at: along, v }))
    .sort((a, b) => a.at - b.at);
}

// The sun's height above the horizon and its compass direction, in degrees, at this time and place.
export function sunAt(date, lat, lon) {
  const rad = Math.PI / 180, d = date / 864e5 - 10957.5; // days since 2000-01-01 12:00 UTC
  const g = (357.529 + 0.98560028 * d) * rad, q = 280.459 + 0.98564736 * d;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * rad, ob = (23.439 - 0.00000036 * d) * rad;
  const ra = Math.atan2(Math.cos(ob) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(ob) * Math.sin(L));
  const gmst = ((18.697374558 + 24.06570982441908 * d) % 24 + 24) % 24;
  const ha = (gmst * 15 + lon) * rad - ra, f = lat * rad;
  return {
    el: Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(ha)) / rad,
    az: (Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(f) - Math.tan(dec) * Math.cos(f)) / rad + 540) % 360,
  };
}
// Is the sun up (above the horizon, refraction included)? For the day/night map.
export const sunUp = (date, lat, lon) => sunAt(date, lat, lon).el > -0.833;

// Driving into a low sun: the first place between `from` and `upto` m along the route where, for at least 1 km, the road
// heads within 25° of a sun that is up but under 15°. You're at `from` at time t0 and drive on at `mps` m/s.
// shortcut: hills, buildings and clouds that hide the sun aren't known, so it can warn of a sun you won't see
export function lowSun(points, cum, from, upto, t0, mps) {
  let first = null;
  for (let a = from; a <= Math.min(upto, cum.at(-1) - 100); a += 500) {
    const p = pointAt(points, cum, a), time = t0 + (a - from) / mps * 1000, s = sunAt(time, p.latitude, p.longitude);
    const off = Math.abs(((bearing(p, pointAt(points, cum, a + 100)) - s.az) % 360 + 540) % 360 - 180);
    if (!(s.el > 0 && s.el < 15 && off < 25)) first = null;
    else if (!first) first = { at: a, time };
    else if (a - first.at >= 1000) return first;
  }
  return null;
}

// The spot `along` metres down the route and the road's compass heading there, for the debug simulator.
export function pointAt(points, cum, along) {
  let k = 0;
  while (k < points.length - 2 && cum[k + 1] < along) k++;
  const a = points[k], b = points[k + 1] ?? a, rad = Math.PI / 180;
  const f = Math.min(1, Math.max(0, (along - cum[k]) / ((cum[k + 1] - cum[k]) || 1)));
  return {
    latitude: a.latitude + (b.latitude - a.latitude) * f,
    longitude: a.longitude + (b.longitude - a.longitude) * f,
    heading: (Math.atan2((b.longitude - a.longitude) * Math.cos(a.latitude * rad), b.latitude - a.latitude) / rad + 360) % 360,
  };
}

// Compass bearing from a to b, in degrees (0 = north, 90 = east).
export const bearing = (a, b) => {
  const r = Math.PI / 180;
  return (Math.atan2((b.longitude - a.longitude) * Math.cos(a.latitude * r), b.latitude - a.latitude) / r + 360) % 360;
};

// The speed limit at route point i: TomTom's sign if it has one, otherwise Romania's default for the road
// (motorway 130, in town 50, elsewhere 90), marked as a guess. shortcut: express roads (100) and E-roads (100)
// count as 90; upgrade if TomTom adds a road-class section.
export function limitAt(t, i) {
  const has = x => x.startPointIndex <= i && i < x.endPointIndex;
  const sign = t.limits.find(has)?.maxSpeedLimitInKmh;
  if (sign) return { kmh: sign, guess: false };
  return { kmh: t.motorway?.some(has) ? 130 : t.urban?.some(has) ? 50 : 90, guess: true };
}

// The night map: OpenFreeMap's detailed "liberty" style recoloured into the cluster's navy (about as bright as "fiord",
// never near-black). Roads stay ranked like the day map (motorways brightest), with dark edges, and labels are light.
// Rules are [id contains, paint property, colour]; the first that matches a layer wins.
const NIGHT = [
  ['background', 'background-color', '#232C3E'],
  ['water_name', 'text-color', '#7F95B8'], ['waterway_line_label', 'text-color', '#7F95B8'],
  ['water', 'fill-color', '#172030'], ['waterway', 'line-color', '#1D2A3E'],
  ['park_outline', 'line-color', '#28363C'], ['park', 'fill-color', '#243238'], ['landcover_wood', 'fill-color', '#223036'],
  ['landcover_grass', 'fill-color', '#243238'], ['landcover_wetland', 'fill-color', '#223036'], ['landcover_ice', 'fill-color', '#2B3548'],
  ['landcover_sand', 'fill-color', '#2C3142'], ['landuse_residential', 'fill-color', '#262F42'], ['landuse', 'fill-color', '#273340'],
  ['aeroway_fill', 'fill-color', '#2A3346'], ['aeroway', 'line-color', '#3A4458'],
  ['building-3d', 'fill-extrusion-color', '#323D55'], ['building', 'fill-color', '#2E3850'],
  ['casing', 'line-color', '#161C2A'],
  ['motorway', 'line-color', '#7484A8'], ['trunk_primary', 'line-color', '#617193'], ['secondary_tertiary', 'line-color', '#56647F'],
  ['link', 'line-color', '#56647F'], ['minor', 'line-color', '#465169'], ['street', 'line-color', '#465169'],
  ['service_track', 'line-color', '#3B455B'], ['path_pedestrian', 'line-color', '#354058'], ['rail', 'line-color', '#3A4356'],
  ['boundary', 'line-color', '#5A6680'],
  ['highway-name', 'text-color', '#A3B0C6'], ['label_', 'text-color', '#D3DBE8'], ['airport', 'text-color', '#A3B0C6'], ['poi', 'text-color', '#8D9AB0'],
];
export function nightStyle(style) {
  const layers = style.layers.filter(l => l.type !== 'raster' && l.id !== 'road_area_pattern').map(l => { // no bright relief shading
    const rule = NIGHT.find(([part, prop]) => l.id.includes(part) && prop.split('-color')[0] === ({ symbol: 'text' }[l.type] ?? l.type));
    const paint = { ...l.paint, ...(rule && { [rule[1]]: rule[2] }) };
    if (l.type === 'symbol') Object.assign(paint, { 'text-halo-color': '#1A2131' }, l.id.startsWith('poi') && { 'icon-opacity': 0.75 });
    return { ...l, paint };
  });
  return { ...style, layers };
}

// Towns a route goes through (within `near` m of it), biggest first, leaving out where it starts and ends.
// `towns` is [[name, lat, lon, population], ...].
export function townsOn(towns, points, near = 1500) {
  const lats = points.map(p => p.latitude), lons = points.map(p => p.longitude), pad = .03;
  const [s, n, w, e] = [Math.min(...lats) - pad, Math.max(...lats) + pad, Math.min(...lons) - pad, Math.max(...lons) + pad];
  const step = Math.max(1, Math.floor(points.length / 2000)), pts = points.filter((_, i) => i % step === 0); // plenty for 1.5 km
  const ends = [points[0], points.at(-1)];
  return towns.filter(([, lat, lon]) => lat > s && lat < n && lon > w && lon < e)
    .map(([name, lat, lon, pop]) => ({ name, pop, p: { latitude: lat, longitude: lon } }))
    .filter(t => ends.every(x => distance(x, t.p) > 6000) && pts.some(x => distance(x, t.p) < near))
    .sort((a, b) => b.pop - a.pop);
}
// Places to visit, as TomTom's POI category names. TomTom's numbers come from its poiCategories list
// (needs the key), matched here by name or synonym.
export const SIGHT_CATEGORIES = ['castle', 'fort', 'cave', 'amusement park', 'water park', 'zoo', 'scenic/panoramic view',
  'natural attraction', 'monastery', 'shooting range'];
export function pickCategories(list, names = SIGHT_CATEGORIES) {
  const has = c => [c.name, ...(c.synonyms ?? [])].map(s => s.toLowerCase());
  return list.filter(c => names.some(n => has(c).includes(n))).map(c => ({ id: c.id, name: c.name }));
}

// TomTom's openingHours (nextSevenDays) -> "Open now, until 18:00" and one line per day from today.
export function hoursText(oh, now = new Date()) {
  const ranges = (oh?.timeRanges ?? []).map(r => [r.startTime, r.endTime].map(t => new Date(`${t.date}T${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}`)));
  if (!ranges.length) return null;
  const hm = d => d.toTimeString().slice(0, 5), day = d => d.toDateString();
  const open = ranges.find(([a, b]) => a <= now && now < b), next = ranges.find(([a]) => a > now);
  const status = open ? (open[1] - open[0] >= 86399e3 ? 'Open 24 hours' : `Open now, until ${hm(open[1])}`)
    : next ? `Closed, opens ${day(next[0]) === day(now) ? '' : `${next[0].toLocaleDateString('en-GB', { weekday: 'short' })} `}${hm(next[0])}` : 'Closed';
  const days = Array.from({ length: 7 }, (_, k) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + k);
    const today = ranges.filter(([a]) => day(a) === day(d));
    return [k ? d.toLocaleDateString('en-GB', { weekday: 'short' }) : 'Today',
      today.length ? today.map(([a, b]) => (b - a >= 86399e3 ? '24 hours' : `${hm(a)}–${hm(b)}`)).join(', ') : 'Closed'];
  });
  return { status, open: !!open, days };
}

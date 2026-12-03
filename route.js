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
  return { type: 'FeatureCollection', features: [line(points, '#2563eb', 0), ...traffic] };
}

export function fmtDuration(seconds) {
  const m = Math.round(seconds / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}

export const fmtDistance = m => m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`;

export const spokenDistance = m => m < 1000
  ? `${Math.max(50, Math.round(m / 50) * 50)} metres`
  : `${+(m / 1000).toFixed(1)} kilometres`;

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
// Passes the route goes over (within about 1 km of the summit) that are usually closed on `date`.
export const closedPasses = (points, date) => PASSES.filter(p => p.closed(date) &&
  points.some(q => Math.abs(q.latitude - p.at[0]) < 0.01 && Math.abs(q.longitude - p.at[1]) < 0.014));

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

// Towns the route passes (within `near` metres), as { name, at } with `at` = metres along the route.
// `towns` is [[name, lat, lon], ...]. Skips the start and the destination's own town.
export function townsAlong(points, cum, towns, near = 2500) {
  if (points.length < 2) return [];
  const lats = points.map(p => p.latitude), lons = points.map(p => p.longitude), pad = 0.05;
  const [s, n, w, e] = [Math.min(...lats) - pad, Math.max(...lats) + pad, Math.min(...lons) - pad, Math.max(...lons) + pad];
  const total = cum[cum.length - 1], step = Math.max(1, Math.floor(points.length / 3000)); // shortcut: every k-th point on very long routes
  const found = [];
  for (const [name, lat, lon] of towns) {
    if (lat < s || lat > n || lon < w || lon > e) continue;
    const t = { latitude: lat, longitude: lon };
    let best = Infinity, at = 0;
    for (let i = 0; i < points.length; i += step) {
      const d = distance(t, points[i]);
      if (d < best) { best = d; at = cum[i]; }
    }
    if (best < near && at > 1500 && at < total - 3000) found.push({ name, at });
  }
  return found.sort((a, b) => a.at - b.at);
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
export function fuelAhead(stations, points, cum, from, near = 2000) {
  return stations.filter(s => s.petrol && s.lpg)
    .map(s => ({ ...s, ...locate(points, cum, { latitude: s.lat, longitude: s.lon }, from) }))
    .filter(s => s.offBy < near && s.along > cum[from])
    .map(s => ({ ...s, ahead: s.along - cum[from] }))
    .sort((a, b) => a.ahead - b.ahead);
}

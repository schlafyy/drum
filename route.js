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

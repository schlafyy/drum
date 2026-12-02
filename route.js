// TomTom magnitudeOfDelay: 0 unknown, 1 minor, 2 moderate, 3 major, 4 closure/undefined
const TRAFFIC_COLORS = ['#f97316', '#facc15', '#f97316', '#dc2626', '#7f1d1d'];

const line = (points, color, z) => ({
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

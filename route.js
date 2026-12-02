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

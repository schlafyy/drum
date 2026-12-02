import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeFeatures, fmtDuration } from './route.js';

const pts = [0, 1, 2, 3, 4].map(i => ({ latitude: 45 + i, longitude: 25 + i }));

test('route line plus coloured traffic sections', () => {
  const fc = routeFeatures(pts, [
    { sectionType: 'TRAFFIC', startPointIndex: 1, endPointIndex: 3, magnitudeOfDelay: 3 },
    { sectionType: 'TRAFFIC', startPointIndex: 2, endPointIndex: 2, magnitudeOfDelay: 1 }, // too short to draw
    { sectionType: 'TRAVEL_MODE', startPointIndex: 0, endPointIndex: 4 },
  ]);
  assert.equal(fc.features.length, 2);
  assert.equal(fc.features[0].geometry.coordinates.length, 5);
  assert.deepEqual(fc.features[1].geometry.coordinates, [[26, 46], [27, 47], [28, 48]]);
  assert.equal(fc.features[1].properties.color, '#dc2626');
});

test('durations', () => {
  assert.equal(fmtDuration(59 * 60), '59 min');
  assert.equal(fmtDuration(83 * 60), '1 h 23 min');
});

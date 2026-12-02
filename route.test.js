import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeFeatures, fmtDuration, fmtDistance, spokenDistance, cumulative, locate } from './route.js';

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

test('durations and distances', () => {
  assert.equal(fmtDuration(59 * 60), '59 min');
  assert.equal(fmtDuration(83 * 60), '1 h 23 min');
  assert.equal(fmtDistance(447), '450 m');
  assert.equal(fmtDistance(2345), '2.3 km');
  assert.equal(spokenDistance(12), '50 metres');
  assert.equal(spokenDistance(480), '500 metres');
  assert.equal(spokenDistance(2000), '2 kilometres');
});

test('position along the route', () => {
  // straight road east along latitude 46, points ~770 m apart
  const road = [0, 1, 2].map(i => ({ latitude: 46, longitude: 23.6 + i * 0.01 }));
  const cum = cumulative(road);
  assert.ok(Math.abs(cum[2] - 1545) < 5, `length ${cum[2]}`);

  const onRoad = locate(road, cum, { latitude: 46, longitude: 23.605 });
  assert.equal(onRoad.index, 0);
  assert.ok(Math.abs(onRoad.along - cum[2] / 4) < 2);
  assert.ok(onRoad.offBy < 1);

  const beside = locate(road, cum, { latitude: 46.001, longitude: 23.615 }, 1); // ~111 m north
  assert.equal(beside.index, 1);
  assert.ok(Math.abs(beside.offBy - 111) < 2, `offBy ${beside.offBy}`);
});

test('a road used twice matches the pass we are on', () => {
  const there = [0, 1, 2].map(i => ({ latitude: 46, longitude: 23.6 + i * 0.01 }));
  const out = [...there, ...there.slice(0, 2).reverse()]; // out and back
  const cum = cumulative(out);
  assert.equal(locate(out, cum, { latitude: 46, longitude: 23.605 }, 0).index, 0);
  assert.equal(locate(out, cum, { latitude: 46, longitude: 23.605 }, 3).index, 3);
});

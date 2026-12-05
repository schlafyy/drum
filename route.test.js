import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeFeatures, fmtDuration, fmtDistance, spokenDistance, cumulative, locate, distance, incidentText, incidentIcon, closedPasses, tilesAlong, turnAngle, gaugeTime } from './route.js';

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

test('incident names', () => {
  assert.equal(incidentText({ simpleCategory: 'JAM' }), 'Traffic jam');
  assert.equal(incidentText({ simpleCategory: 'JAM', tec: { causes: [{ mainCauseCode: 2 }] } }), 'Accident');
  assert.equal(incidentText({ simpleCategory: 'OTHER' }), 'Incident');
  assert.equal(incidentIcon({ simpleCategory: 'ROAD_WORK' }), 'cone');
  assert.equal(incidentIcon({ simpleCategory: 'OTHER' }), 'alert');
});

test('closed mountain passes', () => {
  const overBalea = [{ latitude: 45.60, longitude: 24.61 }, { latitude: 45.6035, longitude: 24.6172 }];
  assert.deepEqual(closedPasses(overBalea, new Date(2026, 11, 3)).map(p => p.name), ['Transfăgărășan']);
  assert.equal(closedPasses(overBalea, new Date(2026, 6, 15)).length, 0); // July: open
  assert.equal(closedPasses([{ latitude: 46.77, longitude: 23.6 }], new Date(2026, 11, 3)).length, 0);
});

test('tiles along a route', () => {
  const cluj = [{ latitude: 46.77, longitude: 23.6 }];
  assert.deepEqual(tilesAlong(cluj, [10], 0), ['10/579/361']);
  assert.equal(tilesAlong(cluj, [10, 11]).length, 18);
});

test('distance', () => {
  assert.ok(Math.abs(distance({ latitude: 46, longitude: 23.6 }, { latitude: 46.001, longitude: 23.6 }) - 111) < 1);
});

test('turn arrows and time gauge', () => {
  assert.equal(turnAngle('TURN_RIGHT'), 90);
  assert.equal(turnAngle('MOTORWAY_EXIT_LEFT'), -45);
  assert.equal(turnAngle('STRAIGHT'), 0);
  assert.equal(turnAngle(undefined), 0);
  assert.deepEqual(gaugeTime(42 * 60), ['42', 'min left']);
  assert.deepEqual(gaugeTime(204 * 60), ['3:24', 'h left']);
});

import { readFileSync } from 'node:fs';
import { sampleAlong, countyAt, odoDigits, breakClock, BREAK_AFTER, tulip } from './route.js';

test('even samples by distance', () => {
  const line = [0, 1, 2, 3, 10].map(i => ({ latitude: 46, longitude: 23 + i * 0.01 }));
  const s = sampleAlong(line, cumulative(line), 3);
  assert.equal(s.length, 3);
  assert.equal(s[0], line[0]);
  assert.equal(s[2], line[4]);
});

test('county lookup with the real outlines', () => {
  const counties = JSON.parse(readFileSync(new URL('./data/counties.json', import.meta.url)));
  assert.equal(counties.length, 42);
  assert.equal(countyAt(counties, 23.59, 46.77), 'Cluj');
  assert.equal(countyAt(counties, 25.6, 45.65), 'Brașov');
  assert.equal(countyAt(counties, 26.1, 44.43), 'București');
  assert.equal(countyAt(counties, 19, 47), null); // Hungary
});

test('odometer, break clock and tulips', () => {
  assert.equal(odoDigits(128440), '01284');
  assert.equal(odoDigits(5), '00000');
  let s = { since: 0, stillSince: null };
  s = breakClock(s, false, 1000);
  s = breakClock(s, true, 5 * 60e3); // short stop: the clock keeps running
  assert.equal(s.since, 0);
  s = breakClock(breakClock(s, false, BREAK_AFTER), true, BREAK_AFTER + 11 * 60e3); // a real break resets it
  assert.equal(s.since, BREAK_AFTER + 11 * 60e3);
  assert.match(tulip('TURN_RIGHT'), /class="other"/);
  assert.match(tulip('ROUNDABOUT_LEFT'), /class="ring"/);
  assert.match(tulip('ARRIVE'), /class="goal"/);
  assert.doesNotMatch(tulip('STRAIGHT'), /NaN/);
});

import { incidentFacts } from './route.js';
test('incident info lines', () => {
  assert.deepEqual(incidentFacts({ magnitudeOfDelay: 3, delayInSeconds: 400, effectiveSpeedInKmh: 12.4 }, 1200, 14000),
    ['In 14.0 km', 'Major slowdown', '1.2 km long', 'Adds 7 min', 'Traffic moving at 12 km/h']);
  assert.deepEqual(incidentFacts({ magnitudeOfDelay: 4 }, 0, 0), ['You are in it now']);
});

import { searchCentres, fuelAhead } from './route.js';
test('fuel stations ahead that sell both fuels', () => {
  const pts = Array.from({ length: 101 }, (_, i) => ({ latitude: 46, longitude: 23 + i * 0.01 })); // ~770 m apart, ~77 km
  const cum = cumulative(pts);
  const c = searchCentres(pts, cum, 10);
  assert.equal(c[0], pts[10]);
  assert.ok(c.length >= 5 && c.length <= 7, String(c.length));
  const st = (id, lon, dLat, petrol, lpg) => ({ id, lat: 46 + dLat, lon, petrol, lpg });
  const got = fuelAhead([
    st('far', 23.5, 0, 7.9, 3.7), st('near', 23.2, 0.002, 7.8, 3.6), st('behind', 23.05, 0, 7.8, 3.6),
    st('no-lpg', 23.3, 0, 7.8, null), st('off-road', 23.3, 0.06, 7.8, 3.6),
  ], pts, cum, 10).map(s => s.id);
  assert.deepEqual(got, ['near', 'far']);
});

import { laneSvg, wxKind, weatherEvents, camerasAlong, sunUp } from './route.js';
test('lane arrows', () => {
  const go = laneSvg({ directions: ['STRAIGHT', 'RIGHT'], follow: 'RIGHT' });
  assert.match(go, /class="lane go"/);
  assert.equal((go.match(/class="lh"/g) ?? []).length, 2);
  assert.match(laneSvg({ directions: ['LEFT_U_TURN'] }), /class="lane"/);
});
test('weather kinds and events along the route', () => {
  assert.equal(wxKind(0), null);
  assert.equal(wxKind(3, 500), 'fog');
  assert.equal(wxKind(63), 'rain');
  assert.equal(wxKind(75), 'snow');
  assert.equal(wxKind(96), 'storm');
  const ev = weatherEvents([{ at: 0, code: 0 }, { at: 1, code: 61 }, { at: 2, code: 63 }, { at: 3, code: 0 }, { at: 4, code: 73 }]);
  assert.deepEqual(ev.map(e => [e.at, e.kind]), [[1, 'rain'], [4, 'snow']]);
});
test('speed cameras on the route', () => {
  const road = Array.from({ length: 11 }, (_, i) => ({ latitude: 46, longitude: 23 + i * 0.01 }));
  const got = camerasAlong(road, cumulative(road), [[46.0001, 23.055, 50], [46.01, 23.03, 70], [47, 25, 90]]);
  assert.equal(got.length, 1);
  assert.equal(got[0].limit, 50);
  assert.ok(Math.abs(got[0].at - 4270) < 100, String(got[0].at));
});
test('sun up or down in Cluj', () => {
  assert.equal(sunUp(Date.UTC(2026, 11, 3, 10), 46.77, 23.6), true);   // noon local
  assert.equal(sunUp(Date.UTC(2026, 11, 3, 14), 46.77, 23.6), true);   // 16:00, sun sets ~16:35
  assert.equal(sunUp(Date.UTC(2026, 11, 3, 15, 15), 46.77, 23.6), false);
  assert.equal(sunUp(Date.UTC(2026, 11, 3, 21), 46.77, 23.6), false);
  assert.equal(sunUp(Date.UTC(2026, 5, 21, 3), 46.77, 23.6), true);    // June, 06:00 local
});

import { pointAt } from './route.js';
test('a point along the route, for the simulator', () => {
  const road = [0, 1, 2].map(i => ({ latitude: 46, longitude: 23.6 + i * 0.01 })); // east, ~770 m apart
  const cum = cumulative(road);
  const p = pointAt(road, cum, cum[1] * 1.5);
  assert.ok(Math.abs(p.longitude - 23.615) < 1e-6);
  assert.equal(Math.round(p.heading), 90);
  assert.equal(pointAt(road, cum, 1e9).longitude, 23.62); // past the end: stays at the end
});

import { appVersion } from './stamp.mjs';
test('the service worker is stamped with the current app files (run node stamp.mjs)', () => {
  const sw = readFileSync(new URL('./sw.js', import.meta.url), 'utf8');
  assert.equal(sw.match(/const VERSION = '([^']*)'/)[1], appVersion(sw));
});

import { dialSegments } from './route.js';
test('speed dial segments', () => {
  const s = dialSegments(50);
  assert.equal(s.length, 10);
  assert.deepEqual(s.map(x => x.from), [0, 10, 20, 30, 40, 50, 55, 60, 65, 70]);
  assert.deepEqual(s.map(x => x.past), [false, false, false, false, false, true, true, true, true, true]);
  assert.ok(s[4].d.endsWith(' 69.3 16.0') || /A60 60 0 0 1 6\d\.\d 1\d\.\d$/.test(s[4].d), s[4].d); // ends just before the top
  assert.equal(dialSegments(null).length, 7);
  assert.ok(dialSegments(130).every(x => !x.d.includes('NaN')));
});

import { bearing } from './route.js';
test('bearing between two points', () => {
  const a = { latitude: 46, longitude: 23.6 };
  assert.equal(Math.round(bearing(a, { latitude: 46, longitude: 23.61 })), 90);
  assert.equal(Math.round(bearing(a, { latitude: 46.01, longitude: 23.6 })), 0);
  assert.equal(Math.round(bearing(a, { latitude: 45.99, longitude: 23.6 })), 180);
  assert.equal(Math.round(bearing(a, { latitude: 46, longitude: 23.59 })), 270);
});

import { limitAt } from './route.js';
test('speed limit: the sign first, else the default for the road', () => {
  const s = (a, b, extra) => ({ startPointIndex: a, endPointIndex: b, ...extra });
  const t = { limits: [s(0, 10, { maxSpeedLimitInKmh: 70 })], motorway: [s(20, 30)], urban: [s(30, 40)] };
  assert.deepEqual(limitAt(t, 5), { kmh: 70, guess: false });
  assert.deepEqual(limitAt(t, 25), { kmh: 130, guess: true });
  assert.deepEqual(limitAt(t, 35), { kmh: 50, guess: true });
  assert.deepEqual(limitAt(t, 15), { kmh: 90, guess: true });
  assert.deepEqual(limitAt({ limits: [] }, 1), { kmh: 90, guess: true }); // a route saved before this change
});

import { rankVoices, splitNames } from './route.js';
test('voices: natural ones first, British first, no novelty voices', () => {
  const v = (name, lang, uri) => ({ name, lang, voiceURI: uri });
  const list = [v('Daniel', 'en-GB', 'com.apple.voice.compact.en-GB.Daniel'), v('Albert', 'en-US', 'com.apple.speech.synthesis.voice.Albert'),
    v('Samantha (Enhanced)', 'en-US', 'com.apple.voice.enhanced.en-US.Samantha'), v('Serena (Premium)', 'en-GB', 'com.apple.voice.premium.en-GB.Serena'),
    v('Grandma', 'en-GB', 'com.apple.eloquence.en-GB.Grandma'), v('Ioana', 'ro-RO', 'com.apple.voice.compact.ro-RO.Ioana'), v('Karen', 'en-AU', 'com.apple.voice.compact.en-AU.Karen')];
  assert.deepEqual(rankVoices(list, 'en').map(x => x.name), ['Serena (Premium)', 'Samantha (Enhanced)', 'Daniel', 'Karen']);
  assert.deepEqual(rankVoices(list, 'ro').map(x => x.name), ['Ioana']);
});
test('Romanian names are split out for the Romanian voice', () => {
  assert.deepEqual(splitNames('In 300 metres, turn right onto Calea Turzii', ['Calea Turzii']), [['In 300 metres, turn right onto ', 'en'], ['Calea Turzii', 'ro']]);
  assert.deepEqual(splitNames('Turn left onto Strada Horea towards Turda', ['Turda', 'Strada Horea']),
    [['Turn left onto ', 'en'], ['Strada Horea', 'ro'], [' towards ', 'en'], ['Turda', 'ro']]);
  assert.deepEqual(splitNames('Rerouting', [undefined]), [['Rerouting', 'en']]);
});

import { spokenText } from './route.js';
test('the voice says one name per road', () => {
  const cases = [
    ['Turn right onto Calea Turzii/DN1/E81', 'Turn right onto Calea Turzii'],
    ['Turn right onto DN1/E81', 'Turn right onto DN1'],
    ['Turn left onto DN1/E60/E68', 'Turn left onto DN1'],
    ['Turn left onto DN1 / E60 / E68 towards Brașov', 'Turn left onto DN1 towards Brașov'],
    ['Keep left onto DN1/E60/Calea Florești towards Turda/Cluj-Napoca', 'Keep left onto Calea Florești towards Turda'],
    ['Take the exit onto A3 towards Târgu Mureș/Sighișoara then keep left', 'Take the exit onto A3 towards Târgu Mureș then keep left'],
    ['Continue on DN1 (E60, E68)', 'Continue on DN1'],
    ['Turn right onto Strada Piața de Flori/DJ107', 'Turn right onto Strada Piața de Flori'],
    ['Turn left onto Strada Horea', 'Turn left onto Strada Horea'],
    ['Turn left onto DN1C/DN1', 'Turn left onto DN1C'],
  ];
  for (const [msg, want] of cases) assert.equal(spokenText(msg), want);
});

import { nightStyle } from './route.js';
test('night map recolours the day style', () => {
  const day = { version: 8, layers: [
    { id: 'background', type: 'background', paint: { 'background-color': '#f8f4f0' } },
    { id: 'natural_earth', type: 'raster', paint: {} },
    { id: 'road_motorway_casing', type: 'line', paint: { 'line-color': '#e9ac77', 'line-width': 3 } },
    { id: 'road_motorway', type: 'line', paint: { 'line-color': 'x' } },
    { id: 'road_minor', type: 'line', paint: { 'line-color': '#fff' } },
    { id: 'water', type: 'fill', paint: { 'fill-color': 'blue' } },
    { id: 'label_city', type: 'symbol', paint: { 'text-color': '#000' } },
    { id: 'building-3d', type: 'fill-extrusion', paint: {} }] };
  const n = Object.fromEntries(nightStyle(day).layers.map(l => [l.id, l.paint]));
  assert.equal(n.natural_earth, undefined); // the bright relief raster is dropped
  assert.equal(n.background['background-color'], '#232C3E');
  assert.equal(n.road_motorway_casing['line-color'], '#161C2A'); // edges, not the road colour
  assert.equal(n.road_motorway_casing['line-width'], 3); // widths kept
  assert.equal(n.road_motorway['line-color'], '#7484A8');
  assert.equal(n.road_minor['line-color'], '#465169');
  assert.equal(n.water['fill-color'], '#172030');
  assert.deepEqual([n.label_city['text-color'], n.label_city['text-halo-color']], ['#D3DBE8', '#1A2131']);
  assert.equal(n['building-3d']['fill-extrusion-color'], '#323D55');
});

import { sightKind, sightsQuery, sightsAhead } from './route.js';
test('sights: kinds, query and order along the road', () => {
  assert.equal(sightKind({ historic: 'castle', name: 'Castelul Bran' }), 'Castle');
  assert.equal(sightKind({ historic: 'castle' }), null); // no name: nothing to show
  assert.equal(sightKind({ tourism: 'museum', name: 'Muzeul Satului' }), null); // museums only when well known
  assert.equal(sightKind({ tourism: 'museum', name: 'Muzeul Satului', wikidata: 'Q1' }), 'Museum');
  assert.equal(sightKind({ sport: 'shooting', leisure: 'sports_centre', name: 'Poligon' }), 'Shooting range');
  const q = sightsQuery([{ latitude: 45.5, longitude: 25.1 }, { latitude: 45.6, longitude: 25.2 }]);
  assert.match(q, /nwr\["historic"="castle"\]\["name"\]\(45\.4551,25\.0359,45\.6449,25\.2641\);/); // the line's box, 5 km wider
  assert.match(q, /nwr\["tourism"="museum"\]\["name"\]\["wikidata"\]\(/);
  const pts = [{ latitude: 45, longitude: 25 }, { latitude: 45.1, longitude: 25 }, { latitude: 45.2, longitude: 25 }];
  const cum = cumulative(pts);
  const els = [
    { tags: { name: 'Far', historic: 'castle' }, lat: 45.15, lon: 25.2 }, // ~16 km off
    { tags: { name: 'B', natural: 'waterfall' }, lat: 45.18, lon: 25.01 },
    { tags: { name: 'A', historic: 'castle' }, center: { lat: 45.05, lon: 24.99 } }, // a way: its centre
    { tags: { name: 'A', historic: 'castle' }, lat: 45.05, lon: 24.99 }, // same place twice
    { tags: { name: 'Behind', tourism: 'zoo' }, lat: 44.99, lon: 25 },
  ];
  assert.deepEqual(sightsAhead(els, pts, cum, 0).map(s => [s.name, s.kind]), [['A', 'Castle'], ['B', 'Waterfall']]);
});

import { townsOn, viaTowns } from './route.js';
test('towns on a route: biggest, in road order, not the ends', () => {
  const pts = [], T = [['Start', 45, 25, 900000], ['Suburb', 45.03, 25, 90000], ['Small', 45.1, 25.001, 5000], ['Big', 45.3, 25.002, 200000],
    ['Mid', 45.2, 24.999, 40000], ['Off', 45.2, 25.2, 300000], ['End', 45.4, 25, 800000]];
  for (let i = 0; i <= 400; i++) pts.push({ latitude: 45 + i * .001, longitude: 25 });
  const cum = cumulative(pts);
  assert.deepEqual(townsOn(T, pts).map(t => t.name), ['Big', 'Mid', 'Small']);
  assert.deepEqual(viaTowns(T, pts, cum, 2), ['Mid', 'Big']);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOCAL_MAP_PLACES,
  REGION_VIEWPORTS,
  buildZoomedViewport,
  calculateOfflineRoute,
  computeCompassBearing,
  haversineDistanceKm,
  parseMapQueryIntent,
  projectLatLngToSvg,
  searchLocalPlaces,
} from './localOfflineMaps.ts';

test('haversineDistanceKm and computeCompassBearing compute accurate offline distance between Bengaluru and Mysuru', () => {
  const blr = LOCAL_MAP_PLACES.find((p) => p.id === 'bengaluru')!;
  const mys = LOCAL_MAP_PLACES.find((p) => p.id === 'mysuru')!;

  const dist = haversineDistanceKm(blr, mys);
  assert.ok(dist > 120 && dist < 138, `Expected ~128km straight-line, got ${dist}`);

  const { bearingDeg, compassDirection } = computeCompassBearing(blr, mys);
  assert.ok(bearingDeg >= 210 && bearingDeg <= 255, `Expected SW bearing, got ${bearingDeg}`);
  assert.ok(compassDirection.includes('S') && compassDirection.includes('W'));

  const route = calculateOfflineRoute(blr, mys);
  assert.ok(route.roadEstimateKm > route.distanceKm);
  assert.equal(route.travelTimes.flight, null); // < 300km
  assert.ok(route.travelTimes.drive.includes('h'));
});

test('parseMapQueryIntent extracts offline two-city route, single place, and regional maps accurately', () => {
  const r1 = parseMapQueryIntent('Calculate distance from Bengaluru to Mumbai');
  assert.equal(r1.isMapQuery, true);
  assert.equal(r1.region, 'india');
  assert.equal(r1.route?.origin.id, 'bengaluru');
  assert.equal(r1.route?.destination.id, 'mumbai');
  assert.ok((r1.route?.distanceKm ?? 0) > 800 && (r1.route?.distanceKm ?? 0) < 900);
  assert.ok(r1.route?.travelTimes.flight !== null);

  const r2 = parseMapQueryIntent('Show offline map of Karnataka');
  assert.equal(r2.isMapQuery, true);
  assert.equal(r2.region, 'karnataka');
  assert.ok(r2.visualSpec !== null);

  const r3 = parseMapQueryIntent('Where is Tokyo on the map?');
  assert.equal(r3.isMapQuery, true);
  assert.equal(r3.focusPlace?.id, 'tokyo');
  assert.equal(r3.region, 'world');

  const r4 = parseMapQueryIntent('Explain Newton second law of motion');
  assert.equal(r4.isMapQuery, false);
});

test('searchLocalPlaces finds places by alias and custom pins and projectLatLngToSvg stays within bounds', () => {
  const customPin = {
    id: 'pin-home',
    name: 'Mithun Research Lab',
    region: 'Karnataka',
    country: 'India',
    lat: 12.98,
    lng: 77.6,
    category: 'custom' as const,
    highlights: 'Saved offline pin',
  };
  const byAlias = searchLocalPlaces('bangalore', [customPin]);
  assert.equal(byAlias[0]?.id, 'bengaluru');

  const byCustom = searchLocalPlaces('Mithun Research', [customPin]);
  assert.equal(byCustom[0]?.id, 'pin-home');

  const zoomed = buildZoomedViewport(REGION_VIEWPORTS.india, 2, { lat: 12.97, lng: 77.59 });
  const pt = projectLatLngToSvg(12.97, 77.59, zoomed, 640, 360);
  assert.ok(Math.abs(pt.x - 320) < 2);
  assert.ok(Math.abs(pt.y - 180) < 2);
});

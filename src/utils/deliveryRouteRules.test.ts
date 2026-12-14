import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDeliveryStatusLabel,
  formatRouteDistance,
  formatRouteDuration,
  getNextDeliveryStatus,
  isMapsQuotaError,
  serializeRouteEndpoint,
} from './deliveryRouteRules.ts';

test('formatRouteDistance and formatRouteDuration format metric and time cleanly', () => {
  assert.equal(formatRouteDistance(650), '650 m');
  assert.equal(formatRouteDistance(4320), '4.3 km');
  assert.equal(formatRouteDistance(0), '');

  assert.equal(formatRouteDuration(12 * 60000), '12 min');
  assert.equal(formatRouteDuration(75 * 60000), '1 hr 15 min');
  assert.equal(formatRouteDuration(120 * 60000), '2 hr');
  assert.equal(formatRouteDuration(0), '');
});

test('isMapsQuotaError catches quota exhaustion without false positives on normal errors', () => {
  assert.equal(isMapsQuotaError({ status: 429 }), true);
  assert.equal(isMapsQuotaError({ status: 'RESOURCE_EXHAUSTED' }), true);
  assert.equal(isMapsQuotaError({ status: 'OVER_QUERY_LIMIT' }), true);
  assert.equal(isMapsQuotaError(new Error('OverQuotaMapError: daily cap reached')), true);

  assert.equal(isMapsQuotaError(new Error('ZERO_RESULTS')), false);
  assert.equal(isMapsQuotaError(new Error('Network offline')), false);
  assert.equal(isMapsQuotaError({ status: 404 }), false);
  assert.equal(isMapsQuotaError(null), false);
});

test('serializeRouteEndpoint produces deterministic primitive keys', () => {
  assert.equal(
    serializeRouteEndpoint({ location: { lat: 37.4275123, lng: -122.1697456 } }),
    'll:37.427512,-122.169746'
  );
  assert.equal(serializeRouteEndpoint({ placeId: 'ChIJ_abc123' }), 'pid:ChIJ_abc123');
  assert.equal(serializeRouteEndpoint({ address: '  Main Library  ' }), 'addr:main library');
  assert.equal(serializeRouteEndpoint(null), '');
});

test('delivery milestone progression transitions cleanly from pending_pickup to delivered', () => {
  assert.equal(getNextDeliveryStatus('pending_pickup'), 'courier_assigned');
  assert.equal(getNextDeliveryStatus('courier_assigned'), 'in_transit');
  assert.equal(getNextDeliveryStatus('in_transit'), 'delivered');
  assert.equal(getNextDeliveryStatus('delivered'), null);
  assert.equal(getNextDeliveryStatus('self_pickup'), null);

  assert.equal(formatDeliveryStatusLabel('in_transit'), 'In Transit');
  assert.equal(formatDeliveryStatusLabel('pending_pickup'), 'Pending Pickup');
});

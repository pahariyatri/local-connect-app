// Run: npm run test:unit — T15 builder counts stays and rides separately.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { supplyKind, supplyLabel, emptyCounts } from '../../utils/liveSupply.ts';

test('a taxi is a ride, not a stay', () => {
  assert.equal(supplyKind('PER_VEHICLE_TRIP'), 'ride');
  assert.equal(supplyKind('PER_VEHICLE_DAY'), 'ride');
  assert.equal(supplyKind('PER_ROOM_NIGHT'), 'stay');
  assert.equal(supplyKind('PER_PERSON_NIGHT'), 'stay');
  assert.equal(supplyKind('PER_PERSON_ACTIVITY'), 'activity');
  assert.equal(supplyKind(undefined), 'other');
});

test('labels only name what exists', () => {
  assert.equal(supplyLabel({ ...emptyCounts(), ride: 1 }), '1 verified ride');
  assert.equal(supplyLabel({ ...emptyCounts(), stay: 2, ride: 6 }), '2 verified stays · 6 rides');
  assert.equal(supplyLabel({ ...emptyCounts(), stay: 1, activity: 3 }), '1 verified stay · 3 activities');
  assert.equal(supplyLabel(emptyCounts()), '');
});

test('R2-T11: home chips only for towns with listings, preferred order first', async () => {
  const { livePlacePicks } = await import('../../utils/liveSupply.ts');
  const svc = (city) => ({ addresses: [{ city, isPrimary: true }] });
  const services = [svc('Kasol'), svc('Kasol'), svc('Shimla'), svc('Tosh'), svc('Solan'), svc('Solan'), { addresses: [] }];
  assert.deepEqual(livePlacePicks(services, ['Kasol', 'Tosh', 'Kalga', 'Kheerganga', 'Kasauli']), ['Kasol', 'Tosh', 'Solan', 'Shimla']);
  assert.deepEqual(livePlacePicks([], ['Kasol']), []);
  assert.deepEqual(livePlacePicks(services, ['Kasol'], 2), ['Kasol', 'Solan']);
});

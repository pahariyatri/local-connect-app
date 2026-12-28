// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { servicePriceUnit } from '../../utils/price.ts';

test('per-person stay is labelled per person, not per night', () => {
  assert.deepEqual(servicePriceUnit({ pricingUnit: 'PER_PERSON_NIGHT', priceUnit: 'night' }), { short: 'person / night', long: 'per person per night' });
});

test('room, vehicle and activity units', () => {
  assert.equal(servicePriceUnit({ pricingUnit: 'PER_ROOM_NIGHT' }).long, 'per room per night');
  assert.equal(servicePriceUnit({ pricingUnit: 'PER_VEHICLE_TRIP' }).short, 'trip');
  assert.equal(servicePriceUnit({ pricingUnit: 'PER_PERSON_ACTIVITY' }).long, 'per person');
});

test('FIXED shows no unit even for a stay category', () => {
  assert.equal(servicePriceUnit({ pricingUnit: 'FIXED', priceUnit: 'night' }), null);
});

test('older responses without pricingUnit fall back to the category unit', () => {
  assert.equal(servicePriceUnit({ priceUnit: 'night' }).long, 'per night');
  assert.equal(servicePriceUnit({ priceUnit: 'service' }), null);
  assert.equal(servicePriceUnit(null), null);
});

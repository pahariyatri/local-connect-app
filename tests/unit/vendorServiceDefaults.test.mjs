// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_UNIT_BY_VENDOR_TYPE, DEFAULT_SERVICE_NAME_BY_VENDOR_TYPE, PRICING_UNIT_OPTIONS } from '../../lib/vendorServiceDefaults.ts';

test('every onboarding category has a valid default pricing unit', () => {
  const ids = PRICING_UNIT_OPTIONS.map((o) => o.id);
  for (const unit of Object.values(DEFAULT_UNIT_BY_VENDOR_TYPE)) assert.ok(ids.includes(unit));
  assert.equal(DEFAULT_UNIT_BY_VENDOR_TYPE.hotel, 'PER_ROOM_NIGHT');
  assert.equal(DEFAULT_UNIT_BY_VENDOR_TYPE.transport, 'PER_VEHICLE_TRIP');
});

test('agency has no prefilled service name', () => {
  assert.equal(DEFAULT_SERVICE_NAME_BY_VENDOR_TYPE.agency, '');
});

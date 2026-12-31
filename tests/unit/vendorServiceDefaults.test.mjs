// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_UNIT_BY_VENDOR_TYPE, DEFAULT_SERVICE_NAME_BY_VENDOR_TYPE, PRICING_UNIT_OPTIONS, defaultsForCategory, capacityFieldFor } from '../../lib/vendorServiceDefaults.ts';

test('every onboarding category has a valid default pricing unit', () => {
  const ids = PRICING_UNIT_OPTIONS.map((o) => o.id);
  for (const unit of Object.values(DEFAULT_UNIT_BY_VENDOR_TYPE)) assert.ok(ids.includes(unit));
  assert.equal(DEFAULT_UNIT_BY_VENDOR_TYPE.hotel, 'PER_ROOM_NIGHT');
  assert.equal(DEFAULT_UNIT_BY_VENDOR_TYPE.transport, 'PER_VEHICLE_TRIP');
});

test('agency has no prefilled service name', () => {
  assert.equal(DEFAULT_SERVICE_NAME_BY_VENDOR_TYPE.agency, '');
});

test('defaultsForCategory: bikes/scooters per bike per day, taxis per vehicle trip with seats', () => {
  assert.equal(defaultsForCategory('Bike Rentals').unit, 'PER_VEHICLE_DAY');
  assert.equal(defaultsForCategory('Bike Rentals').capacityDefault, 2);
  assert.equal(defaultsForCategory('Transport', 'Activa scooter rental').unit, 'PER_VEHICLE_DAY');
  assert.equal(defaultsForCategory('Motorcycle hire').unit, 'PER_VEHICLE_DAY');
  assert.equal(defaultsForCategory('Taxi Services').unit, 'PER_VEHICLE_TRIP');
  assert.equal(defaultsForCategory('Taxi Services').capacityLabel, 'Seats (passengers)');
  assert.equal(defaultsForCategory('Taxi Services').capacityDefault, 4);
  assert.equal(defaultsForCategory('Hotels').capacityLabel, 'Guests per room');
  assert.ok(PRICING_UNIT_OPTIONS.some((o) => o.id === 'PER_VEHICLE_DAY'));
});

test('capacityFieldFor labels follow the pricing unit', () => {
  assert.equal(capacityFieldFor('PER_ROOM_NIGHT').capacityLabel, 'Guests per room');
  assert.equal(capacityFieldFor('PER_VEHICLE_TRIP').capacityLabel, 'Seats (passengers)');
  assert.equal(capacityFieldFor('PER_VEHICLE_DAY').capacityLabel, 'Riders per bike');
  assert.equal(capacityFieldFor('PER_PERSON_ACTIVITY').capacityLabel, 'Group size');
});

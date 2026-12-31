// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { servicePriceUnit, guestCountLabel, capacityLabel, countNoun, seatsUnknown, requestHref } from '../../utils/price.ts';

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

test('guestCountLabel: taxi shows passengers, bikes show bikes, others guests, singular handled', () => {
  assert.equal(guestCountLabel({ pricingUnit: 'PER_VEHICLE_TRIP' }, 2), '2 passengers');
  assert.equal(guestCountLabel({ pricingUnit: 'PER_VEHICLE_TRIP' }, 1), '1 passenger');
  assert.equal(guestCountLabel({ pricingUnit: 'PER_VEHICLE_DAY' }, 3, 2), '2 bikes');
  assert.equal(guestCountLabel({ pricingUnit: 'PER_VEHICLE_DAY' }, 1, 1), '1 bike');
  assert.equal(guestCountLabel({ pricingUnit: 'PER_VEHICLE_DAY' }, 2), '2 riders');
  assert.equal(guestCountLabel({ pricingUnit: 'PER_PERSON_ACTIVITY' }, 2), '2 guests');
  assert.equal(guestCountLabel({ pricingUnit: 'PER_ROOM_NIGHT' }, 1), '1 guest');
  assert.equal(guestCountLabel(null, 3), '3 guests');
});

test('bike rental unit: per bike per day', () => {
  assert.deepEqual(servicePriceUnit({ pricingUnit: 'PER_VEHICLE_DAY' }), { short: 'bike / day', long: 'per bike per day' });
});

test('capacityLabel per unit; a taxi never reads "Up to 1 guest"', () => {
  assert.equal(capacityLabel({ pricingUnit: 'PER_VEHICLE_TRIP', capacity: 7 }, 'short'), '7 seats');
  assert.equal(capacityLabel({ pricingUnit: 'PER_VEHICLE_TRIP', capacity: 7 }), 'Up to 7 passengers');
  assert.equal(capacityLabel({ pricingUnit: 'PER_VEHICLE_TRIP', capacity: 1 }), 'Seats: ask the host');
  assert.equal(capacityLabel({ pricingUnit: 'PER_VEHICLE_TRIP', capacity: 1 }, 'short'), 'Seats: ask the host');
  assert.equal(capacityLabel({ pricingUnit: 'PER_ROOM_NIGHT', capacity: 2 }), 'Up to 2 guests per room');
  assert.equal(capacityLabel({ pricingUnit: 'PER_ROOM_NIGHT', capacity: 1 }), 'Up to 1 guest per room');
  assert.equal(capacityLabel({ pricingUnit: 'PER_VEHICLE_DAY', capacity: 2 }), 'Up to 2 riders per bike');
  assert.equal(capacityLabel({ pricingUnit: 'PER_PERSON_ACTIVITY', capacity: 8 }), 'Up to 8 guests');
  assert.equal(capacityLabel({ pricingUnit: 'PER_PERSON_ACTIVITY', capacity: 0 }), null);
});

test('seatsUnknown only for taxis with capacity <= 1', () => {
  assert.equal(seatsUnknown({ pricingUnit: 'PER_VEHICLE_TRIP', capacity: 1 }), true);
  assert.equal(seatsUnknown({ pricingUnit: 'PER_VEHICLE_TRIP', capacity: null }), true);
  assert.equal(seatsUnknown({ pricingUnit: 'PER_VEHICLE_TRIP', capacity: 4 }), false);
  assert.equal(seatsUnknown({ pricingUnit: 'PER_ROOM_NIGHT', capacity: 1 }), false);
});

test('countNoun and request link', () => {
  assert.equal(countNoun('PER_VEHICLE_TRIP', 3), 'passengers');
  assert.equal(countNoun('PER_VEHICLE_DAY', 1), 'bike');
  assert.equal(countNoun('PER_ROOM_NIGHT', 2), 'guests');
  assert.equal(requestHref('PER_VEHICLE_TRIP', 'Kasol'), '/request?category=transport&source=service_page&place=Kasol');
  assert.equal(requestHref('PER_ROOM_NIGHT'), '/request?category=stay&source=service_page');
});

test('H9: host stock is counted in rooms / beds / vehicles / bikes / places, never "units"', async () => {
  const { inventoryNoun } = await import('../../utils/price.ts');
  assert.equal(inventoryNoun('PER_ROOM_NIGHT'), 'rooms');
  assert.equal(inventoryNoun('PER_ROOM_NIGHT', 'units', 1), 'room');
  assert.equal(inventoryNoun('PER_PERSON_NIGHT', null), 'beds');
  assert.equal(inventoryNoun('PER_VEHICLE_TRIP', 'Units'), 'vehicles');
  assert.equal(inventoryNoun('PER_VEHICLE_DAY', ''), 'bikes');
  assert.equal(inventoryNoun('PER_PERSON_ACTIVITY'), 'places');
  assert.equal(inventoryNoun(undefined, 'unit', 1), 'place');
  // a host's own word is kept
  assert.equal(inventoryNoun('PER_ROOM_NIGHT', 'cottages'), 'cottages');
});

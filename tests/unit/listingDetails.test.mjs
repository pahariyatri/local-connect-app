// Run: npm run test:unit — R4-T13 required listing details (mirror of the API rule).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listingKind, missingListingDetails, listingDetailsPayload, listingDetailLines, listingDetailsPrompt, timeLabel } from '../../utils/listingDetails.ts';

test('kind by pricing unit', () => {
  assert.equal(listingKind('PER_ROOM_NIGHT'), 'stay');
  assert.equal(listingKind('PER_PERSON_NIGHT'), 'stay');
  assert.equal(listingKind('PER_VEHICLE_TRIP'), 'vehicle');
  assert.equal(listingKind('PER_VEHICLE_DAY'), 'bike');
  assert.equal(listingKind('PER_PERSON_ACTIVITY'), 'other');
});

test('missing details per kind (same labels as the API)', () => {
  assert.deepEqual(missingListingDetails(null, 'PER_ROOM_NIGHT'), ['check-in time', 'check-out time', 'road access', 'amenities']);
  assert.deepEqual(missingListingDetails({ checkInTime: '13:00', checkOutTime: '11:00', roadAccess: 'WALK', amenities: ['wifi'] }, 'PER_ROOM_NIGHT'), ['road access']);
  assert.deepEqual(missingListingDetails({ checkInTime: '13:00', checkOutTime: '11:00', roadAccess: 'WALK', walkMinutes: 5, amenities: ['wifi'] }, 'PER_ROOM_NIGHT'), []);
  assert.deepEqual(missingListingDetails({ ac: false }, 'PER_VEHICLE_TRIP'), ['luggage space']);
  assert.deepEqual(missingListingDetails({ luggageBags: 0, ac: false }, 'PER_VEHICLE_TRIP'), []);
  assert.deepEqual(missingListingDetails({}, 'PER_VEHICLE_DAY'), ['helmet included (yes or no)']);
  assert.deepEqual(missingListingDetails({}, 'PER_PERSON_ACTIVITY'), []);
});

test('payload keeps only the fields for the kind', () => {
  const all = { checkInTime: '13:00', checkOutTime: '11:00', roadAccess: 'MOTORABLE', walkMinutes: 9, roadAccessNote: '  ', amenities: ['wifi'], luggageBags: 2, ac: true, helmetIncluded: true };
  assert.deepEqual(listingDetailsPayload(all, 'PER_ROOM_NIGHT'), { checkInTime: '13:00', checkOutTime: '11:00', roadAccess: 'MOTORABLE', amenities: ['wifi'] });
  assert.deepEqual(listingDetailsPayload(all, 'PER_VEHICLE_TRIP'), { luggageBags: 2, ac: true });
  assert.deepEqual(listingDetailsPayload(all, 'PER_VEHICLE_DAY'), { helmetIncluded: true });
  assert.deepEqual(listingDetailsPayload(all, 'FIXED'), {});
});

test('service page lines show only what the host gave', () => {
  assert.equal(timeLabel('13:00'), '1:00 pm');
  assert.equal(timeLabel('00:30'), '12:30 am');
  const l = listingDetailLines({ checkInTime: '13:00', checkOutTime: '11:00', roadAccess: 'WALK', walkMinutes: 10, roadAccessNote: 'Steps down to the river', amenities: ['wifi', 'hot_water', 'nope'] });
  assert.equal(l.checkInOut, 'Check-in from 1:00 pm · Check-out by 11:00 am');
  assert.equal(l.road, '10 min walk from the road. Steps down to the river');
  assert.deepEqual(l.amenities, ['Wi-Fi', 'Hot water']);
  assert.deepEqual(listingDetailLines(null), { checkInOut: null, road: null, amenities: [], vehicle: [] });
  assert.deepEqual(listingDetailLines({ ac: true, luggageBags: 3 }).vehicle, ['AC', 'Luggage: 3 bags']);
  assert.deepEqual(listingDetailLines({ helmetIncluded: true }).vehicle, ['Helmet included']);
});

test('host prompt for an existing listing', () => {
  assert.equal(listingDetailsPrompt(['check-in time', 'road access']), 'Add check-in time and road access');
  assert.equal(listingDetailsPrompt(['check-in time', 'check-out time', 'road access']), 'Add check-in time, check-out time and road access');
  assert.equal(listingDetailsPrompt([]), null);
});

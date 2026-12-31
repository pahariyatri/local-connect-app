// Run: npm run test:unit — T6 My Trips tabs, labels, photos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tripTab, tripStatusLabel, tripPhoto, lastTripDay } from '../../utils/travelerTrips.ts';

const today = '2026-12-31';
const b = (status, travelDate, extra = {}) => ({ status, travelDate, ...extra });

test('expired, cancelled, declined and refunded never sit in Upcoming', () => {
  for (const s of ['EXPIRED', 'ABANDONED', 'CANCELLED', 'REFUNDED', 'VENDOR_REJECTED']) {
    assert.equal(tripTab(b(s, '2027-02-10'), today), 'closed', s);
  }
});

test('an unpaid request whose date has passed is closed, not upcoming or past', () => {
  assert.equal(tripTab(b('CREATED', '2026-11-20'), today), 'closed');
  assert.equal(tripStatusLabel(b('CREATED', '2026-11-20'), today), 'Date passed');
  assert.equal(tripTab(b('PAYMENT_PENDING', '2026-11-20'), today), 'closed');
});

test('paid trips move to Past after their last day (end date counts)', () => {
  assert.equal(tripTab(b('CONFIRMED', '2026-12-29'), today), 'past');
  assert.equal(tripTab(b('CONFIRMED', '2026-12-29', { metadata: { endDate: '2027-01-02' } }), today), 'upcoming');
  assert.equal(lastTripDay(b('CONFIRMED', '2026-12-29T00:00:00.000Z', { metadata: { endDate: '2027-01-02' } })), '2027-01-02');
  assert.equal(tripTab(b('COMPLETED', '2027-03-01'), today), 'past');
});

test('live requests dated today or later are Upcoming', () => {
  assert.equal(tripTab(b('CREATED', today), today), 'upcoming');
  assert.equal(tripTab(b('CONFIRMED', '2027-01-05'), today), 'upcoming');
});

test('unpaid reads "Payment due", never "Pending" or "Processing"', () => {
  for (const s of ['CREATED', 'PAYMENT_FAILED', 'VENDOR_ACCEPTED']) assert.equal(tripStatusLabel(b(s, '2027-02-10'), today), 'Payment due', s);
  // R2-T6: an open Razorpay order is not a payment in progress.
  assert.equal(tripStatusLabel(b('PAYMENT_PENDING', '2027-02-10'), today), 'Payment due');
  assert.equal(tripStatusLabel(b('PAYMENT_PENDING', '2027-02-10'), today, { paymentVerifying: true }), 'Payment in progress');
  assert.equal(tripStatusLabel(b('CREATED', '2027-02-10'), today, { paymentVerifying: true }), 'Payment due');
});

test('paid but host has not answered is not called Confirmed', () => {
  assert.equal(tripStatusLabel(b('CONFIRMED', '2027-02-10', { items: [{ status: 'PENDING' }] }), today), 'Paid – waiting for host');
  assert.equal(tripStatusLabel(b('CONFIRMED', '2027-02-10', { items: [{ status: 'ACCEPTED' }] }), today), 'Confirmed');
  assert.equal(tripStatusLabel(b('EXPIRED', '2027-02-10'), today), 'Expired');
  assert.equal(tripStatusLabel(b('VENDOR_REJECTED', '2027-02-10'), today), 'Declined by host');
});

test('partner requests keep their own words', () => {
  assert.equal(tripStatusLabel(b('CREATED', '2027-02-10', { source: 'PARTNER', items: [{ status: 'PENDING' }] }), today), 'Partner request');
  assert.equal(tripStatusLabel(b('CREATED', '2027-02-10', { source: 'PARTNER', items: [{ status: 'ACCEPTED' }] }), today), 'Partner accepted');
});

test('card photo is the listing photo, skipping replaced items and the API placeholder', () => {
  assert.equal(tripPhoto({ items: [{ status: 'REPLACED', service: { thumbnail: 'https://x/old.jpg' } }, { status: 'PENDING', service: { thumbnail: 'https://x/new.jpg' } }] }), 'https://x/new.jpg');
  assert.equal(tripPhoto({ items: [{ status: 'PENDING', service: { thumbnail: 'https://api/images/destination-placeholder.jpg', images: [] } }] }), null);
  assert.equal(tripPhoto({ items: [{ status: 'PENDING', service: { thumbnail: null, images: ['https://x/g.jpg'] } }] }), 'https://x/g.jpg');
  assert.equal(tripPhoto({}), null);
});

import { profileStats } from '../../utils/travelerTrips.ts';

test('T9 profile counts paid bookings only (unpaid #58/#44-style requests excluded)', () => {
  const s = profileStats([
    { status: 'CREATED', totalAmount: 6000, reservationFeeAmount: 300 },        // unpaid
    { status: 'PAYMENT_PENDING', totalAmount: 4000, reservationFeeAmount: 200 }, // unpaid
    { status: 'EXPIRED', totalAmount: 2800, reservationFeeAmount: 140 },
    { status: 'CANCELLED', totalAmount: 2800, reservationFeeAmount: 140 },
    { status: 'CONFIRMED', totalAmount: '5000.00', reservationFeeAmount: '250.00' },
    { status: 'COMPLETED', totalAmount: 6004, reservationFeeAmount: 300.2 },
  ]);
  assert.deepEqual(s, { trips: 2, completed: 1, spent: 11554.2 });
  assert.deepEqual(profileStats([]), { trips: 0, completed: 0, spent: 0 });
});

test('R3-DAY1: item overline: no "Day 1" on a single booking; "Day N of the trip" for a trip plan', async () => {
  const { travellerItemOverline } = await import('../../utils/travelerTrips.ts');
  const service = { addresses: [{ city: 'Tosh' }, { city: 'Kasol', isPrimary: true }] };
  assert.equal(travellerItemOverline('DIRECT_SEARCH', { day: 1, category: 'Homestays', service }), 'Homestays · Kasol');
  assert.equal(travellerItemOverline('DIRECT_SEARCH', { day: 1, category: 'Homestays' }), 'Homestays');
  assert.equal(travellerItemOverline(undefined, { day: 1, category: 'Taxi' }), 'Taxi');
  assert.equal(travellerItemOverline('TRIP_PLANNER', { day: 2, category: 'Homestays', service }), 'Day 2 of the trip · Homestays');
});

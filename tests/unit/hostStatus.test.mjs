// Run: npm run test:unit
// Round 2 NEW-6 / H9: one host-side status on Today, Bookings cards, tabs, calendar and detail.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hostStatus, hostItemStatus, hostTabOf, HOST_STATUS_LABEL, HOST_TAB_LABEL, HOST_STATUSES, feePaid, itemHeading, tripDayLabel } from '../../utils/vendorStage.ts';
import { formatDateRange } from '../../utils/date.ts';

test('NEW-6: an unanswered request is "Needs your answer", never "Awaiting payment"', () => {
  // Card on Today / Requests tab: item PENDING, booking CREATED (fee not paid yet).
  const item = { status: 'PENDING', booking: { id: 60, status: 'CREATED' } };
  assert.equal(hostItemStatus(item), 'needs_answer');
  assert.equal(HOST_STATUS_LABEL[hostItemStatus(item)], 'Needs your answer');
  // Same booking on the list / detail (API vendorStage).
  assert.equal(hostStatus({ id: 60, status: 'CREATED', vendorStage: 'needs_response' }), 'needs_answer');
  // Payment-first: fee already paid, still needs the answer.
  assert.equal(hostItemStatus({ status: 'PENDING', booking: { status: 'CONFIRMED' } }), 'needs_answer');
  assert.equal(feePaid('CONFIRMED'), true);
  assert.equal(feePaid('CREATED'), false);
});

test('NEW-6: card and detail agree for every state', () => {
  const cases = [
    [{ status: 'ACCEPTED', booking: { status: 'VENDOR_ACCEPTED' } }, { status: 'VENDOR_ACCEPTED', vendorStage: 'awaiting_payment' }, 'fee_due'],
    [{ status: 'ACCEPTED', booking: { status: 'CONFIRMED' } }, { status: 'CONFIRMED', vendorStage: 'confirmed' }, 'confirmed'],
    [{ status: 'ACCEPTED', booking: { status: 'COMPLETED' } }, { status: 'COMPLETED', vendorStage: 'completed' }, 'completed'],
    [{ status: 'PENDING', booking: { status: 'EXPIRED' } }, { status: 'EXPIRED', vendorStage: 'cancelled' }, 'expired'],
    [{ status: 'REJECTED', booking: { status: 'REPLACEMENT_REQUIRED' } }, { status: 'REPLACEMENT_REQUIRED', vendorStage: 'cancelled', vendorItems: [{ status: 'REJECTED' }] }, 'declined'],
    [{ status: 'PENDING', booking: { status: 'CANCELLED' } }, { status: 'CANCELLED', vendorStage: 'cancelled' }, 'cancelled'],
  ];
  for (const [item, booking, want] of cases) {
    assert.equal(hostItemStatus(item), want, JSON.stringify(item));
    assert.equal(hostStatus(booking), want, JSON.stringify(booking));
  }
});

test('NEW-6: staging #43 (EXPIRED) shows "Expired", not "Cancelled"', () => {
  assert.equal(HOST_STATUS_LABEL[hostStatus({ id: 43, status: 'EXPIRED', vendorStage: 'cancelled' })], 'Expired');
  assert.equal(hostStatus({ status: 'ABANDONED', vendorStage: 'cancelled' }), 'expired');
  assert.equal(hostStatus({ status: 'VENDOR_REJECTED', vendorStage: 'cancelled' }), 'declined');
  assert.equal(hostStatus({ status: 'REFUNDED', vendorStage: 'cancelled' }), 'cancelled');
  // Old payload without vendorStage still works.
  assert.equal(hostStatus({ status: 'EXPIRED' }), 'expired');
});

test('NEW-6: tab of every status; tab labels use the same words as the cards', () => {
  assert.equal(hostTabOf('needs_answer'), null); // the Requests tab
  assert.equal(hostTabOf('fee_due'), 'fee_due');
  assert.equal(HOST_TAB_LABEL.fee_due, HOST_STATUS_LABEL.fee_due);
  assert.equal(HOST_TAB_LABEL.confirmed, HOST_STATUS_LABEL.confirmed);
  for (const s of ['expired', 'declined', 'cancelled']) assert.equal(hostTabOf(s), 'closed');
  // Every status has a label and lands in exactly one place.
  for (const s of HOST_STATUSES) assert.ok(HOST_STATUS_LABEL[s]);
});

test('NEW-6: host cards show check-in to check-out', () => {
  assert.equal(formatDateRange('2027-02-03', '2027-02-05'), '3–5 Feb 2027');
  assert.equal(formatDateRange('2027-01-31', '2027-02-02'), '31 Jan – 2 Feb 2027');
  assert.equal(formatDateRange('2026-12-31', '2027-01-02'), '31 Dec 2026 – 2 Jan 2027');
  assert.equal(formatDateRange('2027-01-12T00:00:00.000Z', null), '12 Jan 2027');
  assert.equal(formatDateRange('2027-01-12', '2027-01-12'), '12 Jan 2027');
  assert.equal(formatDateRange(null, '2027-01-12'), '—');
});

test('H9: no "Day 1 · Homestays" on a direct booking; day only for a trip plan', () => {
  assert.equal(itemHeading(43, 'DIRECT_SEARCH', 1), 'Booking #43');
  assert.equal(itemHeading(43, 'PARTNER', 1), 'Booking #43');
  assert.equal(itemHeading(50, 'TRIP_PLANNER', 2), 'Booking #50 · Day 2 of the trip');
  assert.equal(tripDayLabel('DIRECT_SEARCH', 1), null);
});

// Run: npm run test:unit
// UX round 2: P4 close-reason fallback, NEW-9 one label rule + money line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookingStateLabel, closeReasonOf, closeReasonShort, expiredBookingMessage } from '../../lib/status-labels.ts';

const direct = (status, items, extra = {}) => ({ status, source: 'DIRECT_SEARCH', reservationFeeAmount: '220.00', items: items.map((s) => ({ status: s })), ...extra });

test('P4: #44 (EXPIRED, no closeReason, host never answered, order expired unpaid) = fee not paid', () => {
  const b44 = direct('EXPIRED', ['PENDING'], { reservationFeeAmount: '140.00', payments: [{ status: 'EXPIRED' }] });
  assert.equal(closeReasonOf(b44), 'PAYMENT_NOT_COMPLETED');
  assert.equal(expiredBookingMessage(closeReasonOf(b44)), 'The reservation fee was not paid in time. No money was taken.');
});

test('P4: stored closeReason wins; declined and never replaced; partner; abandoned; open bookings', () => {
  assert.equal(closeReasonOf(direct('EXPIRED', ['PENDING'], { metadata: { closeReason: 'NO_HOST_RESPONSE' } })), 'NO_HOST_RESPONSE');
  assert.equal(closeReasonOf(direct('EXPIRED', ['REJECTED'])), 'NO_REPLACEMENT_CHOSEN');
  assert.equal(closeReasonOf(direct('EXPIRED', ['REJECTED', 'REPLACED'])), 'NO_REPLACEMENT_CHOSEN');
  assert.equal(closeReasonOf({ status: 'EXPIRED', source: 'PARTNER', reservationFeeAmount: '0', items: [{ status: 'PENDING' }] }), 'NO_HOST_RESPONSE');
  assert.equal(closeReasonOf(direct('EXPIRED', ['PENDING'], { payments: [{ status: 'REFUNDED' }] })), 'NO_HOST_RESPONSE');
  assert.equal(closeReasonOf(direct('ABANDONED', ['ACCEPTED'])), 'PAYMENT_NOT_COMPLETED');
  assert.equal(closeReasonOf(direct('CONFIRMED', ['ACCEPTED'])), null);
  assert.equal(closeReasonShort('PAYMENT_NOT_COMPLETED'), 'fee not paid in time');
  assert.equal(closeReasonShort(null), null);
});

test('NEW-9: #60 (CREATED, host accepted) and VENDOR_ACCEPTED read the same', () => {
  assert.equal(bookingStateLabel(direct('CREATED', ['ACCEPTED'])), 'Host accepted, fee due');
  assert.equal(bookingStateLabel(direct('VENDOR_ACCEPTED', ['ACCEPTED'])), 'Host accepted, fee due');
  assert.equal(bookingStateLabel(direct('PAYMENT_PENDING', ['ACCEPTED'])), 'Host accepted, fee due');
});

test('NEW-9: #57 partner booking (no fee) never says fee due', () => {
  const p = { status: 'VENDOR_ACCEPTED', source: 'PARTNER', reservationFeeAmount: '0.00', items: [{ status: 'ACCEPTED' }] };
  assert.equal(bookingStateLabel(p), 'Host accepted');
  assert.equal(bookingStateLabel({ ...p, status: 'CREATED', items: [{ status: 'PENDING' }] }), 'Waiting for host');
  assert.equal(bookingStateLabel({ ...p, status: 'CREATED', items: [{ status: 'REJECTED' }] }), 'Host declined');
});

test('NEW-9: unpaid with no host answer, declined, payment failed', () => {
  assert.equal(bookingStateLabel(direct('CREATED', ['PENDING'])), 'Requested, fee due');
  assert.equal(bookingStateLabel(direct('PAYMENT_PENDING', ['PENDING'])), 'Payment due');
  assert.equal(bookingStateLabel(direct('CREATED', ['ACCEPTED', 'REJECTED'])), 'Host declined, pick another');
  assert.equal(bookingStateLabel(direct('PAYMENT_FAILED', ['ACCEPTED'])), 'Host accepted, payment failed');
  assert.equal(bookingStateLabel(direct('PAYMENT_FAILED', ['PENDING'])), 'Payment failed');
  // removed / replaced lines do not count
  assert.equal(bookingStateLabel(direct('CREATED', ['ACCEPTED', 'REMOVED'])), 'Host accepted, fee due');
});

test('NEW-10: #3 paid booking whose host declined (still CONFIRMED) is labelled truthfully', () => {
  assert.equal(bookingStateLabel({ status: 'CONFIRMED', source: 'DIRECT_SEARCH', reservationFeeAmount: '125', itemStatuses: ['REJECTED'] }), 'Paid, host declined');
  assert.equal(bookingStateLabel(direct('CONFIRMED', ['PENDING'])), 'Paid, waiting for host');
  assert.equal(bookingStateLabel(direct('CONFIRMED', ['ACCEPTED'])), 'Confirmed');
  assert.equal(bookingStateLabel({ status: 'CONFIRMED' }), 'Confirmed');
  assert.equal(bookingStateLabel(direct('EXPIRED', ['PENDING'])), 'Expired');
});


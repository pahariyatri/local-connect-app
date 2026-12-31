// Run: npm run test:unit
// R3-ADM: an expired order on a booking that can still be paid is not final.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paymentStateLabel, PAYABLE_BOOKING_STATUSES } from '../../lib/status-labels.ts';

const b = (status, extra = {}) => ({ status, source: 'DIRECT_SEARCH', reservationFeeAmount: '220.00', ...extra });

test('#59 / #60: expired order, host accepted, fee still due', () => {
  for (const s of ['CREATED', 'VENDOR_ACCEPTED']) {
    assert.equal(paymentStateLabel('EXPIRED', b(s, { items: [{ status: 'ACCEPTED' }] })), 'Previous payment attempt expired · fee still due', s);
  }
  assert.equal(paymentStateLabel('CANCELLED', b('PAYMENT_PENDING')), 'Checkout closed · fee still due');
  assert.equal(paymentStateLabel('FAILED', b('PAYMENT_FAILED')), 'Payment failed · fee still due');
  assert.equal(paymentStateLabel('PENDING', b('PAYMENT_PENDING')), 'Awaiting payment');
  assert.equal(paymentStateLabel(null, b('CREATED')), 'Fee due, not paid yet');
});

test('closed bookings keep the final wording', () => {
  assert.equal(paymentStateLabel('EXPIRED', b('EXPIRED')), 'Payment window ended');
  assert.equal(paymentStateLabel('EXPIRED', b('CANCELLED')), 'Payment window ended');
  assert.equal(paymentStateLabel('SUCCESS', b('CONFIRMED')), 'Paid');
  assert.equal(paymentStateLabel('REFUND_FAILED', b('CONFIRMED')), 'Refund failed');
  assert.equal(paymentStateLabel(null, b('EXPIRED')), 'No payment yet');
});

test('partner bookings have no online fee', () => {
  const p = { status: 'VENDOR_ACCEPTED', source: 'PARTNER', reservationFeeAmount: '0.00' };
  assert.equal(paymentStateLabel(null, p), 'No online fee');
  assert.equal(paymentStateLabel('EXPIRED', p), 'Payment window ended');
});

test('older payment rows read as earlier attempts', () => {
  assert.equal(paymentStateLabel('EXPIRED', b('CONFIRMED'), false), 'Earlier attempt expired');
  assert.equal(paymentStateLabel('SUCCESS', b('CONFIRMED'), false), 'Paid');
});

test('payable statuses mirror the API (NOT_PAYABLE_STATUSES complement)', () => {
  const notPayable = ['CONFIRMED', 'TRAVEL_IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'REFUNDED', 'VENDOR_REJECTED', 'EXPIRED', 'ABANDONED'];
  for (const s of PAYABLE_BOOKING_STATUSES) assert.ok(!notPayable.includes(s), s);
  assert.equal(PAYABLE_BOOKING_STATUSES.length + notPayable.length, 13); // every BookingStatus value
});

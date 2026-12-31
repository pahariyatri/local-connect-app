// Run: npm run test:unit
// R4-D1/D3: traveller copy for payment-first requests and the 48 h cancellation rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cancellationRuleLine, cancelConfirmText, canCancelPaid, formatCutoff, REQUEST_AFTER_FEE } from '../../utils/cancellation.ts';

const base = { feePaid: true, fullRefundHours: 48, checkInAt: '2027-02-11T18:30:00.000Z', refundIfCancelledNow: 160 };

test('cut-off at 00:00 India time reads as 11:59 pm the day before; any other time as is', () => {
  // 12 Feb check-in → cut-off 10 Feb 00:00 IST = 9 Feb 18:30 UTC
  assert.equal(formatCutoff('2027-02-09T18:30:00.000Z'), '9 Feb, 11:59 pm');
  assert.equal(formatCutoff('2027-02-10T08:30:00.000Z'), '10 Feb, 2:00 pm');
  assert.equal(formatCutoff('2027-03-01T18:30:00.000Z'), '1 Mar, 11:59 pm');
  assert.equal(formatCutoff(null), '');
  assert.equal(formatCutoff('nope'), '');
});

test('rule line names the exact cut-off', () => {
  assert.equal(
    cancellationRuleLine({ ...base, policy: 'FULL_REFUND', freeCancellationUntil: '2027-02-09T18:30:00.000Z' }),
    'Free cancellation until 9 Feb, 11:59 pm (India time). After that the fee is not refunded.',
  );
  assert.equal(
    cancellationRuleLine({ ...base, policy: 'NO_REFUND', freeCancellationUntil: '2027-02-09T18:30:00.000Z' }),
    'Free cancellation ended 9 Feb, 11:59 pm (India time), 48 hours before check-in. If you cancel now, the fee is not refunded.',
  );
  assert.equal(cancellationRuleLine({ ...base, policy: 'NO_FEE', freeCancellationUntil: null }), '');
  assert.equal(cancellationRuleLine(undefined), '');
});

test('confirm text says what happens to the fee', () => {
  assert.match(cancelConfirmText({ ...base, policy: 'FULL_REFUND', freeCancellationUntil: 'x' }, 'the ₹160 fee'), /The ₹160 fee is refunded in full/);
  assert.match(cancelConfirmText({ ...base, policy: 'NO_REFUND', freeCancellationUntil: 'x' }), /less than 48 hours before check-in, so the reservation fee is not refunded/);
  assert.equal(cancelConfirmText({ ...base, feePaid: false, policy: 'FREE_UNPAID', freeCancellationUntil: 'x' }), 'Cancel this request? Nothing has been charged.');
});

test('paid cancel offered only for paid, cancellable bookings', () => {
  assert.equal(canCancelPaid({ ...base, policy: 'FULL_REFUND', freeCancellationUntil: 'x' }), true);
  assert.equal(canCancelPaid({ ...base, policy: 'NO_REFUND', freeCancellationUntil: 'x' }), true);
  assert.equal(canCancelPaid({ ...base, policy: 'NOT_CANCELLABLE', freeCancellationUntil: 'x' }), false);
  assert.equal(canCancelPaid({ ...base, feePaid: false, policy: 'FREE_UNPAID', freeCancellationUntil: 'x' }), false);
  assert.equal(canCancelPaid(null), false);
});

test('D1 copy', () => {
  assert.equal(REQUEST_AFTER_FEE, 'Your request goes to the host after the reservation fee is paid.');
});

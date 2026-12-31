// Run: npm run test:unit
// P2: the Overview stuck-refund alert picks the right action per row and
// asks before anything that can move money.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stuckRefundAction, ageLabel, refundsNeedAttention } from '../../lib/stuckRefunds.ts';

const row = (type, extra = {}) => ({ bookingId: 54, bookingStatus: 'CANCELLED', action: { type, method: type === 'MANUAL_CHECK' ? null : 'POST', path: null }, ...extra });

test('failed refund: retry, behind a confirmation', () => {
  const a = stuckRefundAction(row('RETRY_REFUND'));
  assert.equal(a.kind, 'retry');
  assert.equal(a.refunds, true);
});

test('pending refund with a Razorpay id: status check, no confirmation (no second refund)', () => {
  const a = stuckRefundAction(row('CHECK_REFUND_STATUS', { bookingStatus: 'EXPIRED' }));
  assert.equal(a.kind, 'check');
  assert.equal(a.label, 'Check refund status');
  assert.equal(a.refunds, false);
});

test('fee paid on a cancelled booking: admin cancel path refunds it, behind a confirmation', () => {
  const a = stuckRefundAction(row('CANCEL_AND_REFUND'));
  assert.equal(a.kind, 'cancel');
  assert.equal(a.refunds, true);
});

test('fee paid on an expired / abandoned / declined booking: no button the API would refuse', () => {
  for (const s of ['EXPIRED', 'ABANDONED', 'VENDOR_REJECTED']) {
    const a = stuckRefundAction(row('CANCEL_AND_REFUND', { bookingStatus: s }));
    assert.equal(a.kind, 'manual', s);
    assert.ok(a.note, s);
  }
  assert.equal(stuckRefundAction(row('CANCEL_AND_REFUND', { bookingId: null })).kind, 'manual');
});

test('manual check and unknown action types are link-only', () => {
  assert.equal(stuckRefundAction(row('MANUAL_CHECK')).kind, 'manual');
  assert.equal(stuckRefundAction(row('SOMETHING_NEW')).kind, 'manual');
  assert.equal(stuckRefundAction({ bookingId: 1 }).kind, 'manual');
});

test('age and heading copy', () => {
  assert.equal(ageLabel(0), 'under 1 h');
  assert.equal(ageLabel(26), '26 h');
  assert.equal(ageLabel(75), '3 d');
  assert.equal(ageLabel(null), '—');
  assert.equal(refundsNeedAttention(1), '1 refund needs attention');
  assert.equal(refundsNeedAttention(3), '3 refunds need attention');
});

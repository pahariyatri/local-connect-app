// Run: npm run test:unit
// P2: the Overview stuck-refund alert follows each row's own action path and
// asks before anything that can move money.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stuckRefundAction, actionPath, confirmCopy, ageLabel, refundsNeedAttention } from '../../lib/stuckRefunds.ts';

const row = (type, path, method = 'POST') => ({ bookingId: 54, action: { type, method, path } });

test('failed refund: retry via its path, behind a confirmation', () => {
  const a = stuckRefundAction(row('RETRY_REFUND', '/api/v1/admin/payments/45/retry-refund'));
  assert.equal(a.kind, 'retry');
  assert.equal(a.refunds, true);
  assert.equal(a.path, '/admin/payments/45/retry-refund');
});

test('pending refund with a Razorpay id: status check, no confirmation', () => {
  const a = stuckRefundAction(row('CHECK_REFUND_STATUS', '/api/v1/admin/payments/46/retry-refund'));
  assert.equal(a.kind, 'check');
  assert.equal(a.refunds, false);
});

test('REFUND_PAYMENT (fee paid on any closed booking): "Refund the fee", confirmed, via the refund path', () => {
  const a = stuckRefundAction(row('REFUND_PAYMENT', '/api/v1/admin/payments/49/refund'));
  assert.equal(a.kind, 'refund');
  assert.equal(a.label, 'Refund the fee');
  assert.equal(a.refunds, true);
  assert.equal(a.path, '/admin/payments/49/refund');
});

test('older API CANCEL_AND_REFUND still maps to the same refund action', () => {
  const a = stuckRefundAction(row('CANCEL_AND_REFUND', '/api/v1/admin/bookings/70/cancel'));
  assert.equal(a.kind, 'refund');
  assert.equal(a.path, '/admin/bookings/70/cancel');
});

test('manual check, unknown types and unsafe or missing paths are link-only', () => {
  assert.equal(stuckRefundAction(row('MANUAL_CHECK', null, null)).kind, 'manual');
  assert.equal(stuckRefundAction(row('SOMETHING_NEW', '/api/v1/admin/payments/1/refund')).kind, 'manual');
  assert.equal(stuckRefundAction({ bookingId: 1 }).kind, 'manual');
  for (const p of ['/api/v1/admin/users/1/delete', 'https://evil.example/admin/payments/1/refund', '/api/v1/admin/payments/1/refund/../../x', '/api/v1/admin/payments/abc/refund']) {
    assert.equal(actionPath({ type: 'REFUND_PAYMENT', method: 'POST', path: p }), null, p);
  }
  assert.equal(actionPath({ type: 'REFUND_PAYMENT', method: 'GET', path: '/api/v1/admin/payments/1/refund' }), null);
});

test('confirm copy: refund keeps the booking status, retry cannot refund twice', () => {
  const r = confirmCopy('refund', '₹160', 70);
  assert.match(r.message, /fee goes back to the traveller/);
  assert.match(r.message, /booking status stays as it is/);
  assert.equal(r.confirmLabel, 'Yes, refund the fee');
  const t = confirmCopy('retry', '₹300', 66);
  assert.match(t.message, /never refunded twice/);
  assert.equal(t.confirmLabel, 'Yes, retry refund');
});

test('age and heading copy', () => {
  assert.equal(ageLabel(0), 'under 1 h');
  assert.equal(ageLabel(26), '26 h');
  assert.equal(ageLabel(75), '3 d');
  assert.equal(ageLabel(null), '—');
  assert.equal(refundsNeedAttention(1), '1 refund needs attention');
  assert.equal(refundsNeedAttention(3), '3 refunds need attention');
});

test('NEW-10: alert shows the 3 oldest rows until "Show all"', async () => {
  const { visibleStuckRows, STUCK_PREVIEW } = await import('../../lib/stuckRefunds.ts');
  const rows = Array.from({ length: 28 }, (_, i) => i);
  assert.equal(STUCK_PREVIEW, 3);
  assert.deepEqual(visibleStuckRows(rows, false), [0, 1, 2]);
  assert.equal(visibleStuckRows(rows, true).length, 28);
  assert.deepEqual(visibleStuckRows([7], false), [7]);
});

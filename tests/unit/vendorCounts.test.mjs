// Run: npm run test:unit
// H7: cancelled / expired / declined bookings are not "Active" and earn nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countActiveBookings, securedEarnings, bookingAmountLabel, stageOf } from '../../utils/vendorStage.ts';

const staging43 = { id: 43, status: 'EXPIRED', vendorStage: 'cancelled', vendorAmount: 8800, totalAmount: '8800.00' };

test('H7: staging host with only expired #43 shows Active 0 and Earnings ₹0', () => {
  assert.equal(countActiveBookings([staging43]), 0);
  assert.equal(securedEarnings([staging43]), 0);
  assert.equal(bookingAmountLabel(staging43), 'No charge');
});

test('H7: active = needs answer, awaiting payment, confirmed', () => {
  const list = [
    { vendorStage: 'needs_response' }, { vendorStage: 'awaiting_payment' }, { vendorStage: 'confirmed' },
    { vendorStage: 'completed' }, { vendorStage: 'cancelled' },
    // old payload without vendorStage: closed statuses are cancelled
    { status: 'CANCELLED' }, { status: 'VENDOR_REJECTED' }, { status: 'REFUNDED' }, { status: 'ABANDONED' },
  ];
  assert.equal(countActiveBookings(list), 3);
});

test('H7: earnings count confirmed and completed only', () => {
  const list = [
    { vendorStage: 'confirmed', vendorAmount: 3000 }, { vendorStage: 'completed', vendorAmount: '2000' },
    { vendorStage: 'awaiting_payment', vendorAmount: 5000 }, { vendorStage: 'cancelled', vendorAmount: 8800 },
  ];
  assert.equal(securedEarnings(list), 5000);
  assert.equal(bookingAmountLabel({ vendorStage: 'confirmed', vendorAmount: 3000 }), '₹3,000');
  assert.equal(stageOf({ status: 'EXPIRED' }), 'cancelled');
});

test('H6: after Accept the host is told the true next step', async () => {
  const { acceptedMessage, phoneHiddenReason } = await import('../../utils/vendorStage.ts');
  for (const st of ['CREATED', 'PAYMENT_PENDING', 'PAYMENT_FAILED', 'VENDOR_ACCEPTED', null, undefined]) {
    assert.equal(acceptedMessage(st), 'Accepted. Waiting for the traveller to pay the reservation fee. Their number is shown after payment.', String(st));
  }
  assert.match(acceptedMessage('CONFIRMED'), /confirmed.*number is now on the booking/);
  assert.equal(phoneHiddenReason('awaiting_payment'), 'Shown after the traveller pays the reservation fee');
  assert.match(phoneHiddenReason('needs_response'), /after you accept and the traveller pays/);
  assert.doesNotMatch(phoneHiddenReason('awaiting_payment'), /after you accept/);
});

test("H5: Today's guests = arriving today and still on", async () => {
  const { guestsArrivingOn } = await import('../../utils/vendorStage.ts');
  const list = [
    { id: 1, travelDate: '2026-12-31', vendorStage: 'confirmed' },
    { id: 2, travelDate: '2026-12-31', vendorStage: 'awaiting_payment' },
    { id: 3, travelDate: '2026-12-31', vendorStage: 'cancelled' },
    { id: 4, travelDate: '2026-12-31', status: 'EXPIRED' },
    { id: 5, travelDate: '2027-01-01', vendorStage: 'confirmed' },
    { id: 6, travelDate: '2026-12-31', vendorStage: 'needs_response' },
  ];
  assert.deepEqual(guestsArrivingOn(list, '2026-12-31').map((b) => b.id), [1, 2]);
});

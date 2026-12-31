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

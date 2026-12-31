// Run: npm run test:unit — T1 quote labels and T2 rupee format / single total.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { quoteBreakdownLabel, formatINR, formatINRWithSymbol, priceSplit } from '../../utils/price.ts';

const q = (o) => ({ unitPrice: 1501, totalAmount: 6004, nights: 2, guestCount: 2, quantity: 1, ...o });

test('T1 per person per night: rate × guests × nights (service 56 case)', () => {
  assert.equal(quoteBreakdownLabel(q({ pricingUnit: 'PER_PERSON_NIGHT' })), '₹1,501 × 2 guests × 2 nights');
  assert.equal(quoteBreakdownLabel(q({ guestCount: 1, nights: 1, totalAmount: 1501 }), 'PER_PERSON_NIGHT'), '₹1,501 × 1 guest × 1 night');
});

test('T1 per room per night: rooms only when more than one', () => {
  assert.equal(quoteBreakdownLabel(q({ pricingUnit: 'PER_ROOM_NIGHT', unitPrice: 2000, totalAmount: 4000, rooms: 1 })), '₹2,000 × 2 nights');
  assert.equal(quoteBreakdownLabel(q({ pricingUnit: 'PER_ROOM_NIGHT', unitPrice: 2000, totalAmount: 8000, rooms: 2, guestCount: 4 })), '₹2,000 × 2 rooms × 2 nights');
  // older API without `rooms`: room count only when the total proves it
  assert.equal(quoteBreakdownLabel(q({ unitPrice: 2000, totalAmount: 8000 }), 'PER_ROOM_NIGHT'), '₹2,000 × 2 rooms × 2 nights');
  assert.equal(quoteBreakdownLabel(q({ unitPrice: 2000, totalAmount: 4500 }), 'PER_ROOM_NIGHT'), '₹2,000 × 2 nights');
});

test('T1 per vehicle trip and per bike per day', () => {
  assert.equal(quoteBreakdownLabel(q({ unitPrice: 4500, totalAmount: 4500, nights: 1, guestCount: 6 }), 'PER_VEHICLE_TRIP'), '₹4,500 per vehicle');
  assert.equal(quoteBreakdownLabel(q({ unitPrice: 4500, totalAmount: 9000, quantity: 2 }), 'PER_VEHICLE_TRIP'), '₹4,500 × 2 vehicles');
  assert.equal(quoteBreakdownLabel(q({ unitPrice: 500, totalAmount: 3000, nights: 3, quantity: 2 }), 'PER_VEHICLE_DAY'), '₹500 × 3 days × 2 bikes');
});

test('T1 activity, fixed, unknown', () => {
  assert.equal(quoteBreakdownLabel(q({ unitPrice: 800, guestCount: 3 }), 'PER_PERSON_ACTIVITY'), '₹800 × 3 guests');
  assert.equal(quoteBreakdownLabel(q({}), 'FIXED'), 'Fixed price');
  assert.equal(quoteBreakdownLabel(q({}), null), '');
  assert.equal(quoteBreakdownLabel(null, 'FIXED'), '');
});

test('T1 differing day rates are marked avg', () => {
  const v = q({ pricingUnit: 'PER_PERSON_NIGHT', unitPrice: 1250, breakdown: [{ unitPrice: 1000 }, { unitPrice: 1500 }] });
  assert.equal(quoteBreakdownLabel(v), 'avg ₹1,250 × 2 guests × 2 nights');
});

test('T2 one rupee format: whole rupees bare, paise always two places', () => {
  assert.equal(formatINR(6004), '6,004');
  assert.equal(formatINR(300.2), '300.20');
  assert.equal(formatINR('6304.2'), '6,304.20');
  assert.equal(formatINR(99.999), '100');
  assert.equal(formatINRWithSymbol(300.2), '₹300.20');
  assert.equal(formatINRWithSymbol(null), '—');
  assert.equal(formatINRWithSymbol(1999), '₹1,999');
});

test('T2 single total = service total + fee, paise exact', () => {
  assert.deepEqual(priceSplit(6004, 300.2), { total: 6304.2, payNow: 300.2, payHost: 6004 });
  assert.equal(formatINRWithSymbol(priceSplit(6004, 300.2).total), '₹6,304.20');
  assert.equal(priceSplit(0.1, 0.2).total, 0.3);
  assert.equal(priceSplit(6004, null), null);
  assert.equal(priceSplit(6004, undefined), null);
});

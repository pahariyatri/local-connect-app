// Run: npm run test:unit
// A3: traveller request status changes when a partner replies; partner price input.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partnerReplied, parseOfferPrice } from '../../utils/requestStatus.ts';

test('A3: an open request with a partner reply reads "Partner replied"', () => {
  for (const status of ['new', 'reviewing', 'checking_vendors']) {
    assert.equal(partnerReplied({ status, partnerReplies: 1 }), true, status);
    assert.equal(partnerReplied({ status, partnerReplies: 0 }), false, status);
  }
  assert.equal(partnerReplied({ status: 'new' }), false);
});

test('A3: closed requests keep their own status (matched, no provider, withdrawn)', () => {
  for (const status of ['matched', 'no_supply', 'cancelled_by_traveler', 'spam']) {
    assert.equal(partnerReplied({ status, partnerReplies: 3 }), false, status);
  }
  assert.equal(partnerReplied(null), false);
});

test('A3: partner price is optional whole rupees', () => {
  assert.equal(parseOfferPrice('4500'), 4500);
  assert.equal(parseOfferPrice('₹ 4,500'), 4500);
  for (const bad of ['', '  ', '0', '-5', '45.5', 'abc', '2000000', null, undefined]) {
    assert.equal(parseOfferPrice(bad), null, String(bad));
  }
});

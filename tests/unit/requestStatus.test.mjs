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

test('R4-A5: request for a client — form switch, contact check, fields sent, reply line', async () => {
  const m = await import('../../utils/requestStatus.ts');
  assert.equal(m.isClientRequest('client'), true);
  assert.equal(m.isClientRequest(null), false);
  assert.equal(m.isClientRequest('me'), false);
  for (const bad of ['98765 43210', '+91-9876543210', 'mehta@example.com']) assert.equal(m.looksLikeContact(bad), true, bad);
  for (const ok of ['Mehta family', 'College group, 12 people', 'Trip 2027']) assert.equal(m.looksLikeContact(ok), false, ok);
  assert.deepEqual(m.clientRequestFields('  Mehta   family '), { source: 'agent', onBehalfOf: { clientLabel: 'Mehta family' } });
  assert.deepEqual(m.clientRequestFields(''), { source: 'agent' });
  assert.equal(m.clientRequestFields('x'.repeat(80)).onBehalfOf.clientLabel.length, 60);
  assert.equal(m.partnerRepliesLine(0), 'No partner reply yet');
  assert.equal(m.partnerRepliesLine(1), '1 partner can help. Our team will contact you.');
  assert.equal(m.partnerRepliesLine(3), '3 partners can help. Our team will contact you.');
  assert.ok(m.AGENT_CONSENT_TEXT.length < 160);
});

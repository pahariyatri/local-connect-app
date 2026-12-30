import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partnerSourceLabel } from '../../utils/partnerBooking.ts';

test('partner booking is labelled with the requesting business', () => {
  assert.equal(partnerSourceLabel({ source: 'PARTNER', metadata: { partnership: { requesterName: ' Himalayan Trails ' } } }), 'Partner: Himalayan Trails');
});
test('partner booking without a name falls back to plain Partner', () => {
  assert.equal(partnerSourceLabel({ source: 'PARTNER', metadata: {} }), 'Partner');
});
test('traveler bookings get no partner label', () => {
  assert.equal(partnerSourceLabel({ source: 'DIRECT_SEARCH' }), null);
  assert.equal(partnerSourceLabel(undefined), null);
});

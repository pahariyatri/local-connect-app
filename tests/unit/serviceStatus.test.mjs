// Run: npm run test:unit
// H4: one status vocabulary for a host's service everywhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serviceStatus, SERVICE_STATUS_LABEL, serviceStatusHint } from '../../utils/serviceStatus.ts';

const label = (s) => SERVICE_STATUS_LABEL[serviceStatus(s)];

test('H4: staging service 475 (APPROVED, isAvailable false) is "Paused" on every screen', () => {
  assert.equal(label({ reviewStatus: 'APPROVED', isAvailable: false }), 'Paused');
});

test('H4: approved and switched on is "Live"', () => {
  assert.equal(label({ reviewStatus: 'APPROVED', isAvailable: true }), 'Live');
  // an older payload without isAvailable is treated as on (API default true)
  assert.equal(label({ reviewStatus: 'APPROVED' }), 'Live');
});

test('H4: waiting for our approval is "In review", whatever the switch says', () => {
  assert.equal(label({ reviewStatus: 'PENDING_REVIEW', isAvailable: true }), 'In review');
  assert.equal(label({ reviewStatus: 'PENDING_REVIEW', isAvailable: false }), 'In review');
});

test('H4: draft, sent back, or unknown is "Incomplete"', () => {
  for (const r of ['DRAFT', 'REJECTED', null, undefined, '', 'SOMETHING_NEW']) {
    assert.equal(label({ reviewStatus: r, isAvailable: true }), 'Incomplete', String(r));
  }
  assert.equal(label(null), 'Incomplete');
});

test('H4: only the four agreed words are ever used', () => {
  assert.deepEqual(Object.values(SERVICE_STATUS_LABEL).sort(), ['In review', 'Incomplete', 'Live', 'Paused']);
});

test('H4: the hint says what to do next', () => {
  assert.match(serviceStatusHint({ reviewStatus: 'REJECTED' }), /Changes needed/);
  assert.match(serviceStatusHint({ reviewStatus: 'DRAFT' }), /send it for review/);
  assert.match(serviceStatusHint({ reviewStatus: 'APPROVED', isAvailable: false }), /Turn on bookings/);
});

test('R2-NEW-1: the Bookings switch saves at once; a failed save puts the switch back', async () => {
  const { saveAvailability, availabilitySavedMessage } = await import('../../utils/serviceStatus.ts');
  const calls = [];
  const ok = await saveAvailability(false, true, async (v) => { calls.push(v); });
  assert.deepEqual(calls, [true]);
  assert.deepEqual(ok, { ok: true, isAvailable: true });

  const failed = await saveAvailability(false, true, async () => { throw new Error('network'); });
  assert.equal(failed.ok, false);
  assert.equal(failed.isAvailable, false); // still paused: the screen must not say Live

  const noop = await saveAvailability(true, true, async () => { throw new Error('must not be called'); });
  assert.equal(noop.ok, true);

  assert.equal(availabilitySavedMessage('APPROVED', true), 'Bookings on. Travellers can book this service again.');
  assert.equal(availabilitySavedMessage('PENDING_REVIEW', true), 'Bookings on. Travellers can book it once we approve this service.');
  assert.match(availabilitySavedMessage('APPROVED', false), /^Bookings paused/);
});

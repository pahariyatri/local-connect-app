// Run: npm run test:unit — T3 booking-page sign-in: the PIN-later ticket and the typed name.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
const fake = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.sessionStorage = fake; // phone / typed name
globalThis.localStorage = fake; // PIN offer (R2-T3: survives a new tab)
const { rememberPinTicket, recallPinTicket, forgetPinTicket, rememberAuthName, recallAuthName } = await import('../../lib/authPhone.ts');

test('PIN ticket: kept until it expires, then gone', (t) => {
  const realNow = Date.now;
  t.after(() => { Date.now = realNow; });
  let now = 1_000_000;
  Date.now = () => now;
  rememberPinTicket('ticket-abc', 'u1');
  assert.equal(recallPinTicket('u1'), 'ticket-abc');
  now += 28 * 60 * 1000;
  assert.equal(recallPinTicket('u1'), 'ticket-abc');
  now += 2 * 60 * 1000; // past 29 min (R4-PIN: server TTL is 30 min)
  assert.equal(recallPinTicket('u1'), null);
  assert.equal(store.has('py_pin_ticket'), false);
});

test('PIN ticket: forgotten after use; empty ticket never stored; garbage ignored', () => {
  rememberPinTicket('t2', 'u1');
  forgetPinTicket();
  assert.equal(recallPinTicket('u1'), null);
  rememberPinTicket('', 'u1');
  assert.equal(recallPinTicket('u1'), null);
  rememberPinTicket('t3', null);
  assert.equal(recallPinTicket(null), null);
  store.set('py_pin_ticket', '{not json');
  assert.equal(recallPinTicket('u1'), null);
});

test('SEC-M1: a ticket is only handed back to the user it was stored for (and then dropped)', () => {
  rememberPinTicket('t-owner', 'u1');
  assert.equal(recallPinTicket('u2'), null);
  assert.equal(recallPinTicket(undefined), null);
  // A mismatch clears it, so the owner can't get it back in this tab either.
  assert.equal(recallPinTicket('u1'), null);
  rememberPinTicket('t-owner', 'u1');
  assert.equal(recallPinTicket('u1'), 't-owner');
});

test('typed name: trimmed, capped, blank ignored', () => {
  rememberAuthName('  Asha Rana  ');
  assert.equal(recallAuthName(), 'Asha Rana');
  rememberAuthName('   ');
  assert.equal(recallAuthName(), 'Asha Rana');
  rememberAuthName('x'.repeat(150));
  assert.equal(recallAuthName().length, 100);
});

test('R4-PIN: offer shows for a signed-in traveller without a PIN (even after the ticket expired); "Not now" hides it 30 days', async () => {
  const { shouldOfferPin, dismissPinOffer, maskedPhone } = await import('../../lib/authPhone.ts');
  store.clear();
  const u = { id: 'u1', role: 'User', hasPin: false };
  assert.equal(shouldOfferPin(u, 0), true);
  assert.equal(shouldOfferPin({ ...u, hasPin: true }, 0), false);
  assert.equal(shouldOfferPin({ ...u, hasPin: undefined }, 0), false);
  assert.equal(shouldOfferPin({ ...u, role: 'Vendor' }, 0), false);
  assert.equal(shouldOfferPin(null, 0), false);
  dismissPinOffer('u1', 0);
  assert.equal(shouldOfferPin(u, 1000), false);
  assert.equal(shouldOfferPin({ ...u, id: 'u2' }, 1000), true); // another account on this device
  assert.equal(shouldOfferPin(u, 31 * 24 * 3600 * 1000), true);
  assert.equal(maskedPhone('+919999900857'), '+91 ******0857');
  assert.equal(maskedPhone('9999900857'), '+91 ******0857');
  assert.equal(maskedPhone(''), 'your phone');
});

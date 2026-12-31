// Run: npm run test:unit — T3 booking-page sign-in: the PIN-later ticket and the typed name.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.sessionStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const { rememberPinTicket, recallPinTicket, forgetPinTicket, rememberAuthName, recallAuthName } = await import('../../lib/authPhone.ts');

test('PIN ticket: kept until it expires, then gone', (t) => {
  const realNow = Date.now;
  t.after(() => { Date.now = realNow; });
  let now = 1_000_000;
  Date.now = () => now;
  rememberPinTicket('ticket-abc');
  assert.equal(recallPinTicket(), 'ticket-abc');
  now += 8 * 60 * 1000;
  assert.equal(recallPinTicket(), 'ticket-abc');
  now += 2 * 60 * 1000; // past 9 minutes (server TTL is 10)
  assert.equal(recallPinTicket(), null);
  assert.equal(store.has('py_pin_ticket'), false);
});

test('PIN ticket: forgotten after use; empty ticket never stored; garbage ignored', () => {
  rememberPinTicket('t2');
  forgetPinTicket();
  assert.equal(recallPinTicket(), null);
  rememberPinTicket('');
  assert.equal(recallPinTicket(), null);
  store.set('py_pin_ticket', '{not json');
  assert.equal(recallPinTicket(), null);
});

test('typed name: trimmed, capped, blank ignored', () => {
  rememberAuthName('  Asha Rana  ');
  assert.equal(recallAuthName(), 'Asha Rana');
  rememberAuthName('   ');
  assert.equal(recallAuthName(), 'Asha Rana');
  rememberAuthName('x'.repeat(150));
  assert.equal(recallAuthName().length, 100);
});

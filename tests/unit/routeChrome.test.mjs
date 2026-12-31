// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { showBottomNav, isTransactionRoute, isTravelerBookingRoute } from '../../utils/routeChrome.ts';

test('M1: no bottom nav on service detail, booking, payment and checkout pages', () => {
  for (const p of [
    '/vendor/a1b2/service/55',
    '/vendor/a1b2/book/474',
    '/checkout',
    '/bookings/58/payment',
    '/bookings/58/summary',
  ]) {
    assert.equal(isTransactionRoute(p), true, p);
    assert.equal(showBottomNav(p), false, p);
  }
});

test('bottom nav stays on browse and account pages', () => {
  for (const p of ['/', '/explore', '/bookings', '/bookings/58', '/profile', '/vendor/a1b2', '/vendor/dashboard', '/vendor/services/12', '/vendor/bookings/58']) {
    assert.equal(showBottomNav(p), true, p);
  }
});

test('no bottom nav on auth and builder', () => {
  assert.equal(showBottomNav('/auth/login'), false);
  assert.equal(showBottomNav('/builder'), false);
});

test('M7: vendor sign-up link hidden in the traveller booking flow only', () => {
  for (const p of ['/vendor/a1b2/service/55', '/vendor/a1b2/book/55', '/checkout', '/bookings', '/bookings/58', '/bookings/58/payment']) {
    assert.equal(isTravelerBookingRoute(p), true, p);
  }
  for (const p of ['/', '/explore', '/profile', '/vendor/a1b2', '/vendor/dashboard']) {
    assert.equal(isTravelerBookingRoute(p), false, p);
  }
});

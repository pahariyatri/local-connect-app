// Run: npm run test:unit — R3-SESSION: an expired access cookie is recovered by the refresh cookie.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldTrySilentRefresh, hasSessionCookie } from '../../lib/sessionRecovery.ts';

test('/auth/me (and pin/add) may refresh; sign-in steps, refresh and logout never do', () => {
  assert.equal(shouldTrySilentRefresh('/auth/me'), true);
  assert.equal(shouldTrySilentRefresh('/auth/me?x=1'), true);
  assert.equal(shouldTrySilentRefresh('/auth/pin/add'), true);
  assert.equal(shouldTrySilentRefresh('/booking/12'), true);
  for (const p of ['/auth/token/refresh', '/auth/logout', '/auth/otp/verify', '/auth/pin/login', '/auth/otp/request']) {
    assert.equal(shouldTrySilentRefresh(p), false, p);
  }
});

test('middleware: refresh cookie alone still counts as a session hint', () => {
  const jar = (names) => (n) => names.includes(n);
  assert.equal(hasSessionCookie(jar(['accessToken'])), true);
  assert.equal(hasSessionCookie(jar(['refreshToken'])), true);
  assert.equal(hasSessionCookie(jar(['stg_refreshToken']), 'stg_'), true);
  assert.equal(hasSessionCookie(jar(['refreshToken']), 'stg_'), false);
  assert.equal(hasSessionCookie(jar([])), false);
});

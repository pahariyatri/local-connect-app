// Run: npm run test:unit
// React #418 on /auth: unknown /auth/* URLs must not fall through to the root 404
// (server renders chrome, client hides it). A catch-all page must redirect to /auth/login,
// and must never shadow the real auth screens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { isAuthRoute } from '../../utils/routeChrome.ts';

test('/auth/* unknown URLs are handled by a redirecting catch-all page', () => {
  const f = 'app/auth/[[...rest]]/page.tsx';
  assert.ok(existsSync(f), 'app/auth/[[...rest]]/page.tsx must exist');
  assert.match(readFileSync(f, 'utf8'), /redirect\("\/auth\/login"\)/);
});

test('the real auth screens still exist as static siblings and are auth routes', () => {
  for (const s of ['login', 'verify-otp', 'pin', 'name']) assert.ok(existsSync(`app/auth/${s}`), s);
  assert.equal(isAuthRoute('/auth'), true);
});

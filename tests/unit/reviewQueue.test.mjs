// Run: npm run test:unit
// P6: one review queue - pending vendors and pending services grouped by vendor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildReviewGroups } from '../../lib/reviewQueue.ts';

const vA = { id: 'a', businessName: 'TEST Alpha Stay', isVerified: false, verificationStatus: 'PENDING', createdAt: '2026-12-20T10:00:00Z' };
const vB = { id: 'b', businessName: 'TEST Beta Rides', isVerified: true, verificationStatus: 'VERIFIED', createdAt: '2026-11-01T10:00:00Z' };
const svc = (id, vendor, createdAt) => ({ id, name: `TEST service ${id}`, createdAt, vendor: vendor ? { id: vendor.id, businessName: vendor.businessName } : undefined });

test('a pending vendor and its pending services form one group', () => {
  const g = buildReviewGroups([vA], [svc(1, vA, '2026-12-21T00:00:00Z'), svc(2, vA, '2026-12-22T00:00:00Z')], [vA, vB]);
  assert.equal(g.length, 1);
  assert.equal(g[0].vendorPending, true);
  assert.deepEqual(g[0].services.map((s) => s.id), [1, 2]);
});

test('services of an already verified vendor get their own group, without a verify step', () => {
  const g = buildReviewGroups([vA], [svc(3, vB, '2026-12-25T00:00:00Z')], [vA, vB]);
  assert.equal(g.length, 2);
  const b = g.find((x) => x.key === 'b');
  assert.equal(b.vendorPending, false);
  assert.equal(b.vendor.id, 'b');
  assert.equal(b.services.length, 1);
});

test('a pending vendor with no services still shows', () => {
  const g = buildReviewGroups([vA], [], [vA]);
  assert.equal(g.length, 1);
  assert.equal(g[0].services.length, 0);
});

test('vendor missing from the admin list falls back to the service vendor name', () => {
  const g = buildReviewGroups([], [svc(4, { id: 'z', businessName: 'TEST Zeta' }, '2026-12-01T00:00:00Z'), svc(5, null, '2026-12-02T00:00:00Z')], []);
  assert.equal(g.length, 2);
  assert.equal(g[0].name, 'TEST Zeta');
  assert.equal(g[0].vendor, null);
  assert.equal(g[1].name, 'Unknown vendor');
});

test('oldest wait first; the count is vendors plus services', () => {
  const g = buildReviewGroups([vA], [svc(6, vB, '2026-12-10T00:00:00Z')], [vA, vB]);
  assert.deepEqual(g.map((x) => x.key), ['b', 'a']);
  const total = 1 /* vendors */ + 1 /* services */;
  assert.equal(g.filter((x) => x.vendorPending).length + g.reduce((n, x) => n + x.services.length, 0), total);
});

// Run: npm run test:unit
// H1 / H5 / A1: role-based landing and vendor tabs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { postLoginDestination, vendorKindOf, vendorHome, vendorNav, activeVendorTab, safeRedirect } from '../../utils/vendorHome.ts';

test('H1: with no return link, admin → dashboard, vendor → vendor hub, traveller → home', () => {
  assert.equal(postLoginDestination('Admin', null), '/admin/dashboard');
  assert.equal(postLoginDestination('Admin', '/'), '/admin/dashboard');
  assert.equal(postLoginDestination('Vendor', null), '/vendor/dashboard');
  assert.equal(postLoginDestination('Vendor', '%2F'), '/vendor/dashboard');
  assert.equal(postLoginDestination('User', null), '/');
  assert.equal(postLoginDestination(undefined, null), '/');
});

test('H1: a return link (booking in progress) wins for every role', () => {
  const back = '/vendor/abc/book/475?start=2027-01-12&end=2027-01-14';
  for (const role of ['Admin', 'Vendor', 'User']) {
    assert.equal(postLoginDestination(role, back), back, role);
    assert.equal(postLoginDestination(role, encodeURIComponent(back)), back, role);
  }
});

test('H1: unsafe return links are ignored', () => {
  for (const bad of ['https://evil.example', '//evil.example', 'javascript:alert(1)', '%E0%A4%A']) {
    assert.equal(safeRedirect(bad), '/', bad);
  }
  assert.equal(postLoginDestination('Vendor', '//evil.example'), '/vendor/dashboard');
});

test('H1/A1: the hub sends a host to Today and a travel agent to Requests', () => {
  assert.equal(vendorHome(vendorKindOf(['hotel'])), '/vendor/today');
  assert.equal(vendorHome(vendorKindOf(['transport'])), '/vendor/today');
  assert.equal(vendorHome(vendorKindOf(['agency'])), '/vendor/requests');
  // a homestay that also sells trips keeps its host home
  assert.equal(vendorKindOf(['hotel', 'agency']), 'host');
  assert.equal(vendorKindOf([]), 'host');
  assert.equal(vendorKindOf(null), 'host');
});

test('H5: host tabs are Today, Bookings, Calendar, Services', () => {
  assert.deepEqual(vendorNav('host').map((t) => t.label), ['Today', 'Bookings', 'Calendar', 'Services']);
});

test('A1: agent tabs have no homestay pieces', () => {
  const labels = vendorNav('agency').map((t) => t.label);
  assert.deepEqual(labels, ['Requests', 'Partners', 'Find partners']);
  assert.ok(!vendorNav('agency').some((t) => /services|today|calendar/.test(t.href)));
});

test('H5: active tab', () => {
  assert.equal(activeVendorTab('/vendor/today'), 'today');
  assert.equal(activeVendorTab('/vendor/bookings'), 'bookings');
  assert.equal(activeVendorTab('/vendor/bookings/58'), 'bookings');
  assert.equal(activeVendorTab('/vendor/bookings', '?view=calendar'), 'calendar');
  assert.equal(activeVendorTab('/vendor/calendar'), 'calendar');
  assert.equal(activeVendorTab('/vendor/services/475/edit'), 'services');
  assert.equal(activeVendorTab('/vendor/partnerships/add'), 'find');
  assert.equal(activeVendorTab('/vendor/partnerships'), 'partners');
  assert.equal(activeVendorTab('/profile'), null);
});

test('A1: agent home counts come from real rows', async () => {
  const { agentHomeCounts } = await import('../../utils/vendorHome.ts');
  const p = [
    { status: 'Active', direction: 'sent' }, { status: 'Active', direction: 'received' },
    { status: 'Pending', direction: 'received' }, { status: 'Pending', direction: 'sent' }, { status: 'Terminated', direction: 'sent' },
  ];
  const r = [{ myAnswer: { canServe: true } }, { myAnswer: { canServe: false } }, { myAnswer: null }, {}];
  assert.deepEqual(agentHomeCounts(p, r), { partners: 2, invites: 1, waiting: 2, replies: 1 });
  assert.deepEqual(agentHomeCounts([], []), { partners: 0, invites: 0, waiting: 0, replies: 0 });
});

test('R2-NEW-5: "Waiting for you" = open requests near you this agent has not answered (matches the list)', async () => {
  const { agentHomeCounts } = await import('../../utils/vendorHome.ts');
  // Staging: REQ-0009 and REQ-0001..0004 still show "I can serve this", no partner invites.
  const rows = ['0009', '0001', '0002', '0003', '0004'].map((n) => ({ id: n, myAnswer: null }));
  assert.equal(agentHomeCounts([], rows).waiting, 5);
  // Answering one (yes or no) takes it out of "waiting".
  rows[0].myAnswer = { canServe: true };
  rows[1].myAnswer = { canServe: false };
  const c = agentHomeCounts([], rows);
  assert.equal(c.waiting, 3);
  assert.equal(c.replies, 1);
  assert.equal(c.waiting, rows.filter((r) => !r.myAnswer).length);
});

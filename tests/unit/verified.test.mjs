// Run: npm run test:unit
// R4-VERIFIED: the Verified chip comes only from the admin-set verification; the public-info note stays.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isAdminVerified, publicInfoNote } from '../../utils/verified.ts';

test('R4-VERIFIED: only an admin-set verification shows Verified', () => {
  assert.equal(isAdminVerified({ verificationStatus: 'VERIFIED', isVerified: true }), true);
  assert.equal(isAdminVerified({ verificationStatus: 'VERIFIED' }), true);
  // drift seen in real data: isVerified true but status UNVERIFIED → not verified
  assert.equal(isAdminVerified({ verificationStatus: 'UNVERIFIED', isVerified: true }), false);
  assert.equal(isAdminVerified({ verificationStatus: 'PENDING' }), false);
  assert.equal(isAdminVerified({ verificationStatus: 'SUSPENDED', isVerified: false }), false);
  // public projections
  assert.equal(isAdminVerified({ isVerified: true }), true);
  assert.equal(isAdminVerified({ isVerified: false }), false);
  assert.equal(isAdminVerified({ verified: true }), true);
  // missing field is never verified (no hardcoded chip)
  assert.equal(isAdminVerified({}), false);
  assert.equal(isAdminVerified(null), false);
});

test('R4-VERIFIED: the "listed by Pahari Yatri from public information" note is kept', () => {
  assert.equal(publicInfoNote('Homestay in Kalga, listed by Pahari Yatri from public information. The owner confirms details.'),
    'Listed by Pahari Yatri from public information.');
  assert.equal(publicInfoNote("Trips, listed by Pahari Yatri from the operator's own site. Winter suits."),
    "Listed by Pahari Yatri from the operator's own site.");
  assert.equal(publicInfoNote('Rooms (Draft prepared by Pahari Yatri from public information; the owner confirms details.)'),
    'Listed by Pahari Yatri from public information.');
  assert.equal(publicInfoNote('Riverside rooms with Wi-Fi.'), null);
  assert.equal(publicInfoNote(null), null);
});

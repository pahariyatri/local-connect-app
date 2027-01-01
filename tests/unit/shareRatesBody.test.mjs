// Run: npm run test:unit
// R6: the API needs agreeToB2bTerms: true when rate sharing is switched on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shareRatesBody } from '../../lib/shareRatesBody.ts';

test('R6: switching sharing on sends the agreement flag', () => {
  assert.deepEqual(shareRatesBody(true, true), { share: true, agreeToB2bTerms: true });
  assert.deepEqual(shareRatesBody(true, false), { share: true, agreeToB2bTerms: false });
});
test('R6: switching sharing off sends no agreement', () => {
  assert.deepEqual(shareRatesBody(false, false), { share: false });
});

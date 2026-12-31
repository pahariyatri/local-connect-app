// Run: npm run test:unit
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avatarInitials, hasRealName } from '../../utils/text.ts';

test('M10: initials from first and last word of the name', () => {
  assert.equal(avatarInitials('Pankaj Kumar'), 'PK');
  assert.equal(avatarInitials('  asha   devi  thakur '), 'AT');
  assert.equal(avatarInitials('Asha'), 'A');
  assert.equal(avatarInitials('TEST Stay Owner'), 'TO');
});

test('M10: no real name gives "" (caller shows a neutral icon), never phone digits or a placeholder', () => {
  for (const n of [undefined, null, '', '   ', 'User', 'user', '+919999900001', '1234']) {
    assert.equal(avatarInitials(n), '', String(n));
    assert.equal(hasRealName(n), false, String(n));
  }
});

test('M10: non-Latin names keep a whole first character', () => {
  assert.equal(avatarInitials('राम कुमार').length > 0, true);
  assert.equal(avatarInitials('ram 2'), 'R');
});

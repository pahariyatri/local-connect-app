// Run: npm run test:unit
// UX round 2 NEW-8 / NEW-9: one rupee format in admin; host price vs traveller total.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bookingMoneyLine } from '../../lib/adminMoney.ts';
import { formatINRWithSymbol } from '../../utils/price.ts';

test('NEW-8/NEW-9: money line names host price, fee and traveller total in one format', () => {
  assert.equal(bookingMoneyLine('4400.00', '220.00', formatINRWithSymbol), 'Host price ₹4,400 · Fee ₹220 · Traveller total ₹4,620');
  assert.equal(bookingMoneyLine('6004.00', '300.20', formatINRWithSymbol), 'Host price ₹6,004 · Fee ₹300.20 · Traveller total ₹6,304.20');
  assert.equal(bookingMoneyLine('5000.00', '0.00', formatINRWithSymbol), 'Host price ₹5,000 · No online fee');
  assert.equal(bookingMoneyLine(null, '10', formatINRWithSymbol), 'Host price —');
  assert.equal(formatINRWithSymbol('2000.00'), '₹2,000');
});

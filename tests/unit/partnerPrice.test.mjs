// Run: npm run test:unit
// R5-B2B: partner (B2B) price field rules and the partner-facing price line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { partnerPricePayload, partnerPriceError, lowestTypedPrice, partnerPriceLine } from '../../utils/partnerPrice.ts';
import { formatINRWithSymbol } from '../../utils/price.ts';

test('blank clears the partner price, a number is sent as a number', () => {
  assert.equal(partnerPricePayload(''), null);
  assert.equal(partnerPricePayload('  '), null);
  assert.equal(partnerPricePayload('1200'), 1200);
});

test('never above the lowest public price (weekday or weekend)', () => {
  assert.equal(lowestTypedPrice('1500', '2000'), 1500);
  assert.equal(lowestTypedPrice('1500', ''), 1500);
  assert.equal(lowestTypedPrice('', ''), null);
  assert.equal(partnerPriceError('1200', '1500', '2000'), undefined);
  assert.equal(partnerPriceError('1500', '1500', ''), undefined);
  assert.match(partnerPriceError('1600', '1500', '2000'), /cannot be higher than your public price/);
  assert.match(partnerPriceError('1200', '', ''), /price first/);
  assert.equal(partnerPriceError('', '1500', ''), undefined);
  assert.match(partnerPriceError('0', '1500', ''), /above 0/);
});

test('partner sees "Your partner price" only when it applies, else the public price', () => {
  assert.equal(partnerPriceLine({ publicPrice: 1500, partnerPrice: 1200 }, formatINRWithSymbol), 'Your partner price ₹1,200');
  assert.equal(partnerPriceLine({ publicPrice: 1500, partnerPrice: null }, formatINRWithSymbol), 'Price from ₹1,500');
  assert.equal(partnerPriceLine({ publicPrice: null, partnerPrice: null }, formatINRWithSymbol), null);
});

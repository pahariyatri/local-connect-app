// Run: npm run test:unit — R2-NEW-13 date labels on the service page / calendar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shortDateRange, serviceCtaLabel } from '../../utils/bookingLabels.ts';

test('short ranges', () => {
  assert.equal(shortDateRange('2027-02-03', '2027-02-05'), '3–5 Feb');
  assert.equal(shortDateRange('2027-01-30', '2027-02-02'), '30 Jan – 2 Feb');
  assert.equal(shortDateRange('2027-02-03'), '3 Feb');
  assert.equal(shortDateRange('2027-02-03', '2027-02-03'), '3 Feb');
  assert.equal(shortDateRange(''), '');
  assert.equal(shortDateRange('2027-02-30'), '');
});

test('service CTA names the dates when known', () => {
  assert.equal(serviceCtaLabel({ isStay: true, isBike: false, date: '2027-02-03', endDate: '2027-02-05' }), 'Book 3–5 Feb');
  assert.equal(serviceCtaLabel({ isStay: true, isBike: false }), 'Choose check-in & check-out');
  assert.equal(serviceCtaLabel({ isStay: false, isBike: true }), 'Choose pickup & return');
  assert.equal(serviceCtaLabel({ isStay: false, isBike: false, date: '2027-02-03' }), 'Book 3 Feb');
});

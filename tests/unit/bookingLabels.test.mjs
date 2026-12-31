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

test('R2-M8: explore filter summary', async () => {
  const { exploreFilterSummary } = await import('../../utils/bookingLabels.ts');
  assert.deepEqual(exploreFilterSummary({}), { count: 0, text: '' });
  assert.deepEqual(exploreFilterSummary({ date: '2027-02-03', endDate: '2027-02-05', guests: 2, maxPrice: 3000 }), { count: 3, text: '3–5 Feb · 2 guests · up to ₹3,000' });
  assert.deepEqual(exploreFilterSummary({ guests: 1, maxPrice: 0 }), { count: 0, text: '' });
  assert.deepEqual(exploreFilterSummary({ date: '2027-02-03', endDate: '2027-02-01' }), { count: 1, text: '3 Feb' });
});

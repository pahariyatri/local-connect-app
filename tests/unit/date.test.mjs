// Run: npm run test:unit
// H2: one date format everywhere ("12 Jan 2027"), independent of the device's locale and timezone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatDate, formatDayMonth, formatDateTime, formatDayMonthTime, formatWeekdayDayMonth,
  formatLongWeekdayDate, formatMonthYear, formatWeekdayShort, formatMonthShort, dateParts,
} from '../../utils/date.ts';

test('H2: audit cases #58 (12 Jan 2027) and #43 (12 Feb 2027) read the same before and after accept', () => {
  assert.equal(formatDate('2027-01-12'), '12 Jan 2027');
  assert.equal(formatDate('2027-02-12'), '12 Feb 2027');
  // DATE columns sometimes arrive as a midnight timestamp
  assert.equal(formatDate('2027-01-12T00:00:00.000Z'), '12 Jan 2027');
  assert.equal(formatDate('2027-01-12T00:00:00'), '12 Jan 2027');
  assert.equal(formatDate('2027-01-12 00:00:00+00'), '12 Jan 2027');
});

test('H2: admin dates like 31 Dec 2026 are never 12/31/2026 or 31/12/2026', () => {
  assert.equal(formatDate('2026-12-31'), '31 Dec 2026');
  assert.doesNotMatch(formatDate('2026-12-31T10:00:00Z'), /\//);
});

test('H2: a date-only value never shifts, whatever the process timezone', () => {
  // The value is parsed as a calendar date, not via new Date(), so TZ cannot move it.
  for (const s of ['2027-01-01', '2027-03-31', '2026-12-31']) {
    const [y, m, d] = s.split('-').map(Number);
    const p = dateParts(s);
    assert.deepEqual([p.y, p.m + 1, p.d], [y, m, d], s);
  }
});

test('H2: timestamps are shown in India time (UTC+5:30)', () => {
  // 20:00 UTC on 31 Dec is 1:30 am on 1 Jan in India
  assert.equal(formatDate('2026-12-31T20:00:00Z'), '1 Jan 2027');
  assert.equal(formatDate('2026-12-31T18:29:00Z'), '31 Dec 2026');
  assert.equal(formatDate(Date.UTC(2026, 11, 31, 18, 30)), '1 Jan 2027');
  assert.equal(formatDate(new Date(Date.UTC(2027, 0, 12, 6, 0))), '12 Jan 2027');
  assert.equal(formatDateTime('2026-12-31T09:15:00Z'), '31 Dec 2026, 2:45 pm');
  assert.equal(formatDateTime('2026-12-31T18:30:00Z'), '1 Jan 2027, 12:00 am');
  assert.equal(formatDateTime('2026-12-31T06:30:00Z'), '31 Dec 2026, 12:00 pm');
  assert.equal(formatDayMonthTime('2026-12-31T09:15:00Z'), '31 Dec, 2:45 pm');
});

test('H2: fixed month names (no "Sept" from one ICU build and "Sep" from another)', () => {
  assert.equal(formatDate('2027-09-05'), '5 Sep 2027');
  assert.equal(formatDayMonth('2027-09-05'), '5 Sep');
  assert.equal(formatMonthShort('2027-09-05'), 'Sep');
  assert.equal(formatMonthYear('2027-09-01'), 'September 2027');
});

test('H2: weekday helpers', () => {
  // 12 Jan 2027 is a Tuesday
  assert.equal(formatWeekdayShort('2027-01-12'), 'Tue');
  assert.equal(formatWeekdayDayMonth('2027-01-12'), 'Tue, 12 Jan');
  assert.equal(formatLongWeekdayDate('2027-01-12'), 'Tuesday, 12 January');
});

test('H2: empty or bad input gives the fallback, never "Invalid Date" or today', () => {
  for (const v of [null, undefined, '', 'not a date', '2027-02-30', '2027-13-01', NaN]) {
    assert.equal(formatDate(v), '—', String(v));
    assert.equal(formatDate(v, ''), '', String(v));
  }
  assert.equal(formatDayMonth(null), '');
  assert.equal(formatDateTime(undefined), '—');
});

test('R2-H2: host calendar day panel and day cells use calendar dates', async () => {
  const { isoDateOf, dayInMonth } = await import('../../utils/date.ts');
  assert.equal(formatDate(isoDateOf(2026, 11, 31)), '31 Dec 2026');
  assert.equal(isoDateOf(2027, 0, 5), '2027-01-05');
  assert.equal(dayInMonth('2026-12-31', 2026, 11), 31);
  assert.equal(dayInMonth('2026-12-31T00:00:00.000Z', 2026, 11), 31);
  assert.equal(dayInMonth('2026-12-31', 2027, 0), null);
  assert.equal(dayInMonth(null, 2026, 11), null);
});

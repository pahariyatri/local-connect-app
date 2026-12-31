/**
 * The one date formatter for everything a person reads in this app
 * (UX audit H2). Output never depends on the device's locale or timezone:
 *
 *   formatDate("2027-01-12")                → "12 Jan 2027"
 *   formatDate("2026-12-31T20:00:00Z")      → "1 Jan 2027"   (India time)
 *   formatDayMonth("2027-01-12")            → "12 Jan"
 *   formatDateTime("2026-12-31T09:15:00Z")  → "31 Dec 2026, 2:45 pm"
 *
 * Rules:
 *  - A date-only string ("2027-01-12", also "2027-01-12T00:00:00.000Z" style
 *    midnight values the API sends for DATE columns) is a calendar date and
 *    is printed as that date — it never shifts by a timezone.
 *  - Any other timestamp is shown in India time (Asia/Kolkata, UTC+5:30, no
 *    daylight saving), the time the API and the hosts work in.
 *  - Month names are fixed English short names. Intl is not used for the
 *    month, because ICU builds differ ("Sep" vs "Sept") between Node, Chrome
 *    and Safari, which made server and browser renders disagree.
 *  - Empty or unparseable input gives the fallback ("—" by default), never
 *    "Invalid Date" and never today's date.
 *
 * Do not call toLocaleDateString()/toLocaleString() for dates anywhere else;
 * add a helper here instead. Tests: tests/unit/date.test.mjs.
 */

export const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;
export const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;
export const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
export const WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

const IST_OFFSET_MS = 330 * 60 * 1000;
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
// "2027-01-12T00:00:00", "2027-01-12T00:00:00.000Z", "2027-01-12 00:00:00+00" — a DATE column serialized as midnight.
const MIDNIGHT = /^(\d{4})-(\d{2})-(\d{2})[T ]00:00(?::00(?:\.0+)?)?(?:Z|[+-]00(?::?00)?)?$/;

export type DateInput = string | number | Date | null | undefined;

interface Parts { y: number; m: number; d: number; wd: number; hh: number; mm: number; }

function fromUtcFields(ms: number): Parts | null {
  const t = new Date(ms);
  if (Number.isNaN(t.getTime())) return null;
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), wd: t.getUTCDay(), hh: t.getUTCHours(), mm: t.getUTCMinutes() };
}

function calendar(y: number, mo: number, d: number): Parts | null {
  const p = fromUtcFields(Date.UTC(y, mo - 1, d));
  // Reject impossible dates like 2027-02-30 instead of rolling them over.
  return p && p.y === y && p.m === mo - 1 && p.d === d ? p : null;
}

/**
 * Calendar parts of a value as a person in India reads it.
 * Exported for tests and for callers that need the day number on its own.
 */
export function dateParts(value: DateInput): Parts | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string") {
    const s = value.trim();
    const m = DATE_ONLY.exec(s) || MIDNIGHT.exec(s);
    if (m) return calendar(Number(m[1]), Number(m[2]), Number(m[3]));
    const ms = Date.parse(s);
    return Number.isNaN(ms) ? null : fromUtcFields(ms + IST_OFFSET_MS);
  }
  const ms = value instanceof Date ? value.getTime() : Number(value);
  return Number.isFinite(ms) ? fromUtcFields(ms + IST_OFFSET_MS) : null;
}

/** "12 Jan 2027" */
export function formatDate(value: DateInput, fallback = "—"): string {
  const p = dateParts(value);
  return p ? `${p.d} ${MONTHS_SHORT[p.m]} ${p.y}` : fallback;
}

/** "12 Jan" — for ranges and strips where the year is obvious. */
export function formatDayMonth(value: DateInput, fallback = ""): string {
  const p = dateParts(value);
  return p ? `${p.d} ${MONTHS_SHORT[p.m]}` : fallback;
}

/** "Tue, 12 Jan" */
export function formatWeekdayDayMonth(value: DateInput, fallback = ""): string {
  const p = dateParts(value);
  return p ? `${WEEKDAYS_SHORT[p.wd]}, ${p.d} ${MONTHS_SHORT[p.m]}` : fallback;
}

/** "Tuesday, 12 January" */
export function formatLongWeekdayDate(value: DateInput, fallback = ""): string {
  const p = dateParts(value);
  return p ? `${WEEKDAYS_LONG[p.wd]}, ${p.d} ${MONTHS_LONG[p.m]}` : fallback;
}

/** "Tue" */
export function formatWeekdayShort(value: DateInput, fallback = ""): string {
  const p = dateParts(value);
  return p ? WEEKDAYS_SHORT[p.wd] : fallback;
}

/** "Jan" */
export function formatMonthShort(value: DateInput, fallback = ""): string {
  const p = dateParts(value);
  return p ? MONTHS_SHORT[p.m] : fallback;
}

/** "January 2027" — calendar month headings. */
export function formatMonthYear(value: DateInput, fallback = ""): string {
  const p = dateParts(value);
  return p ? `${MONTHS_LONG[p.m]} ${p.y}` : fallback;
}

function clock(p: Parts): string {
  const h12 = p.hh % 12 === 0 ? 12 : p.hh % 12;
  return `${h12}:${String(p.mm).padStart(2, "0")} ${p.hh < 12 ? "am" : "pm"}`;
}

/** "31 Dec 2026, 2:45 pm" (India time) — for events such as notifications. */
export function formatDateTime(value: DateInput, fallback = "—"): string {
  const p = dateParts(value);
  return p ? `${p.d} ${MONTHS_SHORT[p.m]} ${p.y}, ${clock(p)}` : fallback;
}

/** "31 Dec, 2:45 pm" (India time) */
export function formatDayMonthTime(value: DateInput, fallback = ""): string {
  const p = dateParts(value);
  return p ? `${p.d} ${MONTHS_SHORT[p.m]}, ${clock(p)}` : fallback;
}

/**
 * A stay or trip from check-in to check-out (round 2, NEW-6):
 *   ("2027-02-03", "2027-02-05") → "3–5 Feb 2027"
 *   ("2027-01-31", "2027-02-02") → "31 Jan – 2 Feb 2027"
 *   ("2026-12-31", "2027-01-02") → "31 Dec 2026 – 2 Jan 2027"
 * No end, an unreadable end, or the same day gives the single date.
 */
export function formatDateRange(start: DateInput, end: DateInput, fallback = "—"): string {
  const a = dateParts(start);
  if (!a) return fallback;
  const b = dateParts(end);
  if (!b || (a.y === b.y && a.m === b.m && a.d === b.d)) return formatDate(start, fallback);
  if (a.y === b.y && a.m === b.m) return `${a.d}–${b.d} ${MONTHS_SHORT[b.m]} ${b.y}`;
  if (a.y === b.y) return `${a.d} ${MONTHS_SHORT[a.m]} – ${b.d} ${MONTHS_SHORT[b.m]} ${b.y}`;
  return `${formatDate(start)} – ${formatDate(end)}`;
}

/** "2026-12-31" for a calendar cell (month is 0-based, as in Date). */
export function isoDateOf(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * The day of the month `value` falls on, if it is in `year`/`month` (0-based),
 * else null. Uses the same calendar-date rules as formatDate, so a booking on
 * "2026-12-31" sits on the 31st on every device.
 */
export function dayInMonth(value: DateInput, year: number, month: number): number | null {
  const p = dateParts(value);
  return p && p.y === year && p.m === month ? p.d : null;
}

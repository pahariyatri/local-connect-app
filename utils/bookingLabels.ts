// Self-contained (node:test imports this file directly): same "12 Jan" style as utils/date.ts.
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function dateParts(v: string | null): { y: number; m: number; d: number } | null {
  const x = /^(\d{4})-(\d{2})-(\d{2})/.exec(v ?? "");
  if (!x) return null;
  const y = Number(x[1]), m = Number(x[2]) - 1, d = Number(x[3]);
  const t = new Date(Date.UTC(y, m, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m && t.getUTCDate() === d ? { y, m, d } : null;
}
const formatDayMonth = (v?: string | null) => { const p = dateParts(v ?? null); return p ? `${p.d} ${MONTHS_SHORT[p.m]}` : ""; };

/**
 * R2-NEW-13: "3–5 Feb", "30 Jan – 2 Feb", or "3 Feb" (one date).
 * Empty string when the start is missing or invalid.
 */
export function shortDateRange(start?: string | null, end?: string | null): string {
  const a = dateParts(start ?? null);
  if (!a) return "";
  const b = end ? dateParts(end) : null;
  if (!b || (b.y === a.y && b.m === a.m && b.d === a.d)) return formatDayMonth(start);
  if (b.y === a.y && b.m === a.m) return `${a.d}–${b.d} ${MONTHS_SHORT[a.m]}`;
  return `${formatDayMonth(start)} – ${formatDayMonth(end)}`;
}

/** Main button on the service page: names the dates when they came with the link. */
export function serviceCtaLabel(opts: { isStay: boolean; isBike: boolean; date?: string | null; endDate?: string | null }): string {
  const range = shortDateRange(opts.date, opts.endDate);
  if (range) return `Book ${range}`;
  if (opts.isStay) return "Choose check-in & check-out";
  if (opts.isBike) return "Choose pickup & return";
  return "Choose a date";
}

/** R2-M8: one line under the collapsed Explore "Filters" button, e.g. "3–5 Feb · 2 guests · up to ₹3,000". */
export function exploreFilterSummary(f: { date?: string; endDate?: string; guests?: number; maxPrice?: number }): { count: number; text: string } {
  const parts: string[] = [];
  const range = shortDateRange(f.date, f.endDate && f.date && f.endDate > f.date ? f.endDate : null);
  if (range) parts.push(range);
  if (f.guests && f.guests > 1) parts.push(`${f.guests} guests`);
  if (f.maxPrice && f.maxPrice > 0) parts.push(`up to ₹${f.maxPrice.toLocaleString("en-IN")}`);
  return { count: parts.length, text: parts.join(" · ") };
}

/**
 * Founder decisions 2027-01-01 (traveller copy).
 *
 * D1 payment-first: a direct request reaches the host only after the
 * reservation fee is paid.
 * D3 cancellation: a traveller who cancels a PAID booking gets the fee back in
 * full up to N hours (48) before check-in; after that it is not refunded. Host
 * decline / no reply always refunds. Unpaid requests cancel free.
 *
 * The API sends the rule on GET /booking/:id as `cancellation`; this file only
 * turns it into words. Times are India time (utils/date.ts).
 */
// Self-contained (no sibling import) so node --test can load it directly;
// same India-time rules and month names as utils/date.ts.
const IST_OFFSET_MS = 330 * 60 * 1000;
const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function istParts(ms: number): { d: number; m: number; hh: number; mm: number } | null {
  if (!Number.isFinite(ms)) return null;
  const t = new Date(ms + IST_OFFSET_MS);
  return { d: t.getUTCDate(), m: t.getUTCMonth(), hh: t.getUTCHours(), mm: t.getUTCMinutes() };
}

function dayMonthTime(p: { d: number; m: number; hh: number; mm: number }): string {
  const h12 = p.hh % 12 === 0 ? 12 : p.hh % 12;
  return `${p.d} ${MONTHS_SHORT[p.m]}, ${h12}:${String(p.mm).padStart(2, "0")} ${p.hh < 12 ? "am" : "pm"}`;
}

export type CancellationPolicy = "FREE_UNPAID" | "NO_FEE" | "FULL_REFUND" | "NO_REFUND" | "NOT_CANCELLABLE";

export interface CancellationTerms {
  policy: CancellationPolicy;
  feePaid: boolean;
  fullRefundHours: number;
  checkInAt: string | null;
  freeCancellationUntil: string | null;
  refundIfCancelledNow: number;
}

export const REQUEST_AFTER_FEE = "Your request goes to the host after the reservation fee is paid.";
export const HOST_DECLINE_REFUND = "If the host declines or does not reply in time, the fee is refunded in full.";

/**
 * "10 Feb, 2:00 pm". The API's cut-off is usually 00:00 India time (check-in
 * is taken as the start of the travel day), which reads badly as "12:00 am";
 * show it as the last minute of the day before: "9 Feb, 11:59 pm".
 */
export function formatCutoff(iso: string | null | undefined): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  const p = istParts(ms);
  if (!p) return "";
  if (p.hh === 0 && p.mm === 0) {
    const prev = istParts(ms - 60_000);
    return prev ? dayMonthTime(prev) : "";
  }
  return dayMonthTime(p);
}

/**
 * "Free cancellation until 9 Feb, 11:59 pm (India time). After that the fee is not refunded."
 * Once the cut-off has passed (policy NO_REFUND), say so plainly instead.
 */
export function cancellationRuleLine(t: CancellationTerms | null | undefined): string {
  if (!t || !t.freeCancellationUntil) return "";
  const until = formatCutoff(t.freeCancellationUntil);
  if (!until) return "";
  if (t.policy === "NO_REFUND") {
    return `Free cancellation ended ${until} (India time), ${t.fullRefundHours} hours before check-in. If you cancel now, the fee is not refunded.`;
  }
  return `Free cancellation until ${until} (India time). After that the fee is not refunded.`;
}

/** What the confirm box says before a cancel goes through. */
export function cancelConfirmText(t: CancellationTerms | null | undefined, feeLabel = "the reservation fee"): string {
  switch (t?.policy) {
    case "FULL_REFUND":
      return `Cancel this booking? ${capitalise(feeLabel)} is refunded in full.`;
    case "NO_REFUND":
      return `Cancel this booking? It is less than ${t.fullRefundHours} hours before check-in, so ${feeLabel} is not refunded.`;
    case "NO_FEE":
      return "Cancel this request?";
    default:
      return "Cancel this request? Nothing has been charged.";
  }
}

/** Whether the traveller can cancel a paid booking themselves (D3). */
export function canCancelPaid(t: CancellationTerms | null | undefined): boolean {
  return !!t && t.feePaid && (t.policy === "FULL_REFUND" || t.policy === "NO_REFUND");
}

function capitalise(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

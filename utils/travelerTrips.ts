/**
 * Traveller-facing booking status for My Trips and the booking detail page
 * (UX audit T6 / T7). Traveller wording only — the vendor and admin sides
 * have their own words (Agent 3 / Agent 4b, lib/status-labels.ts); unify
 * there later. Pure functions, tested in tests/unit/travelerTrips.test.mjs.
 */

export type TripTab = "upcoming" | "past" | "closed";

export interface TripLike {
  status: string;
  travelDate?: string | null;
  source?: string | null;
  metadata?: { endDate?: string | null } | null;
  items?: { status?: string | null }[] | null;
}

/** Fee not paid yet — the traveller still has to pay to confirm. */
export const UNPAID_STATUSES = ["CREATED", "PAYMENT_PENDING", "PAYMENT_FAILED", "VENDOR_ACCEPTED", "REPLACEMENT_REQUIRED"];
/** Fee paid (CONFIRMED onwards). */
export const PAID_STATUSES = ["CONFIRMED", "TRAVEL_IN_PROGRESS", "COMPLETED"];
/** Request is over and was never (or is no longer) a booking. */
export const CLOSED_STATUSES = ["CANCELLED", "EXPIRED", "ABANDONED", "REFUNDED", "VENDOR_REJECTED"];

const ymd = (d?: string | null) => (typeof d === "string" ? d.slice(0, 10) : "");

/** Last day of the trip: the end date when there is one, else the travel date. */
export function lastTripDay(b: TripLike): string {
  return ymd(b.metadata?.endDate) || ymd(b.travelDate);
}

const activeItems = (b: TripLike) => (b.items || []).filter((i) => i?.status !== "REPLACED" && i?.status !== "REMOVED");

/**
 * Which My Trips tab a booking belongs in.
 *  - Closed: cancelled / expired / declined / refunded, and an UNPAID request
 *    whose date has passed (it can never be paid for now).
 *  - Past: a paid trip whose last day is before today, or COMPLETED.
 *  - Upcoming: everything still live, dated today or later.
 */
export function tripTab(b: TripLike, today: string): TripTab {
  if (CLOSED_STATUSES.includes(b.status)) return "closed";
  if (b.status === "COMPLETED") return "past";
  const last = lastTripDay(b);
  const passed = !!last && last < today;
  if (passed) return UNPAID_STATUSES.includes(b.status) ? "closed" : "past";
  return "upcoming";
}

/**
 * One traveller-facing status per booking. Every string here is listed in
 * the Agent 2 report so the shared labels file can adopt them.
 */
/**
 * R2-T6 rule: PAYMENT_PENDING only means a Razorpay order was created (the
 * traveller opened the payment window at least once); it does NOT mean money
 * is moving. So it reads "Payment due" like any unpaid request. "Payment in
 * progress" is shown only when the payment-status check says the payment is
 * being verified (`paymentVerifying`, booking detail only).
 */
export function tripStatusLabel(b: TripLike, today: string, opts: { paymentVerifying?: boolean } = {}): string {
  const items = activeItems(b);
  if (b.source === "PARTNER" && !CLOSED_STATUSES.includes(b.status) && b.status !== "COMPLETED") {
    if (items.some((i) => i.status === "REJECTED")) return "Partner declined";
    if (items.length > 0 && items.every((i) => i.status === "ACCEPTED")) return "Partner accepted";
    return "Partner request";
  }
  switch (b.status) {
    case "PAYMENT_PENDING":
      if (opts.paymentVerifying) return "Payment in progress";
      return tripTab(b, today) === "closed" ? "Date passed" : "Payment due";
    case "CREATED":
    case "PAYMENT_FAILED":
    case "VENDOR_ACCEPTED":
      return tripTab(b, today) === "closed" ? "Date passed" : "Payment due";
    case "REPLACEMENT_REQUIRED":
      return "Action needed";
    case "CONFIRMED":
      return items.some((i) => i.status === "PENDING") ? "Paid – waiting for host" : "Confirmed";
    case "TRAVEL_IN_PROGRESS":
      return "Trip in progress";
    case "COMPLETED":
      return "Completed";
    case "CANCELLED":
      return "Cancelled";
    case "EXPIRED":
    case "ABANDONED":
      return "Expired";
    case "REFUNDED":
      return "Refunded";
    case "VENDOR_REJECTED":
      return "Declined by host";
    default:
      return "Processing";
  }
}

/** Tone for the status pill, from existing theme colours only. */
export function tripStatusTone(label: string): "due" | "good" | "muted" | "bad" {
  if (label === "Payment due" || label === "Payment in progress" || label === "Action needed" || label === "Paid – waiting for host" || label === "Partner request") return "due";
  if (label === "Confirmed" || label === "Trip in progress" || label === "Partner accepted") return "good";
  if (label === "Cancelled" || label === "Declined by host" || label === "Partner declined") return "bad";
  return "muted";
}

/** The listing's own photo for a booking card, or null (then show CoverArt, never a stock photo). */
export function tripPhoto(b: { items?: { status?: string | null; service?: { thumbnail?: string | null; images?: string[] | null } | null }[] | null }): string | null {
  for (const i of b.items || []) {
    if (i?.status === "REPLACED" || i?.status === "REMOVED") continue;
    const src = i?.service?.thumbnail || i?.service?.images?.[0];
    if (src && !src.endsWith("/images/destination-placeholder.jpg")) return src;
  }
  return null;
}

/**
 * T9: profile numbers from PAID bookings only (fee captured: CONFIRMED,
 * TRAVEL_IN_PROGRESS, COMPLETED). An unpaid, expired or cancelled request is
 * not a trip and no money was spent on it.
 *  trips     — paid bookings
 *  completed — COMPLETED
 *  spent     — Σ (service total + reservation fee) of paid bookings, paise-exact
 */
export function profileStats(
  bookings: { status: string; totalAmount?: number | string | null; reservationFeeAmount?: number | string | null }[],
): { trips: number; completed: number; spent: number } {
  const paid = bookings.filter((b) => PAID_STATUSES.includes(b.status));
  const paise = paid.reduce((sum, b) => sum + Math.round((Number(b.totalAmount) || 0) * 100) + Math.round((Number(b.reservationFeeAmount) || 0) * 100), 0);
  return { trips: paid.length, completed: paid.filter((b) => b.status === "COMPLETED").length, spent: paise / 100 };
}

/**
 * R3-DAY1: small line above a booked item on the traveller's booking page.
 * "Day 2 of the trip · Homestays" only for a trip-plan booking (same rule as
 * utils/vendorStage.ts tripDayLabel); a single booking shows the town (or the
 * category when no town is known) — never "Day 1 · Homestays".
 */
export function travellerItemOverline(
  source: string | null | undefined,
  item: { day?: number | null; category?: string | null; service?: { addresses?: { city?: string | null; isPrimary?: boolean | null }[] | null } | null },
): string {
  const category = String(item.category ?? "").trim();
  if (source === "TRIP_PLANNER" && item.day) return [`Day ${item.day} of the trip`, category].filter(Boolean).join(" · ");
  const addrs = item.service?.addresses ?? [];
  const city = String((addrs.find((a) => a?.isPrimary) ?? addrs[0])?.city ?? "").trim();
  return city ? [category, city].filter(Boolean).join(" · ") : category;
}

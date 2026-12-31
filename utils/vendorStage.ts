/**
 * Vendor-facing booking stage, computed by the backend
 * (local-connect-api: src/feature/booking/vendor-booking-view.ts) and returned
 * as `vendorStage` on GET /booking/vendor/:vendorId and the vendor detail route.
 *
 * Payment-first booking marks a booking CONFIRMED once the reservation fee is
 * paid, even before this vendor has answered. So the vendor UI must bucket by
 * this stage, never by the raw BookingStatus.
 */
export type VendorStage = "needs_response" | "awaiting_payment" | "confirmed" | "completed" | "cancelled";

export const VENDOR_STAGES: VendorStage[] = ["needs_response", "awaiting_payment", "confirmed", "completed", "cancelled"];

// Labels and colours: HOST_STATUS_LABEL / HOST_STATUS_BADGE below (round 2, NEW-6).

/** Fallback for any payload that predates `vendorStage` (old cache / old API). */
export function stageOf(booking: { vendorStage?: string; status?: string } | null | undefined): VendorStage {
  const s = booking?.vendorStage;
  if (s && (VENDOR_STAGES as string[]).includes(s)) return s as VendorStage;
  switch (booking?.status) {
    case "COMPLETED": return "completed";
    case "CONFIRMED":
    case "TRAVEL_IN_PROGRESS": return "confirmed";
    case "CANCELLED":
    case "REFUNDED":
    case "ABANDONED":
    case "EXPIRED":
    case "VENDOR_REJECTED": return "cancelled";
    default: return "awaiting_payment";
  }
}

export const formatInr = (n: number | string | null | undefined) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/**
 * Booking stages that still matter to the host: waiting for their answer,
 * waiting for the traveller's fee, or confirmed. Cancelled / expired /
 * declined and completed bookings are not "active" (UX audit H7).
 */
export const ACTIVE_VENDOR_STAGES: readonly VendorStage[] = ["needs_response", "awaiting_payment", "confirmed"];

export function countActiveBookings(bookings: Array<{ vendorStage?: string; status?: string }>): number {
  return bookings.filter((b) => ACTIVE_VENDOR_STAGES.includes(stageOf(b))).length;
}

/** Money the host has secured: confirmed (fee paid + accepted) or delivered. Never a cancelled booking. */
export function securedEarnings(bookings: Array<{ vendorStage?: string; status?: string; vendorAmount?: number | string | null; totalAmount?: number | string | null }>): number {
  return bookings
    .filter((b) => ["confirmed", "completed"].includes(stageOf(b)))
    .reduce((sum, b) => sum + Number(b.vendorAmount ?? b.totalAmount ?? 0), 0);
}

/** What a booking card shows as the host's amount: nothing for a closed booking. */
export function bookingAmountLabel(b: { vendorStage?: string; status?: string; vendorAmount?: number | string | null; totalAmount?: number | string | null }): string {
  return stageOf(b) === "cancelled" ? "No charge" : formatInr(b.vendorAmount ?? b.totalAmount);
}

const PAID_STATUSES = ["CONFIRMED", "TRAVEL_IN_PROGRESS", "COMPLETED"];

/**
 * What the host is told right after Accept (UX audit H6). Under the current
 * flow a request can be accepted before the traveller pays; the traveller's
 * number unlocks only once the reservation fee is paid (API
 * vendorCanSeeTravelerContact). If the fee was already paid, the booking is
 * confirmed at once and the number is on the booking.
 */
export function acceptedMessage(bookingStatus: string | null | undefined): string {
  return PAID_STATUSES.includes(String(bookingStatus ?? ""))
    ? "Accepted. The booking is confirmed. The traveller's number is now on the booking."
    : "Accepted. Waiting for the traveller to pay the reservation fee. Their number is shown after payment.";
}

/** Why the traveller's phone is not shown yet, in the words of the next step. */
export function phoneHiddenReason(stage: VendorStage): string {
  if (stage === "needs_response") return "Shown after you accept and the traveller pays the reservation fee";
  if (stage === "awaiting_payment") return "Shown after the traveller pays the reservation fee";
  if (stage === "cancelled") return "Not shared: this booking is closed";
  return "Not shared for this booking";
}

/**
 * Today's guests on the host's Today page (UX audit H5): bookings whose
 * travel date is `isoDate` (YYYY-MM-DD, India time) and that are still on —
 * confirmed, or accepted and waiting for the traveller's fee. Never a
 * cancelled, expired or declined booking.
 */
export function guestsArrivingOn<T extends { travelDate?: string | null; vendorStage?: string; status?: string }>(bookings: T[], isoDate: string): T[] {
  return bookings.filter((b) => {
    const d = String(b.travelDate ?? "").slice(0, 10);
    const st = stageOf(b);
    return d === isoDate && (st === "confirmed" || st === "awaiting_payment" || st === "completed");
  });
}

/**
 * The one host-side status (round 2, NEW-6). Today, the Bookings cards, the
 * Bookings tabs, the calendar and the booking detail all use this, so a
 * request never reads "Awaiting payment" on a card and "Needs your answer"
 * on its detail. It refines the API's vendorStage with the raw booking
 * status, so an expired booking says "Expired", not "Cancelled".
 *
 * Wording follows lib/status-labels.ts (admin/traveller), said to the host:
 * "Host accepted, fee due" there is "Accepted, fee due" here.
 */
export type HostStatus = "needs_answer" | "fee_due" | "confirmed" | "completed" | "expired" | "declined" | "cancelled";

export const HOST_STATUSES: HostStatus[] = ["needs_answer", "fee_due", "confirmed", "completed", "expired", "declined", "cancelled"];

export const HOST_STATUS_LABEL: Record<HostStatus, string> = {
  needs_answer: "Needs your answer",
  fee_due: "Accepted, fee due",
  confirmed: "Confirmed",
  completed: "Completed",
  expired: "Expired",
  declined: "Declined",
  cancelled: "Cancelled",
};

export const HOST_STATUS_BADGE: Record<HostStatus, string> = {
  needs_answer: "bg-amber-100 text-amber-800",
  fee_due: "bg-sky-100 text-sky-800",
  confirmed: "bg-emerald-600 text-white",
  completed: "bg-slate-100 text-slate-600",
  expired: "bg-slate-100 text-slate-600",
  declined: "bg-red-50 text-red-700",
  cancelled: "bg-red-50 text-red-700",
};

const EXPIRED_STATUSES = ["EXPIRED", "ABANDONED"];

type HostBookingLike = {
  vendorStage?: string;
  status?: string;
  vendorItems?: Array<{ status?: string }> | null;
};

/** Status of one booking for this host (from GET /booking/vendor/:id or the vendor detail). */
export function hostStatus(b: HostBookingLike | null | undefined): HostStatus {
  const stage = stageOf(b);
  if (stage === "needs_response") return "needs_answer";
  if (stage === "awaiting_payment") return "fee_due";
  if (stage === "confirmed") return "confirmed";
  if (stage === "completed") return "completed";
  const status = String(b?.status ?? "");
  if (EXPIRED_STATUSES.includes(status)) return "expired";
  if (status === "VENDOR_REJECTED") return "declined";
  const items = b?.vendorItems ?? [];
  if (items.length > 0 && items.every((i) => i.status === "REJECTED")) return "declined";
  return "cancelled";
}

/**
 * Status of one line item from GET /booking/vendor/:id/items (the request
 * cards on Today and Bookings), which carries the item and its booking but
 * no vendorStage.
 */
export function hostItemStatus(item: { status?: string; completedAt?: string | null; booking?: { status?: string } | null } | null | undefined): HostStatus {
  const bookingStatus = item?.booking?.status;
  const itemStatus = item?.status;
  const live = itemStatus === "PENDING" || itemStatus === "ACCEPTED";
  // vendorStage for a one-item booking is exactly what the API would send.
  const vendorStage = CLOSED.includes(String(bookingStatus ?? ""))
    ? "cancelled"
    : !live ? "cancelled"
    : itemStatus === "PENDING" ? "needs_response"
    : bookingStatus === "COMPLETED" || item?.completedAt ? "completed"
    : PAID_STATUSES.includes(String(bookingStatus ?? "")) ? "confirmed"
    : "awaiting_payment";
  return hostStatus({ vendorStage, status: bookingStatus, vendorItems: itemStatus ? [{ status: itemStatus }] : [] });
}

const CLOSED = ["CANCELLED", "REFUNDED", "ABANDONED", "EXPIRED", "VENDOR_REJECTED"];

/** Bookings tabs (after "Requests" and "All"): one tab per open state, one for everything closed. */
export type HostTab = "fee_due" | "confirmed" | "completed" | "closed";
export const HOST_TABS: HostTab[] = ["fee_due", "confirmed", "completed", "closed"];
export const HOST_TAB_LABEL: Record<HostTab, string> = {
  fee_due: "Accepted, fee due",
  confirmed: "Confirmed",
  completed: "Completed",
  closed: "Expired / cancelled",
};

/** Which tab a booking sits in. "Needs your answer" bookings are in the Requests tab (null here). */
export function hostTabOf(s: HostStatus): HostTab | null {
  if (s === "needs_answer") return null;
  if (s === "fee_due" || s === "confirmed" || s === "completed") return s;
  return "closed";
}

/** Whether the reservation fee is paid, shown next to a request that still needs an answer. */
export function feePaid(bookingStatus: string | null | undefined): boolean {
  return PAID_STATUSES.includes(String(bookingStatus ?? ""));
}

/**
 * The header line of a request or booking item (round 2, H9). "Day 1 ·
 * Homestays" told a host nothing: a direct booking is one stay or one ride,
 * and the service name is right below. The day is only shown for a booking
 * made from a multi-day trip plan.
 */
export function itemHeading(bookingId: number | string | null | undefined, source: string | null | undefined, day: number | null | undefined): string {
  const dayLabel = tripDayLabel(source, day);
  return dayLabel ? `Booking #${bookingId ?? "—"} · ${dayLabel}` : `Booking #${bookingId ?? "—"}`;
}

/** "Day 2 of the trip" for a trip-plan booking, otherwise null. */
export function tripDayLabel(source: string | null | undefined, day: number | null | undefined): string | null {
  return source === "TRIP_PLANNER" && day ? `Day ${day} of the trip` : null;
}

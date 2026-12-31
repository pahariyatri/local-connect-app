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

export const VENDOR_STAGE_LABEL: Record<VendorStage, string> = {
  needs_response: "Needs your answer",
  awaiting_payment: "Awaiting traveler payment",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled / declined",
};

/** Short label for filter chips. */
export const VENDOR_STAGE_CHIP: Record<VendorStage, string> = {
  needs_response: "Needs answer",
  awaiting_payment: "Awaiting payment",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const VENDOR_STAGE_BADGE: Record<VendorStage, string> = {
  needs_response: "bg-amber-100 text-amber-800",
  awaiting_payment: "bg-sky-100 text-sky-800",
  confirmed: "bg-emerald-600 text-white",
  completed: "bg-slate-100 text-slate-600",
  cancelled: "bg-red-50 text-red-700",
};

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

export const ITEM_STATUS_LABEL: Record<string, string> = {
  PENDING: "Awaiting your answer",
  ACCEPTED: "Accepted",
  REJECTED: "Declined",
  REPLACED: "Replaced by traveler",
  REMOVED: "Removed by traveler",
};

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

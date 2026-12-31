import { formatDate as formatDateShared } from "./date";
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

/** Same "12 Jan 2027" format as everywhere else (utils/date.ts, UX audit H2). */
export const formatDate = (d: string | Date | null | undefined) => formatDateShared(d);

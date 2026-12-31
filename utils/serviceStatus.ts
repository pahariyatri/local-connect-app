/**
 * One status for a host's service, everywhere it is shown (UX audit H4):
 * Overview, Services list, Edit and Today used to say Inactive / Approved /
 * Paused / Open for the same service 475 (reviewStatus APPROVED,
 * isAvailable false). The four words below are the only ones a host sees.
 *
 *   Live        approved by us and switched on: travellers can book it
 *   In review   sent to us, we have not approved it yet
 *   Paused      approved, but the host switched bookings off
 *   Incomplete  draft not sent yet, or sent back with changes needed
 *
 * Derived only from the real fields (reviewStatus, isAvailable). Whether a
 * single DAY is open or closed is a different thing (Today's "Close day") and
 * is labelled "Day open" / "Day closed", never with these words.
 * Tests: tests/unit/serviceStatus.test.mjs.
 */

export type ServiceStatus = "live" | "in_review" | "paused" | "incomplete";

export interface ServiceStatusInput {
  reviewStatus?: string | null;
  isAvailable?: boolean | null;
}

export function serviceStatus(s: ServiceStatusInput | null | undefined): ServiceStatus {
  const review = String(s?.reviewStatus ?? "DRAFT").toUpperCase();
  if (review === "APPROVED") return s?.isAvailable === false ? "paused" : "live";
  if (review === "PENDING_REVIEW") return "in_review";
  return "incomplete"; // DRAFT, REJECTED, missing or unknown
}

export const SERVICE_STATUS_LABEL: Record<ServiceStatus, string> = {
  live: "Live",
  in_review: "In review",
  paused: "Paused",
  incomplete: "Incomplete",
};

/** Theme colours already used for these states across the vendor pages. */
export const SERVICE_STATUS_BADGE: Record<ServiceStatus, string> = {
  live: "bg-emerald-100 text-emerald-800",
  in_review: "bg-amber-100 text-amber-800",
  paused: "bg-slate-200 text-slate-700",
  incomplete: "bg-red-100 text-red-700",
};

/** One short line telling the host what the status means and what to do. */
export function serviceStatusHint(s: ServiceStatusInput | null | undefined): string {
  switch (serviceStatus(s)) {
    case "live": return "Travellers can book this.";
    case "in_review": return "We are checking it. Travellers cannot see it yet.";
    case "paused": return "Hidden from travellers. Turn on bookings to make it live.";
    default:
      return String(s?.reviewStatus ?? "").toUpperCase() === "REJECTED"
        ? "Changes needed. Fix it and send it for review again."
        : "Not sent for review yet. Finish it and send it for review.";
  }
}

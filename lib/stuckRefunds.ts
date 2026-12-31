/**
 * Admin Overview alert for refunds that need a person (UX audit P2).
 * Rows come from GET /admin/payments/stuck-refunds; each names its action.
 * `refunds` = the action can send money back, so the UI must confirm first.
 */
export type StuckRefundRow = {
    paymentId: number;
    bookingId: number | null;
    bookingStatus?: string | null;
    kind: string;
    paymentStatus?: string;
    amount: number;
    refundedAmount?: number;
    refundAttempts?: number;
    failureReason?: string | null;
    ageHours: number | null;
    action: { type: string; method: string | null; path: string | null };
};

export type StuckRefundAction =
    | { kind: "retry"; label: string; busyLabel: string; refunds: true; done: string }
    | { kind: "cancel"; label: string; busyLabel: string; refunds: true; done: string }
    | { kind: "check"; label: string; busyLabel: string; refunds: false; done: string }
    | { kind: "manual"; label: string; refunds: false; note?: string };

export function stuckRefundAction(row: Pick<StuckRefundRow, "action" | "bookingId" | "bookingStatus">): StuckRefundAction {
    switch (row.action?.type) {
        case "RETRY_REFUND":
            return { kind: "retry", label: "Retry refund", busyLabel: "Retrying…", refunds: true, done: "Refund retried." };
        case "CHECK_REFUND_STATUS":
            return { kind: "check", label: "Check refund status", busyLabel: "Checking…", refunds: false, done: "Refund status checked with Razorpay." };
        case "CANCEL_AND_REFUND":
            // Without a booking id there is nothing to cancel: fall back to a manual check.
            if (row.bookingId == null) return { kind: "manual", label: "Check by hand", refunds: false };
            // POST /admin/bookings/:id/cancel refunds only a booking that is (or can
            // still be) cancelled. EXPIRED / ABANDONED / VENDOR_REJECTED bookings
            // are refused with 400 at API 4d9fd6b, so do not offer a button that fails.
            if (row.bookingStatus && row.bookingStatus !== "CANCELLED") {
                return { kind: "manual", label: "Check by hand", refunds: false, note: "This booking is closed, so the refund cannot be started here yet. Refund it from the Razorpay dashboard." };
            }
            return { kind: "cancel", label: "Refund the fee", busyLabel: "Refunding…", refunds: true, done: "Refund requested." };
        default:
            return { kind: "manual", label: "Check by hand", refunds: false, note: "The refund call may not have reached Razorpay. Check the Razorpay dashboard before doing anything else." };
    }
}

/** "5 h", "2 d", "—": how long the refund has been stuck. */
export function ageLabel(hours: number | null | undefined): string {
    if (hours == null || !Number.isFinite(hours) || hours < 0) return "—";
    if (hours < 1) return "under 1 h";
    if (hours < 48) return `${Math.floor(hours)} h`;
    return `${Math.floor(hours / 24)} d`;
}

export const refundsNeedAttention = (n: number) => `${n} refund${n === 1 ? "" : "s"} need${n === 1 ? "s" : ""} attention`;

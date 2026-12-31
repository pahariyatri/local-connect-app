/**
 * Admin Overview alert for refunds that need a person (UX audit P2).
 * Rows come from GET /admin/payments/stuck-refunds; each names its action.
 * `refunds` = the action can send money back, so the UI must confirm first.
 */
export type StuckRefundRow = {
    paymentId: number;
    bookingId: number | null;
    bookingStatus?: string | null;
    /** API 097f7b6+: lets the alert label the booking from status + item statuses. */
    bookingSource?: string | null;
    itemStatuses?: string[];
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
    | { kind: "retry"; label: string; busyLabel: string; refunds: true; done: string; path: string }
    | { kind: "refund"; label: string; busyLabel: string; refunds: true; done: string; path: string }
    | { kind: "check"; label: string; busyLabel: string; refunds: false; done: string; path: string }
    | { kind: "manual"; label: string; refunds: false; note?: string };

// Only these admin endpoints may be called from a row's action.path.
const ACTION_PATH = /^\/admin\/(payments\/\d+\/(retry-refund|refund)|bookings\/\d+\/cancel)$/;

/**
 * The row's action.path (e.g. "/api/v1/admin/payments/49/refund") as a path for
 * the api client (whose base already ends in /api/v1), or null when it is
 * missing, not POST, or not one of the known admin refund endpoints.
 */
export function actionPath(action?: StuckRefundRow["action"] | null): string | null {
    if (!action || action.method !== "POST" || typeof action.path !== "string") return null;
    const p = action.path.replace(/^\/api\/v1(?=\/)/, "");
    return ACTION_PATH.test(p) ? p : null;
}

const MANUAL_NOTE = "The refund call may not have reached Razorpay. Check the Razorpay dashboard before doing anything else.";

export function stuckRefundAction(row: Pick<StuckRefundRow, "action">): StuckRefundAction {
    const path = actionPath(row.action);
    if (!path) return { kind: "manual", label: "Check by hand", refunds: false, note: MANUAL_NOTE };
    switch (row.action?.type) {
        case "RETRY_REFUND":
            return { kind: "retry", label: "Retry refund", busyLabel: "Retrying…", refunds: true, done: "Refund retried.", path };
        case "CHECK_REFUND_STATUS":
            return { kind: "check", label: "Check refund status", busyLabel: "Checking…", refunds: false, done: "Refund status checked with Razorpay.", path };
        // REFUND_PAYMENT (API 9a34865): refund only, booking status unchanged, idempotent.
        // CANCEL_AND_REFUND: older API (4d9fd6b), same meaning via the admin cancel path.
        case "REFUND_PAYMENT":
        case "CANCEL_AND_REFUND":
            return { kind: "refund", label: "Refund the fee", busyLabel: "Refunding…", refunds: true, done: "Refund requested.", path };
        default:
            return { kind: "manual", label: "Check by hand", refunds: false, note: MANUAL_NOTE };
    }
}

/** Confirm copy for an action that can send money. */
export function confirmCopy(kind: "retry" | "refund", amount: string, bookingId: number | null): { message: string; confirmLabel: string } {
    const b = bookingId != null ? ` for booking #${bookingId}` : "";
    return kind === "retry"
        ? { message: `Retry the refund of ${amount}${b}? Razorpay is checked first, so the traveller is never refunded twice.`, confirmLabel: "Yes, retry refund" }
        : { message: `Refund the ${amount} fee${b}? The fee goes back to the traveller; the booking status stays as it is.`, confirmLabel: "Yes, refund the fee" };
}

/** "5 h", "2 d", "—": how long the refund has been stuck. */
export function ageLabel(hours: number | null | undefined): string {
    if (hours == null || !Number.isFinite(hours) || hours < 0) return "—";
    if (hours < 1) return "under 1 h";
    if (hours < 48) return `${Math.floor(hours)} h`;
    return `${Math.floor(hours / 24)} d`;
}

export const refundsNeedAttention = (n: number) => `${n} refund${n === 1 ? "" : "s"} need${n === 1 ? "s" : ""} attention`;

/** How many rows the Overview alert shows before "Show all (N)" (NEW-10). */
export const STUCK_PREVIEW = 3;
export const visibleStuckRows = <T,>(rows: T[], expanded: boolean): T[] => (expanded ? rows : rows.slice(0, STUCK_PREVIEW));

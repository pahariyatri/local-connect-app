/**
 * Plain-English labels for the status codes the API sends (UX audit P5).
 * One place, so admin and traveller screens never show PAYMENT_PENDING or
 * VENDOR_ACCEPTED as-is. Keys mirror the API enums (local-connect-api):
 *   BookingStatus           src/feature/booking/entities/booking.entity.ts
 *   BookingItemStatus       src/feature/booking/entities/booking-item.entity.ts
 *   PaymentStatus           src/feature/payment/entities/payment.entity.ts
 *   VerificationStatus      src/feature/vendor/enums/verification-status.ts
 *   ServiceReviewStatus     src/feature/service/entities/service.entity.ts
 *   ExternalDeliveryStatus  src/feature/notification/entities/in-app-notification.entity.ts
 * tests/unit/statusLabels.test.mjs fails when an API value has no label here.
 *
 * Payment-first (DECISION_LOG 2026-09-07): a CREATED or VENDOR_ACCEPTED
 * booking has not paid the reservation fee yet.
 */

export const BOOKING_STATUS_LABEL: Record<string, string> = {
    CREATED: "Requested, fee due",
    REPLACEMENT_REQUIRED: "Host declined, pick another",
    VENDOR_REJECTED: "Declined by host",
    VENDOR_ACCEPTED: "Host accepted, fee due",
    PAYMENT_PENDING: "Payment due",
    PAYMENT_FAILED: "Payment failed",
    CONFIRMED: "Confirmed",
    TRAVEL_IN_PROGRESS: "Trip in progress",
    COMPLETED: "Completed",
    CANCELLED: "Cancelled",
    EXPIRED: "Expired",
    REFUNDED: "Refunded",
    ABANDONED: "Closed, fee not paid",
};

export const BOOKING_ITEM_STATUS_LABEL: Record<string, string> = {
    PENDING: "Waiting for host",
    ACCEPTED: "Host accepted",
    REJECTED: "Host declined",
    REPLACED: "Replaced",
    REMOVED: "Removed",
};

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
    PENDING: "Awaiting payment",
    PROCESSING: "Payment being confirmed",
    SUCCESS: "Paid",
    FAILED: "Payment failed",
    CANCELLED: "Checkout closed",
    EXPIRED: "Payment window ended",
    REFUNDED: "Refunded",
    REFUND_PENDING: "Refund in progress",
    REFUND_FAILED: "Refund failed",
    // Not an API value: the admin list uses it when a booking has no payment row.
    NONE: "No payment yet",
};

export const VENDOR_VERIFICATION_LABEL: Record<string, string> = {
    UNVERIFIED: "Not verified",
    PENDING: "Awaiting review",
    VERIFIED: "Verified",
    REJECTED: "Rejected",
    SUSPENDED: "Verification revoked",
};

export const SERVICE_REVIEW_LABEL: Record<string, string> = {
    DRAFT: "Draft",
    PENDING_REVIEW: "Awaiting review",
    APPROVED: "Approved",
    REJECTED: "Rejected",
};

/** External (SMS/WhatsApp) copy of an in-app notification (UX audit P3). */
export const EXTERNAL_DELIVERY_LABEL: Record<string, string> = {
    NOT_ATTEMPTED: "No phone number on file (in-app only)",
    QUEUED: "SMS/WhatsApp queued",
    NOT_CONFIGURED: "SMS/WhatsApp not set up yet (in-app only)",
    SENT: "SMS/WhatsApp sent",
    FAILED: "SMS/WhatsApp failed (in-app only)",
};

/** Last resort for a code with no label: "SOME_NEW_CODE" -> "Some new code". */
export function humanizeCode(code?: string | null): string {
    const s = String(code ?? "").trim();
    if (!s) return "—";
    const words = s.replace(/[_-]+/g, " ").toLowerCase();
    return words.charAt(0).toUpperCase() + words.slice(1);
}

const pick = (map: Record<string, string>, code?: string | null) => {
    const key = String(code ?? "").trim().toUpperCase();
    return (key && map[key]) || humanizeCode(code);
};

export const bookingStatusLabel = (code?: string | null) => pick(BOOKING_STATUS_LABEL, code);
export const bookingItemStatusLabel = (code?: string | null) => pick(BOOKING_ITEM_STATUS_LABEL, code);
export const paymentStatusLabel = (code?: string | null) => pick(PAYMENT_STATUS_LABEL, code);
export const vendorVerificationLabel = (code?: string | null) => pick(VENDOR_VERIFICATION_LABEL, code);
export const serviceReviewLabel = (code?: string | null) => pick(SERVICE_REVIEW_LABEL, code);
export const externalDeliveryLabel = (code?: string | null) => pick(EXTERNAL_DELIVERY_LABEL, code);

/**
 * Why an EXPIRED booking closed, from booking.metadata.closeReason (set by the
 * API since 4d9fd6b; UX audit P4). Unknown or missing reason keeps the old text.
 */
export function expiredBookingMessage(closeReason?: string | null): string {
    switch (closeReason) {
        case "PAYMENT_NOT_COMPLETED":
            return "The reservation fee was not paid in time. No money was taken.";
        case "NO_REPLACEMENT_CHOSEN":
            return "A host declined and no replacement was chosen.";
        case "NO_HOST_RESPONSE":
            return "The host did not reply in time.";
        default:
            return "Local partners did not respond in time.";
    }
}

/** Stuck-refund row kinds from GET /admin/payments/stuck-refunds. */
export const STUCK_REFUND_KIND_LABEL: Record<string, string> = {
    REFUND_FAILED: "Refund failed",
    REFUND_PENDING_OLD: "Refund pending over 24 h",
    PAID_ON_CLOSED_BOOKING: "Paid, booking closed, no refund",
};
export const stuckRefundKindLabel = (code?: string | null) => pick(STUCK_REFUND_KIND_LABEL, code);

// ── UX round 2: labels from status AND item statuses, and close reason fallback ──

type ItemLike = { status?: string | null } | string;
export type BookingLike = {
    status?: string | null;
    source?: string | null;
    reservationFeeAmount?: number | string | null;
    items?: ItemLike[] | null;
    /** Stuck-refund rows send item statuses as plain strings. */
    itemStatuses?: string[] | null;
    payments?: { status?: string | null }[] | null;
    metadata?: { closeReason?: string | null } | null;
};

const itemStatusesOf = (b: BookingLike): string[] =>
    (b.items ?? b.itemStatuses ?? [])
        .map((i) => String(typeof i === "string" ? i : i?.status ?? "").toUpperCase())
        .filter((s) => s && s !== "REPLACED" && s !== "REMOVED");

/** Partner bookings (and any booking with no fee) are settled with the host: no online fee. */
export const feeDue = (b: BookingLike) => b.source !== "PARTNER" && Number(b.reservationFeeAmount ?? 0) > 0;

/**
 * One label for a booking from its status AND its items (NEW-9): a CREATED
 * booking whose host already accepted reads "Host accepted, fee due", the
 * same as VENDOR_ACCEPTED; a partner booking never says "fee due"; a paid
 * booking whose host declined says so even if its status is still CONFIRMED
 * (legacy data, e.g. staging #3).
 */
export function bookingStateLabel(b: BookingLike): string {
    const status = String(b.status ?? "").toUpperCase();
    const items = itemStatusesOf(b);
    const anyRejected = items.includes("REJECTED");
    const anyPending = items.includes("PENDING");
    const allAccepted = items.length > 0 && items.every((s) => s === "ACCEPTED");
    const unpaid = ["CREATED", "PAYMENT_PENDING", "PAYMENT_FAILED", "VENDOR_ACCEPTED"].includes(status);
    if (unpaid) {
        const accepted = allAccepted || (status === "VENDOR_ACCEPTED" && !anyRejected);
        if (!feeDue(b)) return anyRejected ? "Host declined" : accepted ? "Host accepted" : "Waiting for host";
        if (anyRejected) return "Host declined, pick another";
        if (status === "PAYMENT_FAILED") return accepted ? "Host accepted, payment failed" : "Payment failed";
        if (accepted) return "Host accepted, fee due";
        return bookingStatusLabel(status);
    }
    if (status === "CONFIRMED") {
        if (items.length > 0 && items.every((s) => s === "REJECTED")) return "Paid, host declined";
        if (anyPending) return "Paid, waiting for host";
    }
    return bookingStatusLabel(status);
}

const PAID_PAYMENT = ["PROCESSING", "SUCCESS", "REFUNDED", "REFUND_PENDING", "REFUND_FAILED"];

/**
 * Why an EXPIRED / ABANDONED booking closed (P4, round 2). Uses
 * metadata.closeReason when the API stored it; for older bookings (before
 * API 4d9fd6b, e.g. staging #44) it applies the API's own rule
 * (booking-close-reason.ts closeReasonFor) to the data: a declined, never
 * replaced item → NO_REPLACEMENT_CHOSEN; a fee that was due and never paid
 * → PAYMENT_NOT_COMPLETED; otherwise NO_HOST_RESPONSE.
 */
export function closeReasonOf(b: BookingLike): string | null {
    const stored = b.metadata?.closeReason;
    if (stored) return stored;
    const status = String(b.status ?? "").toUpperCase();
    if (status === "ABANDONED") return "PAYMENT_NOT_COMPLETED";
    if (status !== "EXPIRED") return null;
    if (itemStatusesOf(b).includes("REJECTED")) return "NO_REPLACEMENT_CHOSEN";
    const paid = (b.payments ?? []).some((p) => PAID_PAYMENT.includes(String(p?.status ?? "").toUpperCase()));
    if (feeDue(b) && !paid) return "PAYMENT_NOT_COMPLETED";
    return "NO_HOST_RESPONSE";
}

/** Short admin form of the close reason. */
export function closeReasonShort(reason?: string | null): string | null {
    switch (reason) {
        case "PAYMENT_NOT_COMPLETED": return "fee not paid in time";
        case "NO_REPLACEMENT_CHOSEN": return "host declined, no replacement chosen";
        case "NO_HOST_RESPONSE": return "host did not reply in time";
        default: return null;
    }
}

// ── UX round 3 (R3-ADM): payment label in the context of its booking ──

/**
 * Booking statuses from which the traveller can still pay the fee: the API
 * creates a fresh Razorpay order for any status not in
 * PaymentService.NOT_PAYABLE_STATUSES (payment.service.ts:192-201, checked at
 * :242), even after the last order EXPIRED (not reusable at :276, new order
 * at :314/:317).
 */
export const PAYABLE_BOOKING_STATUSES = ["CREATED", "REPLACEMENT_REQUIRED", "VENDOR_ACCEPTED", "PAYMENT_PENDING", "PAYMENT_FAILED"];

/**
 * Payment label that does not sound final while the fee can still be paid:
 * an EXPIRED order on a payable booking (#59, #60) is "Previous payment
 * attempt expired · fee still due", not "Payment window ended".
 * `isLatest` = false for older payment rows of the same booking.
 */
export function paymentStateLabel(paymentStatus: string | null | undefined, booking: BookingLike, isLatest = true): string {
    const ps = String(paymentStatus ?? "NONE").toUpperCase() || "NONE";
    const bs = String(booking.status ?? "").toUpperCase();
    const stillDue = feeDue(booking) && PAYABLE_BOOKING_STATUSES.includes(bs);
    if (!isLatest) {
        if (ps === "EXPIRED") return "Earlier attempt expired";
        if (ps === "CANCELLED") return "Earlier checkout closed";
        if (ps === "FAILED") return "Earlier attempt failed";
        return paymentStatusLabel(ps);
    }
    if (ps === "NONE") return !feeDue(booking) ? "No online fee" : stillDue ? "Fee due, not paid yet" : paymentStatusLabel(ps);
    if (!stillDue) return paymentStatusLabel(ps);
    switch (ps) {
        case "EXPIRED": return "Previous payment attempt expired · fee still due";
        case "CANCELLED": return "Checkout closed · fee still due";
        case "FAILED": return "Payment failed · fee still due";
        default: return paymentStatusLabel(ps);
    }
}

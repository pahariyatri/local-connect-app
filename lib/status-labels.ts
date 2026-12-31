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

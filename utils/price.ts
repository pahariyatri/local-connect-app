/**
 * Price DISPLAY formatting only.
 *
 * The pricing engine computes and persists exact decimal amounts (see the
 * PY-001 pricing-integrity work) — those values are canonical and must never
 * be rounded in the calculation or storage layers. Indian consumer travel
 * pricing is quoted in whole rupees though, so the rounding happens here, at
 * the render boundary, and nowhere else.
 *
 * `formatINR(8134.86)` → `"8,135"`.
 */
export function formatINR(amount: number | string | null | undefined): string {
    const n = typeof amount === "string" ? Number(amount) : amount;
    if (n == null || !Number.isFinite(n)) return "—";
    return Math.round(n).toLocaleString("en-IN", { maximumFractionDigits: 0 });
}

/** As `formatINR`, prefixed with the rupee sign. */
export function formatINRWithSymbol(amount: number | string | null | undefined): string {
    const formatted = formatINR(amount);
    return formatted === "—" ? formatted : `₹${formatted}`;
}

const UNIT_LABELS: Record<string, { short: string; long: string }> = {
    PER_ROOM_NIGHT: { short: "night", long: "per room per night" },
    PER_PERSON_NIGHT: { short: "person / night", long: "per person per night" },
    PER_VEHICLE_TRIP: { short: "trip", long: "per vehicle per trip" },
    PER_PERSON_ACTIVITY: { short: "person", long: "per person" },
};

/**
 * Exact unit for a service's price, from the service's own `pricingUnit`
 * (set by the vendor). Falls back to the category-derived `priceUnit`
 * (older API responses). `FIXED` and unknown units show no unit.
 */
export function servicePriceUnit(
    pricing: { pricingUnit?: string | null; priceUnit?: string | null } | null | undefined,
): { short: string; long: string } | null {
    const exact = pricing?.pricingUnit ? UNIT_LABELS[pricing.pricingUnit] : undefined;
    if (exact) return exact;
    if (pricing?.pricingUnit === "FIXED") return null;
    return pricing?.priceUnit === "night" ? { short: "night", long: "per night" } : null;
}

/**
 * What the "guest count" actually counts for this service, so a taxi review
 * reads "2 seats" and not "2 guests". Singular/plural handled here.
 */
export function guestCountLabel(
    pricing: { pricingUnit?: string | null } | null | undefined,
    count: number,
): string {
    const noun = pricing?.pricingUnit === "PER_VEHICLE_TRIP" ? "seat" : "guest";
    return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/**
 * Price DISPLAY formatting only — the ONE rupee format for the app (T2).
 *
 * The pricing engine computes and persists exact decimal amounts (see the
 * PY-001 pricing-integrity work) — those values are canonical and must never
 * be rounded in the calculation or storage layers. The reservation fee is
 * charged in paise, so a display that rounds it to whole rupees would show
 * a different number from the one Razorpay charges. Rule:
 *   whole rupees  → no decimals      `formatINR(6004)`    → "6,004"
 *   paise present → exactly 2 places `formatINR(300.2)`   → "300.20"
 * Never "300.2".
 */
export function formatINR(amount: number | string | null | undefined): string {
    const n = typeof amount === "string" ? Number(amount) : amount;
    if (n == null || !Number.isFinite(n)) return "—";
    const paise = Math.round(n * 100);
    const whole = paise % 100 === 0;
    return (paise / 100).toLocaleString("en-IN", {
        minimumFractionDigits: whole ? 0 : 2,
        maximumFractionDigits: whole ? 0 : 2,
    });
}

/** As `formatINR`, prefixed with the rupee sign. */
export function formatINRWithSymbol(amount: number | string | null | undefined): string {
    const formatted = formatINR(amount);
    return formatted === "—" ? formatted : `₹${formatted}`;
}

/**
 * T2: the one total a traveller sees, and how it splits. `serviceTotal` is
 * paid to the host, `fee` is the reservation fee paid online now. Paise-exact
 * so 6004 + 300.2 is 6304.2, never 6304.200000001. null when the fee is not
 * known (then show the service total alone, never a guessed fee).
 */
export function priceSplit(
    serviceTotal: number | string | null | undefined,
    fee: number | string | null | undefined,
): { total: number; payNow: number; payHost: number } | null {
    const host = Number(serviceTotal);
    const now = Number(fee);
    if (serviceTotal == null || fee == null || !Number.isFinite(host) || !Number.isFinite(now)) return null;
    return { total: (Math.round(host * 100) + Math.round(now * 100)) / 100, payNow: now, payHost: host };
}

const UNIT_LABELS: Record<string, { short: string; long: string }> = {
    PER_ROOM_NIGHT: { short: "night", long: "per room per night" },
    PER_PERSON_NIGHT: { short: "person / night", long: "per person per night" },
    PER_VEHICLE_TRIP: { short: "trip", long: "per vehicle per trip" },
    PER_VEHICLE_DAY: { short: "bike / day", long: "per bike per day" },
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

type UnitLike = { pricingUnit?: string | null } | null | undefined;
type CapacityLike = { pricingUnit?: string | null; capacity?: number | null } | null | undefined;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * What the traveller's count stepper counts for this unit:
 * taxi = passengers, bike rental = bikes, everything else = guests.
 */
export function countNoun(pricingUnit: string | null | undefined, count = 2): string {
    const many = count !== 1;
    if (pricingUnit === "PER_VEHICLE_TRIP") return many ? "passengers" : "passenger";
    if (pricingUnit === "PER_VEHICLE_DAY") return many ? "bikes" : "bike";
    return many ? "guests" : "guest";
}

/**
 * What a host's stock is counted in on Today / Calendar (UX audit H9): never
 * the word "units". Room stays = rooms, hostels = beds, taxis = vehicles
 * (seats per vehicle are the separate "Set seats" value), bikes = bikes,
 * activities = places. A custom label the host saved wins, except the old
 * generic "units"/"unit", which is replaced by the category word.
 */
export function inventoryNoun(pricingUnit: string | null | undefined, label?: string | null, count = 2): string {
    const many = count !== 1;
    const custom = (label ?? "").trim();
    if (custom && !/^units?$/i.test(custom)) return custom;
    switch (pricingUnit) {
        case "PER_ROOM_NIGHT": return many ? "rooms" : "room";
        case "PER_PERSON_NIGHT": return many ? "beds" : "bed";
        case "PER_VEHICLE_TRIP": return many ? "vehicles" : "vehicle";
        case "PER_VEHICLE_DAY": return many ? "bikes" : "bike";
        default: return many ? "places" : "place";
    }
}

/**
 * A taxi whose seats were never set (capacity <= 1, the old onboarding
 * default) must not read "Up to 1 guest" or cap passengers at 1.
 */
export function seatsUnknown(service: CapacityLike): boolean {
    return service?.pricingUnit === "PER_VEHICLE_TRIP" && !((service.capacity ?? 0) > 1);
}

/**
 * The one place capacity copy is written, per pricing unit.
 * `short` for cards/chips, `long` for detail pages. null = say nothing.
 */
export function capacityLabel(service: CapacityLike, style: "short" | "long" = "long"): string | null {
    const unit = service?.pricingUnit;
    const n = Number(service?.capacity) || 0;
    if (unit === "PER_VEHICLE_TRIP") {
        if (seatsUnknown(service)) return "Seats: ask the host";
        return style === "short" ? `${n} seats` : `Up to ${n} passengers`;
    }
    if (unit === "PER_VEHICLE_DAY") {
        const riders = n > 0 ? n : 2;
        return style === "short" ? plural(riders, "rider / bike", "riders / bike") : `Up to ${plural(riders, "rider", "riders")} per bike`;
    }
    if (n <= 0) return null;
    if (unit === "PER_ROOM_NIGHT") return `Up to ${plural(n, "guest", "guests")} per room`;
    return `Up to ${plural(n, "guest", "guests")}`;
}

/** /request category for "Need something different?" links, from the service's unit. */
export function requestCategoryFor(pricingUnit: string | null | undefined): string {
    if (pricingUnit === "PER_ROOM_NIGHT" || pricingUnit === "PER_PERSON_NIGHT") return "stay";
    if (pricingUnit === "PER_VEHICLE_TRIP" || pricingUnit === "PER_VEHICLE_DAY") return "transport";
    if (pricingUnit === "PER_PERSON_ACTIVITY") return "adventure";
    return "other";
}

/** /request link with the category and place prefilled (source: service_page). */
export function requestHref(pricingUnit: string | null | undefined, place?: string | null): string {
    const qs = new URLSearchParams({ category: requestCategoryFor(pricingUnit), source: "service_page" });
    if (place) qs.set("place", place);
    return `/request?${qs.toString()}`;
}

/**
 * What the "guest count" actually counts for this service, so a taxi review
 * reads "2 passengers" and not "2 guests". For a bike rental, pass the
 * booking's quantity to read "2 bikes". Singular/plural handled here.
 */
export function guestCountLabel(pricing: UnitLike, count: number, quantity?: number | null): string {
    if (pricing?.pricingUnit === "PER_VEHICLE_DAY") {
        const q = Number(quantity);
        return Number.isFinite(q) && q > 0 ? plural(q, "bike", "bikes") : plural(count, "rider", "riders");
    }
    return `${count} ${countNoun(pricing?.pricingUnit, count)}`;
}

type QuoteLike = {
    unitPrice: number;
    totalAmount: number;
    nights: number;
    guestCount: number;
    quantity: number;
    rooms?: number;
    pricingUnit?: string | null;
    breakdown?: { unitPrice: number }[];
};

/**
 * T1: the "how the total was made" line under a quote, per pricing unit —
 * the multiplication the pricing engine actually did, so it always explains
 * the total shown next to it.
 *   per person per night → "₹1,501 × 2 guests × 2 nights"
 *   per room per night   → "₹2,000 × 2 nights" (1 room) / "₹2,000 × 2 rooms × 2 nights"
 *   per vehicle trip     → "₹4,500 per vehicle" (× vehicles when more than 1)
 *   per bike per day     → "₹500 × 3 days × 2 bikes"
 *   per person activity  → "₹800 × 3 guests"
 *   fixed                → "Fixed price"
 * When the day rates differ inside the stay, the rate is marked "avg".
 * Display only: the total itself always comes from the server quote.
 */
export function quoteBreakdownLabel(quote: QuoteLike | null | undefined, pricingUnit?: string | null): string {
    if (!quote) return "";
    const unit = quote.pricingUnit || pricingUnit || "";
    const rates = (quote.breakdown || []).map((b) => Number(b.unitPrice));
    const varies = rates.length > 1 && rates.some((r) => r !== rates[0]);
    const rate = `${varies ? "avg " : ""}${formatINRWithSymbol(quote.unitPrice)}`;
    const nights = Math.max(1, Number(quote.nights) || 1);
    const guests = Math.max(1, Number(quote.guestCount) || 1);
    const qty = Math.max(1, Number(quote.quantity) || 1);
    switch (unit) {
        case "PER_PERSON_NIGHT":
            return `${rate} × ${plural(guests, "guest", "guests")} × ${plural(nights, "night", "nights")}`;
        case "PER_ROOM_NIGHT": {
            let rooms = Number(quote.rooms);
            if (!(rooms > 0)) {
                // Older API without `rooms`: only claim a room count the total proves.
                const r = quote.totalAmount / (quote.unitPrice * nights);
                rooms = Number.isInteger(r) && r > 0 ? r : 1;
            }
            return rooms > 1
                ? `${rate} × ${plural(rooms, "room", "rooms")} × ${plural(nights, "night", "nights")}`
                : `${rate} × ${plural(nights, "night", "nights")}`;
        }
        case "PER_VEHICLE_TRIP":
            return qty > 1 ? `${rate} × ${plural(qty, "vehicle", "vehicles")}` : `${rate} per vehicle`;
        case "PER_VEHICLE_DAY":
            return `${rate} × ${plural(nights, "day", "days")} × ${plural(qty, "bike", "bikes")}`;
        case "PER_PERSON_ACTIVITY":
            return `${rate} × ${plural(guests, "guest", "guests")}`;
        case "FIXED":
            return "Fixed price";
        default:
            return "";
    }
}

// Shared pricing-unit options and per-category defaults, used by the full
// "add service" form and by the one-screen vendor onboarding.

export type PricingUnit = "PER_ROOM_NIGHT" | "PER_PERSON_NIGHT" | "PER_VEHICLE_TRIP" | "PER_PERSON_ACTIVITY" | "FIXED";

export const PRICING_UNIT_OPTIONS: { id: PricingUnit; label: string; hint: string }[] = [
  { id: "PER_ROOM_NIGHT", label: "Per room, per night", hint: "Stays — capacity is guests included per room." },
  { id: "PER_PERSON_NIGHT", label: "Per person, per night", hint: "Multi-night stays priced per head, e.g. dorm beds." },
  { id: "PER_VEHICLE_TRIP", label: "Per vehicle / per trip", hint: "Taxis and transfers — one price per trip." },
  { id: "PER_PERSON_ACTIVITY", label: "Per person", hint: "Treks, activities, guided experiences." },
  { id: "FIXED", label: "Fixed price", hint: "One flat price regardless of guests, e.g. a set meal." },
];

export function defaultsForCategory(categoryName: string | undefined): { unit: PricingUnit; capacityLabel: string; capacityHint: string } {
  const n = (categoryName || "").toLowerCase();
  if (/taxi|transport|cab|vehicle|car|bike/.test(n)) {
    return { unit: "PER_VEHICLE_TRIP", capacityLabel: "Seats", capacityHint: "How many passengers fit per trip" };
  }
  if (/food|restaurant|dining|meal|cafe/.test(n)) {
    return { unit: "FIXED", capacityLabel: "Covers", capacityHint: "How many guests you can seat at once" };
  }
  if (/adventure|activity|trek|guide|experience|tour/.test(n)) {
    return { unit: "PER_PERSON_ACTIVITY", capacityLabel: "Group size", capacityHint: "Maximum people per group/session" };
  }
  return { unit: "PER_ROOM_NIGHT", capacityLabel: "Guests", capacityHint: "Guests included per room at the base price" };
}

export type OnboardVendorType = "hotel" | "restaurant" | "transport" | "adventure" | "agency";

/** Default pricing unit for a vendor type (the onboarding category). */
export const DEFAULT_UNIT_BY_VENDOR_TYPE: Record<OnboardVendorType, PricingUnit> = {
  hotel: "PER_ROOM_NIGHT",
  transport: "PER_VEHICLE_TRIP",
  adventure: "PER_PERSON_ACTIVITY",
  restaurant: "FIXED",
  agency: "PER_PERSON_ACTIVITY",
};

/** Neutral, editable prefill for the first service name. Empty = vendor must type one. */
export const DEFAULT_SERVICE_NAME_BY_VENDOR_TYPE: Record<OnboardVendorType, string> = {
  hotel: "Standard room",
  transport: "Taxi trip",
  adventure: "Guided trek",
  restaurant: "Meal",
  agency: "",
};

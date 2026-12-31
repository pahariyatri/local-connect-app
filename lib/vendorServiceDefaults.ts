// Shared pricing-unit options and per-category defaults, used by the full
// "add service" form and by the one-screen vendor onboarding.

export type PricingUnit = "PER_ROOM_NIGHT" | "PER_PERSON_NIGHT" | "PER_VEHICLE_TRIP" | "PER_VEHICLE_DAY" | "PER_PERSON_ACTIVITY" | "FIXED";

export const PRICING_UNIT_OPTIONS: { id: PricingUnit; label: string; hint: string }[] = [
  { id: "PER_ROOM_NIGHT", label: "Per room, per night", hint: "Stays — capacity is guests included per room." },
  { id: "PER_PERSON_NIGHT", label: "Per person, per night", hint: "Multi-night stays priced per head, e.g. dorm beds." },
  { id: "PER_VEHICLE_TRIP", label: "Per vehicle / per trip", hint: "Taxis and transfers — one price per trip." },
  { id: "PER_VEHICLE_DAY", label: "Per bike, per day", hint: "Self-drive bike or scooter rental — daily rate × days × bikes." },
  { id: "PER_PERSON_ACTIVITY", label: "Per person", hint: "Treks, activities, guided experiences." },
  { id: "FIXED", label: "Fixed price", hint: "One flat price regardless of guests, e.g. a set meal." },
];

export type CategoryDefaults = { unit: PricingUnit; capacityLabel: string; capacityHint: string; capacityDefault: number };

const BIKE_RE = /bike|scooter|motorcycle|scooty/;

/** Category defaults for a new service; `name` (service name) also counts, so "Royal Enfield rental" under a generic category is a bike. */
export function defaultsForCategory(categoryName: string | undefined, serviceName?: string): CategoryDefaults {
  const n = (categoryName || "").toLowerCase();
  if (BIKE_RE.test(n) || BIKE_RE.test((serviceName || "").toLowerCase())) {
    return { unit: "PER_VEHICLE_DAY", capacityLabel: "Riders per bike", capacityHint: "Rider + pillion is 2", capacityDefault: 2 };
  }
  if (/taxi|transport|cab|vehicle|car/.test(n)) {
    return { unit: "PER_VEHICLE_TRIP", capacityLabel: "Seats (passengers)", capacityHint: "How many passengers fit per vehicle", capacityDefault: 4 };
  }
  if (/food|restaurant|dining|meal|cafe/.test(n)) {
    return { unit: "FIXED", capacityLabel: "Covers", capacityHint: "How many guests you can seat at once", capacityDefault: 2 };
  }
  if (/adventure|activity|trek|guide|experience|tour/.test(n)) {
    return { unit: "PER_PERSON_ACTIVITY", capacityLabel: "Group size", capacityHint: "Maximum people per group/session", capacityDefault: 8 };
  }
  return { unit: "PER_ROOM_NIGHT", capacityLabel: "Guests per room", capacityHint: "Guests included per room at the base price", capacityDefault: 2 };
}

/** Capacity field label/hint/default for a service's pricing unit (edit page, onboarding). */
export function capacityFieldFor(unit: PricingUnit | string | undefined | null): Omit<CategoryDefaults, "unit"> {
  switch (unit) {
    case "PER_VEHICLE_TRIP":
      return { capacityLabel: "Seats (passengers)", capacityHint: "How many passengers fit per vehicle", capacityDefault: 4 };
    case "PER_VEHICLE_DAY":
      return { capacityLabel: "Riders per bike", capacityHint: "Rider + pillion is 2", capacityDefault: 2 };
    case "PER_PERSON_ACTIVITY":
      return { capacityLabel: "Group size", capacityHint: "Maximum people per group/session", capacityDefault: 8 };
    case "FIXED":
      return { capacityLabel: "Covers", capacityHint: "How many guests you can seat at once", capacityDefault: 2 };
    case "PER_PERSON_NIGHT":
      return { capacityLabel: "Guests", capacityHint: "Beds / guests you take per night", capacityDefault: 2 };
    default:
      return { capacityLabel: "Guests per room", capacityHint: "Guests included per room at the base price", capacityDefault: 2 };
  }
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

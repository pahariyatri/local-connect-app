/**
 * R4-T13: required listing details — client mirror of the API's
 * src/feature/service/listing-details.ts (same keys, same rules).
 * Stays: check-in/out, road access, amenities. Taxis: luggage + AC.
 * Bikes: helmet included. Other listings: nothing extra.
 */
export type ListingKind = "stay" | "vehicle" | "bike" | "other";
export type RoadAccess = "MOTORABLE" | "WALK" | "TREK";

export interface ListingDetails {
  checkInTime?: string;
  checkOutTime?: string;
  roadAccess?: RoadAccess;
  walkMinutes?: number;
  roadAccessNote?: string;
  amenities?: string[];
  luggageBags?: number;
  ac?: boolean;
  helmetIncluded?: boolean;
}

export const STAY_AMENITIES: { key: string; label: string }[] = [
  { key: "hot_water", label: "Hot water" },
  { key: "wifi", label: "Wi-Fi" },
  { key: "parking", label: "Parking" },
  { key: "heater", label: "Heater" },
  { key: "meals", label: "Meals available" },
  { key: "power_backup", label: "Power backup" },
  { key: "attached_bathroom", label: "Attached bathroom" },
];

export const ROAD_ACCESS_OPTIONS: { id: RoadAccess; label: string }[] = [
  { id: "MOTORABLE", label: "Car can reach the door" },
  { id: "WALK", label: "Short walk from the road" },
  { id: "TREK", label: "Trek only" },
];

export function listingKind(pricingUnit: string | null | undefined): ListingKind {
  if (pricingUnit === "PER_ROOM_NIGHT" || pricingUnit === "PER_PERSON_NIGHT") return "stay";
  if (pricingUnit === "PER_VEHICLE_TRIP") return "vehicle";
  if (pricingUnit === "PER_VEHICLE_DAY") return "bike";
  return "other";
}

/** Plain-English labels of what is still missing. Empty = complete. */
export function missingListingDetails(details: ListingDetails | null | undefined, pricingUnit: string | null | undefined): string[] {
  const d = details ?? {};
  const out: string[] = [];
  switch (listingKind(pricingUnit)) {
    case "stay":
      if (!d.checkInTime) out.push("check-in time");
      if (!d.checkOutTime) out.push("check-out time");
      if (!d.roadAccess || (d.roadAccess === "WALK" && !d.walkMinutes)) out.push("road access");
      if (!d.amenities?.length) out.push("amenities");
      break;
    case "vehicle":
      if (d.luggageBags === undefined || d.luggageBags === null) out.push("luggage space");
      if (d.ac === undefined || d.ac === null) out.push("AC (yes or no)");
      break;
    case "bike":
      if (d.helmetIncluded === undefined || d.helmetIncluded === null) out.push("helmet included (yes or no)");
      break;
  }
  return out;
}

/** Only the fields for this kind of listing (what is sent to the API). */
export function listingDetailsPayload(d: ListingDetails, pricingUnit: string | null | undefined): ListingDetails {
  switch (listingKind(pricingUnit)) {
    case "stay": {
      const note = d.roadAccessNote?.trim();
      return {
        ...(d.checkInTime ? { checkInTime: d.checkInTime } : {}),
        ...(d.checkOutTime ? { checkOutTime: d.checkOutTime } : {}),
        ...(d.roadAccess ? { roadAccess: d.roadAccess } : {}),
        ...(d.roadAccess === "WALK" && d.walkMinutes ? { walkMinutes: d.walkMinutes } : {}),
        ...(note ? { roadAccessNote: note } : {}),
        amenities: d.amenities ?? [],
      };
    }
    case "vehicle":
      return { ...(d.luggageBags !== undefined ? { luggageBags: d.luggageBags } : {}), ...(d.ac !== undefined ? { ac: d.ac } : {}) };
    case "bike":
      return d.helmetIncluded !== undefined ? { helmetIncluded: d.helmetIncluded } : {};
    default:
      return {};
  }
}

/** "1:00 pm" from "13:00". */
export function timeLabel(hhmm: string | null | undefined): string {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm ?? "");
  if (!m) return "";
  const h = Number(m[1]);
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "am" : "pm"}`;
}

/** Lines for the public service page; only what the host gave. */
export function listingDetailLines(d: ListingDetails | null | undefined): { checkInOut: string | null; road: string | null; amenities: string[]; vehicle: string[] } {
  const x = d ?? {};
  const ci = timeLabel(x.checkInTime);
  const co = timeLabel(x.checkOutTime);
  const checkInOut = ci && co ? `Check-in from ${ci} · Check-out by ${co}` : ci ? `Check-in from ${ci}` : co ? `Check-out by ${co}` : null;
  let road: string | null = null;
  if (x.roadAccess === "MOTORABLE") road = "Car can reach the door";
  else if (x.roadAccess === "WALK") road = x.walkMinutes ? `${x.walkMinutes} min walk from the road` : "Short walk from the road";
  else if (x.roadAccess === "TREK") road = "Trek only, no road to the door";
  if (road && x.roadAccessNote) road = `${road}. ${x.roadAccessNote}`;
  const amenities = (x.amenities ?? []).map((k) => STAY_AMENITIES.find((a) => a.key === k)?.label).filter((v): v is string => !!v);
  const vehicle: string[] = [];
  if (x.ac === true) vehicle.push("AC");
  if (x.ac === false) vehicle.push("No AC");
  if (typeof x.luggageBags === "number") vehicle.push(x.luggageBags === 0 ? "No luggage space" : `Luggage: ${x.luggageBags} ${x.luggageBags === 1 ? "bag" : "bags"}`);
  if (x.helmetIncluded === true) vehicle.push("Helmet included");
  if (x.helmetIncluded === false) vehicle.push("Bring your own helmet");
  return { checkInOut, road, amenities, vehicle };
}

/** Host prompt for an existing listing, e.g. "Add check-in time and road access". */
export function listingDetailsPrompt(missing: string[]): string | null {
  if (!missing.length) return null;
  const list = missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}`;
  return `Add ${list}`;
}

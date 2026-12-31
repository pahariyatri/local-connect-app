import { api } from "@/lib/apiClient";

/**
 * Vendor availability ("Aaj") — wraps the API's availability + inventory
 * endpoints. All field mapping from the wire format lives in the `map*`
 * functions below so a rename on the API side is a one-place change.
 */

export interface DayAvailability {
  date: string;
  totalCapacity: number;
  bookedCapacity: number;
  remaining: number;
  isOpen: boolean;
}

export interface ServiceInventory {
  /** null = the vendor has not said how many units they have yet. */
  units: number | null;
  label: string;
}

export interface ServiceDayAvailability extends DayAvailability {
  serviceId: number;
  serviceName: string;
  pricingUnit: string | null;
  /** Seats / guests per room / riders per bike; null on an older API. */
  capacity: number | null;
  reviewStatus: string;
  isAvailable: boolean;
  inventory: ServiceInventory;
}

const unwrap = (raw: any) => raw?.data ?? raw;
const num = (v: any, d = 0) => (v != null && Number.isFinite(Number(v)) ? Number(v) : d);

// Wire fields: total / booked / remaining / isOpen.
const mapDay = (r: any, fallbackDate = ""): DayAvailability => {
  const total = num(r?.total);
  const booked = num(r?.booked);
  return {
    date: String(r?.date ?? fallbackDate).slice(0, 10),
    totalCapacity: total,
    bookedCapacity: booked,
    remaining: num(r?.remaining, Math.max(0, total - booked)),
    isOpen: r?.isOpen !== false,
  };
};

const mapInventory = (r: any): ServiceInventory => ({
  units: r?.units == null ? null : num(r.units),
  label: String(r?.label ?? "units"),
});

const mapMine = (r: any, date: string): ServiceDayAvailability => ({
  ...mapDay(r, date),
  serviceId: num(r?.serviceId),
  serviceName: String(r?.name ?? "Service"),
  pricingUnit: r?.pricingUnit ?? null,
  capacity: r?.capacity == null ? null : num(r.capacity),
  reviewStatus: String(r?.reviewStatus ?? ""),
  isAvailable: r?.isAvailable !== false,
  inventory: mapInventory(r?.inventory),
});

/** Every one of the signed-in vendor's own services, for one date. */
export const getMyAvailability = async (date: string): Promise<ServiceDayAvailability[]> => {
  const raw = unwrap(await api.get(`/availability/mine?date=${encodeURIComponent(date)}`, { skipCache: true }));
  return Array.isArray(raw?.services) ? raw.services.map((r: any) => mapMine(r, raw.date ?? date)) : [];
};

/** One service across a date range (inclusive, YYYY-MM-DD, max 62 days). */
export const getServiceAvailability = async (serviceId: number | string, from: string, to: string): Promise<DayAvailability[]> => {
  const qs = `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  const raw = unwrap(await api.get(`/service/${serviceId}/availability?${qs}`, { skipCache: true }));
  return Array.isArray(raw?.days) ? raw.days.map((d: any) => mapDay(d)) : [];
};

/** Set the total units and/or open/closed state for one day. */
export const setDayAvailability = async (
  serviceId: number | string,
  date: string,
  body: { totalCapacity?: number; isOpen?: boolean },
): Promise<DayAvailability> => {
  return mapDay(unwrap(await api.put(`/service/${serviceId}/availability/${date}`, body)), date);
};

/** Set how many units a service has (the default for days without an override). */
export const setServiceInventory = async (
  serviceId: number | string,
  units: number,
  label?: string,
): Promise<ServiceInventory> => {
  const r = unwrap(await api.put(`/service/${serviceId}/inventory`, label ? { units, label } : { units }));
  return mapInventory(r?.inventory ?? r);
};

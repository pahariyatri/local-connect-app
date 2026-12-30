import { api } from "@/lib/apiClient";

/**
 * Vendor availability ("Aaj") — wraps the API's availability + inventory
 * endpoints. All field mapping from the wire format lives in the `map*`
 * functions below so a rename on the API side is a one-place change.
 */

export interface ServiceDayAvailability {
  serviceId: number;
  serviceName: string;
  pricingUnit: string | null;
  date: string;
  totalCapacity: number;
  bookedCapacity: number;
  remaining: number;
  isOpen: boolean;
  /** What one unit is called for this service, e.g. "rooms", "seats". */
  unitLabel: string;
}

export interface DayAvailability {
  date: string;
  totalCapacity: number;
  bookedCapacity: number;
  remaining: number;
  isOpen: boolean;
}

export interface ServiceInventory {
  units: number;
  label: string;
}

const unwrap = (raw: any) => raw?.data ?? raw;
const num = (v: any, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

const mapDay = (r: any): DayAvailability => ({
  date: String(r?.date ?? "").slice(0, 10),
  totalCapacity: num(r?.totalCapacity),
  bookedCapacity: num(r?.bookedCapacity),
  remaining: num(r?.remaining, Math.max(0, num(r?.totalCapacity) - num(r?.bookedCapacity))),
  isOpen: r?.isOpen !== false,
});

const mapMine = (r: any): ServiceDayAvailability => ({
  ...mapDay(r),
  serviceId: num(r?.serviceId),
  serviceName: String(r?.serviceName ?? "Service"),
  pricingUnit: r?.pricingUnit ?? null,
  unitLabel: String(r?.unitLabel ?? "units"),
});

/** Every one of the signed-in vendor's own services, for one date. */
export const getMyAvailability = async (date: string): Promise<ServiceDayAvailability[]> => {
  const raw = unwrap(await api.get(`/availability/mine?date=${encodeURIComponent(date)}`, { skipCache: true }));
  return Array.isArray(raw) ? raw.map(mapMine) : [];
};

/** One service across a date range (inclusive, YYYY-MM-DD). */
export const getServiceAvailability = async (serviceId: number | string, from: string, to: string): Promise<DayAvailability[]> => {
  const qs = `from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
  const raw = unwrap(await api.get(`/service/${serviceId}/availability?${qs}`, { skipCache: true }));
  return Array.isArray(raw) ? raw.map(mapDay) : [];
};

/** Set the total units and/or open/closed state for one day. */
export const setDayAvailability = async (
  serviceId: number | string,
  date: string,
  body: { totalCapacity?: number; isOpen?: boolean },
): Promise<DayAvailability> => {
  return mapDay(unwrap(await api.put(`/service/${serviceId}/availability/${date}`, body)));
};

/** Set the default number of units a service has (used for days with no override). */
export const setServiceInventory = async (serviceId: number | string, units: number): Promise<ServiceInventory> => {
  const r = unwrap(await api.put(`/service/${serviceId}/inventory`, { units }));
  return { units: num(r?.units, units), label: String(r?.label ?? "") };
};

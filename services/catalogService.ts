/**
 * Trip & Service Catalog Service
 * Heavy caching — these don't change often
 */
import { api } from '@/lib/apiClient';
import { sessionTracker } from './sessionService';

// ═══════════════════ TRIPS ═══════════════════

export const getTrips = async () => {
  return api.get('/trip', { skipAuth: true });
};

export const getTripById = async (id: number | string) => {
  return api.get(`/trip/${id}`, { skipAuth: true });
};

export const createTrip = async (tripData: any) => {
  const result = await api.post('/trip', tripData);
  api.invalidateCache('/trip');
  return result;
};

export const updateTrip = async (id: number, tripData: any) => {
  const result = await api.put(`/trip/${id}`, tripData);
  api.invalidateCache('/trip');
  api.invalidateCache(`/trip/${id}`);
  return result;
};

export const deleteTrip = async (id: number) => {
  const result = await api.delete(`/trip/${id}`);
  api.invalidateCache('/trip');
  return result;
};

// ═══════════════════ SERVICES ═══════════════════

export const getServices = async () => {
  const raw = await api.get('/service', { skipAuth: true });
  return (raw as any)?.data ?? raw;
};

/** A vendor's own services (Control Center / service list). Requires auth + ownership. */
export const getServicesByVendor = async (vendorId: string) => {
  const raw = await api.get(`/service/vendor/${vendorId}`);
  return (raw as any)?.data ?? raw;
};

/**
 * Owner/admin view of one of the vendor's own services, whatever its review
 * status — used by the vendor service view/edit pages. Public GET /service/:id
 * now 404s for drafts/pending/rejected listings, so these pages use the
 * authorized GET /service/:id/manage route instead.
 */
export const getServiceById = async (id: number | string) => {
  sessionTracker.track('service_viewed', {
    entityType: 'service',
    entityId: String(id),
  });
  const raw = await api.get(`/service/${id}/manage`);
  return (raw as any)?.data ?? raw;
};

export const updateService = async (id: number | string, serviceData: any) => {
  const raw = await api.put(`/service/${id}`, serviceData);
  api.invalidateCache('/service');
  return (raw as any)?.data ?? raw;
};

export const filterServices = async (filters: {
  subcategoryId?: number;
  city?: string;
  state?: string;
  minPrice?: number;
  maxPrice?: number;
}) => {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== null) params.append(key, String(value));
  });

  sessionTracker.track('search_performed', {
    metadata: filters,
  });

  return api.get(`/service/filter?${params.toString()}`, { skipAuth: true, skipCache: true });
};

export const createService = async (vendorId: string, serviceData: any) => {
  const result = await api.post(`/service/${vendorId}`, serviceData);
  api.invalidateCache('/service');
  return (result as any)?.data ?? result;
};

// ═══════════════════ CATEGORIES & LOCATIONS ═══════════════════

export const getCategories = async () => {
  const raw = await api.get('/categories', { skipAuth: true });
  return (raw as any)?.data ?? raw;
};

export const getSubcategories = async (categoryId: number | string) => {
  const raw = await api.get(`/categories/${categoryId}/subcategories`, { skipAuth: true });
  return (raw as any)?.data ?? raw;
};

export const getLocations = async (circuit?: string) => {
  const query = circuit ? `?circuit=${encodeURIComponent(circuit)}` : '';
  const raw = await api.get(`/locations${query}`, { skipAuth: true });
  return (raw as any)?.data ?? raw;
};

export const getCircuits = async () => {
  const raw = await api.get('/locations/circuits', { skipAuth: true });
  return (raw as any)?.data ?? raw;
};

/** Typeahead search over the location table — for address/destination autocomplete fields. */
export const searchLocations = async (q: string, limit = 8) => {
  if (!q.trim()) return [];
  const params = new URLSearchParams({ q, limit: String(limit) });
  const raw = await api.get(`/locations/search?${params.toString()}`, { skipAuth: true, skipCache: true });
  return (raw as any)?.data ?? raw ?? [];
};

export interface OriginSuggestion {
  placeId: string;
  description: string;
}

export interface OriginResolved {
  placeId: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
}

/**
 * India-wide origin-city typeahead (Google Places, via the backend so the
 * API key never reaches the client) — the `locations` table only covers
 * Himachal destinations, so it can't resolve a traveler's real home city.
 * `provider: 'none'` means no key is configured server-side; callers should
 * fall back to a plain free-text field rather than showing a dead-end
 * spinner.
 */
export const searchOriginCities = async (q: string, sessionToken?: string): Promise<{ provider: 'google_places' | 'none'; results: OriginSuggestion[] }> => {
  if (!q.trim()) return { provider: 'none', results: [] };
  const params = new URLSearchParams({ q });
  if (sessionToken) params.set('sessionToken', sessionToken);
  const raw = await api.get(`/locations/origin-search?${params.toString()}`, { skipAuth: true, skipCache: true });
  return (raw as any)?.data ?? raw ?? { provider: 'none', results: [] };
};

/** Resolves a place id from searchOriginCities() into coordinates — call once, on selection, not per keystroke. */
export const resolveOriginCity = async (placeId: string, sessionToken?: string): Promise<OriginResolved | null> => {
  const params = new URLSearchParams({ placeId });
  if (sessionToken) params.set('sessionToken', sessionToken);
  const raw = await api.get(`/locations/origin-resolve?${params.toString()}`, { skipAuth: true, skipCache: true });
  return (raw as any)?.data ?? raw ?? null;
};

export interface ServiceQuote {
  serviceId: number;
  unitPrice: number;
  totalAmount: number;
  /** Payment-first: fee charged online when the request is sent (same formula as the booking). */
  reservationFeeAmount?: number;
  currency: string;
  quantity: number;
  guestCount: number;
  nights: number;
  /** Rooms / vehicles / bikes still free on every held day (public quote, counted units only). */
  availableUnits?: number;
  /** T1: the service's pricing unit and, for rooms, how many rooms the total charges. */
  pricingUnit?: string;
  rooms?: number;
  extraBedAmount?: number;
  /** Per-day rates the total summed (used only to mark an "avg" rate in the label). */
  breakdown?: { date: string; unitPrice: number }[];
}

/**
 * Same pricing engine (room allocation, per-person/per-night/per-trip rules)
 * that computes the real booking total server-side — used here so a
 * pre-submit "Estimated Total" is never a naive client-side guess that can
 * diverge from what the booking is actually created at.
 */
export const getServiceQuote = async (
  serviceId: number | string,
  params: { dateFrom?: string; dateTo?: string; guests?: number; quantity?: number },
): Promise<ServiceQuote> => {
  const query = new URLSearchParams();
  if (params.dateFrom) query.set('dateFrom', params.dateFrom);
  if (params.dateTo) query.set('dateTo', params.dateTo);
  if (params.guests) query.set('guests', String(params.guests));
  if (params.quantity && params.quantity > 1) query.set('quantity', String(params.quantity));
  const raw = await api.get(`/pricing/quote/${serviceId}?${query.toString()}`, { skipAuth: true, skipCache: true });
  return ((raw as any)?.data ?? raw) as ServiceQuote;
};

// ═══════════════════ ITINERARY ═══════════════════

export const generateItinerary = async (packageId: number) => {
  sessionTracker.track('planner_started', {
    entityType: 'trip',
    entityId: String(packageId),
  });

  const result = await api.post(`/itinerary/${packageId}/generate`);

  sessionTracker.track('planner_completed', {
    entityType: 'itinerary',
    metadata: { packageId },
  });

  return result;
};

export const getItinerary = async (id: number | string) => {
  return api.get(`/itinerary/${id}`);
};

export const shareItinerary = async (id: number | string) => {
  sessionTracker.track('share_itinerary', {
    entityType: 'itinerary',
    entityId: String(id),
  });
  return api.post(`/itinerary/${id}/share`);
};

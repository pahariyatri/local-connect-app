/**
 * Vendor Service — profile management and intelligent service discovery
 */
import { isAdminVerified } from '@/utils/verified';
import { api } from '@/lib/apiClient';
import { sessionTracker } from './sessionService';
import type { Vendor } from '@/app/results/components/VendorSelectionCard';

export const EMPTY_VENDORS: Record<string, Vendor[]> = {
  Stay: [],
  Taxi: [],
  Adventure: [],
  Meals: [],
};

/**
 * Resolves the category string for a service item, prioritizing the service's own
 * category/subcategory before falling back to vendor registration types.
 */
export function resolveServiceCategory(s: any): string {
  if (typeof s.category === 'string' && s.category) return s.category;
  if (s.category?.name && typeof s.category.name === 'string') return s.category.name;
  if (s.subcategory?.parent?.name) return s.subcategory.parent.name;
  if (s.subcategory?.name) return s.subcategory.name;
  if (Array.isArray(s.vendor?.types) && s.vendor.types.length) return s.vendor.types[0];
  if (s.vendor?.type) return s.vendor.type;
  return 'stay';
}

/**
 * Categorizes raw /service/discover results into the Stay/Taxi/Adventure/Meals
 * buckets the builder and results pages both render.
 */
export function mapServicesToVendors(services: any[]): Record<string, Vendor[]> {
  const categorized: Record<string, Vendor[]> = { stay: [], travel: [], activity: [], food: [] };
  services.forEach((s: any) => {
    // Prioritize service item's own category/subcategory over vendor's primary registration type
    const rawCategory = resolveServiceCategory(s);
    const type = vendorTypeToPreference(rawCategory, s.name);
    const priceVal = Array.isArray(s.prices) && s.prices.length > 0 ? Number(s.prices[0]?.price) : 1500;
    const mapped: Vendor = {
      id: s.id.toString(),
      name: s.name,
      image: s.image || (s.additionalData?.images?.[0]) || "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?q=80&w=400",
      // No review/rating system exists on the backend — there is no `s.rating`
      // to ever read. `undefined` here means "not rated", not a fake 4.5.
      rating: s.rating,
      price: priceVal,
      category: type,
      description: s.description,
      city: Array.isArray(s.addresses) && s.addresses.length > 0 ? s.addresses[0]?.city : undefined,
      verified: isAdminVerified(s.vendor),
    };
    if (categorized[type]) categorized[type].push(mapped);
  });
  return {
    Stay: categorized.stay,
    Taxi: categorized.travel,
    Adventure: categorized.activity,
    Meals: categorized.food,
  };
}

export interface DiscoveryParams {
  destinations?: string[];
  categories?: string[];
  travelers?: number;
  startDate?: string;
  endDate?: string;
}

// Maps backend vendor type or service category → frontend preference key used in VendorSelectionCard
export function vendorTypeToPreference(vendorType?: string, serviceName?: string): 'stay' | 'travel' | 'activity' | 'food' {
  if (serviceName) {
    const sName = serviceName.toLowerCase();
    if (sName.includes('walk') || sName.includes('trek') || sName.includes('tour') || sName.includes('guide') || sName.includes('safari') || sName.includes('rafting') || sName.includes('paragliding') || sName.includes('expedition') || sName.includes('trail')) {
      return 'activity';
    }
    if (sName.includes('taxi') || sName.includes('cab') || sName.includes('transfer') || sName.includes('ride') || sName.includes('bike rental')) {
      return 'travel';
    }
    if (sName.includes('breakfast') || sName.includes('dinner') || sName.includes('lunch') || sName.includes('meal') || sName.includes('tasting')) {
      return 'food';
    }
  }
  if (!vendorType) return 'stay';
  const t = vendorType.toLowerCase();
  if (t.includes('activity') || t.includes('activities') || t.includes('trek') || t.includes('guide') || t.includes('adventure') || t.includes('rafting') || t.includes('paragliding') || t.includes('walk') || t.includes('tour') || t.includes('experience')) return 'activity';
  if (t.includes('hotel') || t.includes('homestay') || t.includes('accommodation') || t.includes('stay') || t.includes('resort') || t.includes('villa') || t.includes('room')) return 'stay';
  if (t.includes('taxi') || t.includes('cab') || t.includes('transport') || t.includes('travel')) return 'travel';
  if (t.includes('food') || t.includes('restaurant') || t.includes('meal') || t.includes('cafe') || t.includes('culinary')) return 'food';
  return 'stay';
}

// Maps vendor category preference → backend service category filter string
const PREF_TO_BACKEND: Record<string, string> = {
  stay: 'Accommodation',
  travel: 'Transportation',
  activity: 'Activities',
  food: 'Food',
};

/**
 * Builds DiscoveryParams from a plan object — handles category mapping and
 * falling back to all categories when no preferences selected.
 */
export function buildDiscoveryParams(opts: {
  destinations: string[];
  servicePreferences: string[];
  guestCount: number;
  startDate?: string;
  endDate?: string;
}): DiscoveryParams {
  const { destinations, servicePreferences, guestCount, startDate, endDate } = opts;

  const categories =
    servicePreferences.length > 0
      ? servicePreferences
          .map((p) => PREF_TO_BACKEND[p])
          .filter(Boolean)
      : undefined; // undefined = all categories

  return {
    destinations,
    categories,
    travelers: guestCount,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
  };
}

/**
 * Intelligent Service Discovery
 * Matches user intent (where, when, who) with vendor capacities and priority rankings.
 */
export const discoverServices = async (params: DiscoveryParams) => {
  const searchParams = new URLSearchParams();
  
  if (params.destinations) {
    params.destinations.forEach(d => searchParams.append('destinations', d));
  }
  
  if (params.categories) {
    params.categories.forEach(c => searchParams.append('categories', c));
  }

  if (params.travelers && !isNaN(params.travelers)) {
    searchParams.append('travelers', params.travelers.toString());
  }
  if (params.startDate) searchParams.append('startDate', params.startDate);
  if (params.endDate) searchParams.append('endDate', params.endDate);

  return api.get(`/service/discover?${searchParams.toString()}`, { skipAuth: true });
};

export const getVendors = async () => {
  const raw = await api.get('/vendors', { skipAuth: true });
  return (raw as any)?.data ?? raw;
};

/**
 * The vendor the logged-in user created at onboarding, resolved server-side
 * (via their point-of-contact phone), or null if they never onboarded one.
 * Prefer this over the `vendorId` localStorage value where possible — that
 * value only ever gets written once, in the browser session onboarding
 * happened in, and is lost on a new device, a cleared cache, or even just a
 * different browser profile.
 */
export const getMyVendor = async () => {
  const raw = await api.get('/vendors/mine');
  // `data: null` is the valid "no vendor yet" response — `?? raw` would treat
  // that null as "missing" and fall back to the truthy envelope object,
  // making this never actually return null. Use `in` to unwrap correctly.
  return raw && typeof raw === 'object' && 'data' in raw ? (raw as any).data : raw;
};

export const getVendorById = async (id: string) => {
  // Track vendor click for popularity ranking
  sessionTracker.track('vendor_clicked', {
    entityType: 'vendor',
    entityId: id,
  });
  const raw = await api.get(`/vendors/${id}`, { skipAuth: true });
  return (raw as any)?.data ?? raw;
};

/** Every successful backend response is wrapped in `{ success, data, meta }` (see
 * backend/src/shared/interceptors/response/response.interceptor.ts) — unwrap here
 * once so every caller gets the Vendor record itself, not the envelope. */
export const createVendor = async (vendorData: any) => {
  const raw = await api.post('/vendors', vendorData);
  api.invalidateCache('/vendors');
  return (raw as any)?.data ?? raw;
};

export type OnboardPricingUnit = 'PER_ROOM_NIGHT' | 'PER_PERSON_NIGHT' | 'PER_VEHICLE_TRIP' | 'PER_VEHICLE_DAY' | 'PER_PERSON_ACTIVITY' | 'FIXED';

export interface OnboardFirstService {
  name: string;
  subcategoryId?: number;
  pricingUnit: OnboardPricingUnit;
  price: number;
  units?: number;
  /** Guests per room / seats / riders per bike / group size (1..60). */
  capacity?: number;
  address?: { city: string; latitude?: number; longitude?: number };
  imageUrls?: string[];
  /** R4-T13: required details for stays / taxis / bikes (utils/listingDetails.ts). */
  listingDetails?: Record<string, unknown>;
}

export interface VendorOnboardRequest {
  businessName: string;
  description: string;
  types: string[];
  contactFirstName: string;
  contactLastName?: string;
  contactEmail?: string;
  regions?: string[];
  agencyProfile?: Record<string, string>;
  documents?: Record<string, string>;
  payoutDetails?: Record<string, string>;
  firstService?: OnboardFirstService;
}

export interface VendorOnboardInput {
  businessName: string;
  description: string;
  type: string;
  contactFirstName: string;
  contactLastName?: string;
  regions?: string[];
  firstService?: {
    name: string;
    subcategoryId?: number;
    pricingUnit: OnboardPricingUnit;
    price: number;
    units?: number;
    capacity?: number;
    city?: string;
    latitude?: number;
    longitude?: number;
    imageUrl?: string;
    listingDetails?: Record<string, unknown>;
  };
}

/**
 * The one place the POST /vendors/onboard body is built. Payout details and
 * documents are deliberately not collected at onboarding; they are added later.
 */
export const buildVendorOnboardRequest = (input: VendorOnboardInput): VendorOnboardRequest => {
  const fs = input.firstService;
  const city = fs?.city?.trim();
  return {
    businessName: input.businessName.trim(),
    description: input.description.trim().slice(0, 500),
    types: [input.type],
    contactFirstName: input.contactFirstName.trim(),
    ...(input.contactLastName?.trim() ? { contactLastName: input.contactLastName.trim() } : {}),
    ...(input.regions && input.regions.length ? { regions: input.regions.slice(0, 4) } : {}),
    ...(fs
      ? {
          firstService: {
            name: fs.name.trim().slice(0, 120),
            ...(fs.subcategoryId && fs.subcategoryId > 0 ? { subcategoryId: fs.subcategoryId } : {}),
            pricingUnit: fs.pricingUnit,
            price: fs.price,
            ...(fs.units && fs.units >= 1 && fs.units <= 500 ? { units: Math.floor(fs.units) } : {}),
            ...(fs.capacity && fs.capacity >= 1 && fs.capacity <= 60 ? { capacity: Math.floor(fs.capacity) } : {}),
            ...(city
              ? {
                  address: {
                    city,
                    ...(typeof fs.latitude === 'number' ? { latitude: fs.latitude } : {}),
                    ...(typeof fs.longitude === 'number' ? { longitude: fs.longitude } : {}),
                  },
                }
              : {}),
            ...(fs.imageUrl ? { imageUrls: [fs.imageUrl] } : {}),
            ...(fs.listingDetails && Object.keys(fs.listingDetails).length ? { listingDetails: fs.listingDetails } : {}),
          },
        }
      : {}),
  };
};

export const createVendorApplication = async (application: VendorOnboardRequest) => {
  const raw = await api.post('/vendors/onboard', application);
  api.invalidateCache('/vendors');
  return (raw as any)?.data ?? raw;
};

export const updateVendor = async (id: string, vendorData: any) => {
  const raw = await api.put(`/vendors/${id}`, vendorData);
  api.invalidateCache('/vendors');
  api.invalidateCache(`/vendors/${id}`);
  return (raw as any)?.data ?? raw;
};

export const deleteVendor = async (id: string) => {
  const raw = await api.delete(`/vendors/${id}`);
  api.invalidateCache('/vendors');
  return (raw as any)?.data ?? raw;
};

/**
 * Admin/legacy operation. New vendor applicants use createVendorApplication
 * so vendor and verified point-of-contact records are committed atomically.
 */
export const createPointOfContact = async (data: { vendorId: string; firstName: string; lastName?: string; email?: string; phone: string }) => {
  const raw = await api.post('/point-of-contact', data);
  return (raw as any)?.data ?? raw;
};

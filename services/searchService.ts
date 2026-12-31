import apiClient from "@/lib/apiClient";

/** Mirrors backend `PublicServiceDto` (discovery.service.ts) — the sanitized,
 * no-private-contact-info shape returned by the real discovery search API. */
export interface DiscoveryService {
    id: number;
    slug: string;
    name: string;
    category: string;
    thumbnail: string;
    images: string[];
    shortDescription: string;
    description: string;
    /** Real inclusions, or the backend's own generic fallback when a service hasn't set any — never invented client-side. */
    inclusions: string[];
    exclusions: string[];
    /**
     * NOTE: as of this writing, the backend's discovery.service.ts fills
     * these in with its own generic default text whenever the vendor hasn't
     * set a real value (e.g. "Free cancellation up to 48 hours prior to
     * arrival date.") rather than returning null/empty — so this field
     * cannot always be trusted to mean "the vendor actually said this."
     * Frontend code should still just display whatever the API returns
     * (never invent a second, frontend-side default on top of it) — the
     * fabrication itself needs a backend fix, tracked separately.
     */
    cancellationPolicy: string;
    termsAndConditions: string;
    capacity: number;
    /** Stays only: most guests one booking can take (R2-NEW-2). */
    maxGuests?: number | null;
    /** R4-T13: the host's check-in/out, road access, amenities (or taxi/bike details); null when not given. */
    listingDetails?: import('@/utils/listingDetails').ListingDetails | null;
    isAvailable: boolean;
    serviceArea: string;
    vendor: {
        id: string;
        publicName: string;
        verified: boolean;
        /** Real vendor trustScore, or null if genuinely unrated — never invented. */
        rating: number | null;
    };
    location: {
        city: string;
        state: string;
        latitude: number | null;
        longitude: number | null;
    };
    distanceKm: number | null;
    pricing: {
        unitPrice: number;
        basePrice: number;
        currency: string;
        pricingLabel: string;
        /** Number of nights the quote covers — only meaningful for stay-type services. */
        nights?: number;
        /**
         * Unit the price is quoted in, derived server-side from the service's
         * own category tree. `night` only for the Accommodation subtree;
         * everything else is `service` and renders without a unit rather than
         * an invented one (PY-036).
         */
        priceUnit?: 'night' | 'service';
        /** The service's own unit: PER_ROOM_NIGHT, PER_PERSON_NIGHT, PER_VEHICLE_TRIP, PER_PERSON_ACTIVITY or FIXED. */
        pricingUnit?: string | null;
    };
}

export interface DiscoverySearchParams {
    q?: string;
    location?: string;
    category?: string;
    /** All services for one vendor — the vendor profile page's real data source (AUDIT-007). */
    vendorId?: string;
    dateFrom?: string;
    dateTo?: string;
    travelers?: number;
    minPrice?: number;
    maxPrice?: number;
    sort?: 'recommended' | 'nearest' | 'price_low' | 'price_high' | 'popularity';
    page?: number;
    limit?: number;
    sessionId?: string;
}

export interface DiscoverySearchResult {
    services: DiscoveryService[];
    total: number;
    page: number;
    totalPages: number;
}

/**
 * The real, public marketplace search — `GET /api/v1/discovery/services`.
 * Server-side location/category/price/geo filtering against real Address
 * records (not a client-side guess). Zero-result searches are automatically
 * logged server-side (feeds the admin Supply vs Demand board) whenever a
 * `sessionId` or `location` is passed — always pass `sessionId` so that
 * tracking fires.
 */
export async function searchDiscoveryServices(params: DiscoverySearchParams): Promise<DiscoverySearchResult> {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") {
            query.append(key, String(value));
        }
    });

    const raw: any = await apiClient.get(`/discovery/services?${query.toString()}`, { skipAuth: true });
    const envelope = raw && typeof raw === "object" && "data" in raw ? raw : { data: raw, meta: {} };

    return {
        services: Array.isArray(envelope.data) ? envelope.data : [],
        total: envelope.meta?.total ?? envelope.data?.length ?? 0,
        page: envelope.meta?.page ?? params.page ?? 1,
        totalPages: envelope.meta?.totalPages ?? 1,
    };
}


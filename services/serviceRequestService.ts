import { api } from '@/lib/apiClient';

/**
 * "Request a service we don't list yet": see local-connect-api
 * src/feature/service-request and docs/plans/2026-12-14-demand-capture-request-flow.md.
 */
export type RequestCategory = 'stay' | 'transport' | 'adventure' | 'culinary' | 'other';
export type RequestSource = 'explore_empty' | 'explore_footer' | 'destination_page' | 'builder' | 'service_page' | 'agent';
export type RequestStatus = 'new' | 'reviewing' | 'checking_vendors' | 'matched' | 'no_supply' | 'cancelled_by_traveler' | 'spam';

export interface CreateServiceRequestInput {
  category: RequestCategory;
  source: RequestSource;
  locationId?: number;
  locationText?: string;
  searchQuery?: string;
  startDate?: string;
  endDate?: string;
  flexibleDates?: boolean;
  guests: number;
  details?: Record<string, unknown>;
  notes?: string;
  contactPreference?: 'in_app' | 'call' | 'whatsapp';
  consentShareWithVendors: boolean;
  idempotencyKey?: string;
  /** Travel agents only, with source 'agent' (A5). A label, never contact details. */
  onBehalfOf?: { clientLabel: string };
}

const unwrap = (raw: any) => (raw && typeof raw === 'object' && 'data' in raw ? raw.data : raw);

export const createServiceRequest = async (input: CreateServiceRequestInput) =>
  unwrap(await api.post('/service-requests', input));

export const getMyServiceRequests = async (): Promise<any[]> => {
  const out = unwrap(await api.get('/service-requests/mine', { skipCache: true }));
  return Array.isArray(out) ? out : [];
};

export const cancelServiceRequest = async (id: number) =>
  unwrap(await api.patch(`/service-requests/${id}/cancel`, {}));

export const adminListServiceRequests = async (params: { status?: string; category?: string; page?: number } = {}) => {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v) qs.set(k, String(v)); });
  const out = unwrap(await api.get(`/service-requests/admin${qs.size ? `?${qs}` : ''}`, { skipCache: true }));
  return { data: Array.isArray(out?.data) ? out.data : [], total: out?.total ?? 0, pages: out?.pages ?? 0 };
};

export const adminUpdateServiceRequest = async (id: number, body: { status?: RequestStatus; adminNotes?: string; matchedServiceId?: number | null }) =>
  unwrap(await api.patch(`/service-requests/admin/${id}`, body));

export const adminDemandSummary = async (days = 30): Promise<any[]> => {
  const out = unwrap(await api.get(`/service-requests/admin/demand-summary?days=${days}`, { skipCache: true }));
  return Array.isArray(out) ? out : [];
};

export const getVendorOpenRequests = async (): Promise<{ cities: string[]; regions: string[]; data: any[] }> => {
  const out = unwrap(await api.get('/service-requests/vendor/open', { skipCache: true }));
  return {
    cities: Array.isArray(out?.cities) ? out.cities : [],
    regions: Array.isArray(out?.regions) ? out.regions : [],
    data: Array.isArray(out?.data) ? out.data : [],
  };
};

/** A5: requests this travel agent sent for clients, with the partner-reply count. */
export const getVendorSentRequests = async (): Promise<any[]> => {
  const out = unwrap(await api.get('/service-requests/vendor/sent', { skipCache: true }));
  return Array.isArray(out) ? out : [];
};

/** "I can serve this" may carry an optional price (whole rupees) and one line for the team (A3). */
export const answerServiceRequest = async (id: number, canServe: boolean, note?: string, price?: number | null) =>
  unwrap(await api.post(`/service-requests/${id}/vendor-answer`, { canServe, note, ...(canServe && price ? { price } : {}) }));

export const REQUEST_STATUS_LABEL: Record<RequestStatus, string> = {
  new: 'Received',
  reviewing: 'Under review',
  checking_vendors: 'Checking with local providers',
  matched: 'Option found',
  no_supply: 'No provider yet',
  cancelled_by_traveler: 'Withdrawn',
  spam: 'Closed',
};

export const REQUEST_STATUS_BADGE: Record<RequestStatus, string> = {
  new: 'bg-sky-100 text-sky-800',
  reviewing: 'bg-amber-100 text-amber-800',
  checking_vendors: 'bg-amber-100 text-amber-800',
  matched: 'bg-emerald-100 text-emerald-800',
  no_supply: 'bg-slate-100 text-slate-700',
  cancelled_by_traveler: 'bg-slate-100 text-slate-600',
  spam: 'bg-slate-100 text-slate-600',
};

export const REQUEST_CATEGORY_LABEL: Record<RequestCategory, string> = {
  stay: 'Stay',
  transport: 'Transport / taxi',
  adventure: 'Guide / adventure',
  culinary: 'Food',
  other: 'Something else',
};

/** Explore's category ids → request categories. */
export const exploreToRequestCategory = (c: string): RequestCategory =>
  c === 'stay' ? 'stay' : c === 'transport' ? 'transport' : c === 'trek' ? 'adventure' : c === 'restaurant' ? 'culinary' : 'other';

export const DRAFT_KEY = 'py_service_request_draft';
/** Trip-builder plan handed to /request ("Send this plan to Pahari Yatri"). */
export const PLAN_KEY = 'py_builder_plan';

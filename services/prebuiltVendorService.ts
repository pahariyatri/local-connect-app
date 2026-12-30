import { api } from '@/lib/apiClient';

/** Pre-built vendor profiles + claim links (local-connect-api src/feature/prebuilt-vendor). */
const unwrap = (raw: any) => (raw && typeof raw === 'object' && 'data' in raw ? raw.data : raw);

export type PrebuiltPage = { data: any[]; total: number; page: number; limit: number; pages: number };

export const adminListPrebuiltVendors = async (params: { page?: number; limit?: number; q?: string } = {}): Promise<PrebuiltPage> => {
  const qs = new URLSearchParams({ page: String(params.page ?? 1), limit: String(params.limit ?? 20) });
  if (params.q?.trim()) qs.set('q', params.q.trim());
  const out = unwrap(await api.get(`/admin/prebuilt-vendors?${qs.toString()}`, { skipCache: true }));
  const rows = Array.isArray(out?.data) ? out.data : Array.isArray(out) ? out : [];
  return { data: rows, total: Number(out?.total ?? rows.length), page: Number(out?.page ?? 1), limit: Number(out?.limit ?? 20), pages: Number(out?.pages ?? 1) };
};

export const adminCreateClaimLink = async (vendorId: string, phone: string): Promise<{ url: string; expiresInDays: number; phoneLast4: string }> =>
  unwrap(await api.post(`/admin/prebuilt-vendors/${vendorId}/claim-link`, { phone }));

export const getClaimInfo = async (token: string): Promise<{ businessName: string; services: string[]; phoneLast4: string; expiresAt: string }> =>
  unwrap(await api.get(`/vendor-claims/${encodeURIComponent(token)}`, { skipAuth: true, skipCache: true }));

export const claimVendorProfile = async (token: string): Promise<{ vendorId: string; businessName: string }> =>
  unwrap(await api.post(`/vendor-claims/${encodeURIComponent(token)}/claim`, {}));

/** First-time owner: set a PIN from the link (no OTP). The API binds the phone from the link, claims and signs in. */
export const setupPinFromClaimLink = async (token: string, pin: string, confirmPin: string): Promise<{ vendorId: string; businessName: string }> =>
  unwrap(await api.post(`/vendor-claims/${encodeURIComponent(token)}/setup`, { pin, confirmPin }, { skipAuth: true }));

export const submitServiceForReview = async (serviceId: number | string): Promise<{ serviceId: number; reviewStatus: string }> =>
  unwrap(await api.post(`/service/${serviceId}/submit-for-review`, {}));

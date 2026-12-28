import { api } from '@/lib/apiClient';

/** Pre-built vendor profiles + claim links (local-connect-api src/feature/prebuilt-vendor). */
const unwrap = (raw: any) => (raw && typeof raw === 'object' && 'data' in raw ? raw.data : raw);

export const adminListPrebuiltVendors = async (): Promise<any[]> => {
  const out = unwrap(await api.get('/admin/prebuilt-vendors', { skipCache: true }));
  return Array.isArray(out) ? out : [];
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

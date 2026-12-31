/**
 * Admin Service — dashboard, analytics, vendor management
 */
import { api } from '@/lib/apiClient';
import type { StuckRefundRow } from '@/lib/stuckRefunds';

// ═══════════════════ DASHBOARD ═══════════════════

export const getDashboard = async () => {
  const raw = await api.get('/admin/dashboard', { skipCache: true });
  return (raw as any)?.data ?? raw;
};

// ═══════════════════ BOOKINGS ═══════════════════

export const getAdminBookings = async (status?: string, page = 1, limit = 20) => {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (status) params.append('status', status);
  return api.get(`/admin/bookings?${params.toString()}`, { skipCache: true });
};

export const getAdminBookingDetail = async (bookingId: number) => {
  const raw = await api.get(`/admin/bookings/${bookingId}`, { skipCache: true });
  return (raw as any)?.data ?? raw;
};

/** The vendor confirmed by phone: accepts the pending item(s) on their behalf. */
export const confirmAdminBooking = async (bookingId: number, body: { itemId?: number; note?: string } = {}) => {
  const raw = await api.post(`/admin/bookings/${bookingId}/confirm`, body);
  return (raw as any)?.data ?? raw;
};

export const cancelAdminBooking = async (bookingId: number, reason?: string) => {
  const raw = await api.post(`/admin/bookings/${bookingId}/cancel`, reason ? { reason } : {});
  return (raw as any)?.data ?? raw;
};

export const retryAdminRefund = async (paymentId: number) => {
  const raw = await api.post(`/admin/payments/${paymentId}/retry-refund`, {});
  return (raw as any)?.data ?? raw;
};

/** Refunds needing an admin (failed, pending > olderThanHours, paid on a closed booking). Each row names its action. */
export const getStuckRefunds = async (olderThanHours = 24): Promise<{ olderThanHours: number; total: number; items: StuckRefundRow[] }> => {
  const raw = await api.get(`/admin/payments/stuck-refunds?olderThanHours=${olderThanHours}`, { skipCache: true });
  return (raw as any)?.data ?? raw;
};

/** POSTs a stuck-refund row's own action path (already checked by lib/stuckRefunds actionPath). */
export const postStuckRefundAction = async (path: string, body: Record<string, unknown> = {}) => {
  const raw = await api.post(path, body);
  return (raw as any)?.data ?? raw;
};

export type ManualBookingInput = {
  serviceRequestId?: number;
  serviceId: number;
  travellerPhone: string;
  travellerName?: string;
  travelDate: string;
  endDate?: string;
  quantity?: number;
  guestCount: number;
  note?: string;
  idempotencyKey?: string;
};

export const createManualBooking = async (body: ManualBookingInput): Promise<{ bookingId: number; status: string }> => {
  const raw = await api.post('/admin/bookings/manual', body);
  return (raw as any)?.data ?? raw;
};

// ═══════════════════ VENDORS ═══════════════════

export const getAdminVendors = async (page = 1, limit = 20) => {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  const raw = await api.get(`/admin/vendors?${params.toString()}`, { skipCache: true });
  return (raw as any)?.data ?? raw;
};

export const verifyVendor = async (vendorId: string) => {
  const raw = await api.patch(`/admin/vendor/${vendorId}/verify`);
  return (raw as any)?.data ?? raw;
};

export type VendorDetail = {
  id: string;
  businessName: string;
  description: string;
  types: string[];
  verificationStatus: string;
  verificationNotes: string | null;
  documents: { label: string; url: string | null }[];
  payout: { status: 'NOT_PROVIDED' } | { status: 'PROVIDED'; method: string | null; accountHolderName: string | null; accountNumberMasked: string | null; ifsc: string | null; upiIdMasked: string | null };
  contacts: { id: number; name: string; phoneMasked: string | null; email: string | null }[];
};

export const getVendorDetail = async (vendorId: string): Promise<VendorDetail> => {
  const raw = await api.get(`/admin/vendors/${vendorId}/detail`, { skipCache: true });
  return (raw as any)?.data ?? raw;
};

/** Rejects a pending (never-verified) vendor application — e.g. test/QA seed data, invalid application. */
export const rejectVendor = async (vendorId: string, reason?: string) => {
  const raw = await api.patch(`/admin/vendor/${vendorId}/reject`, reason ? { reason } : {});
  return (raw as any)?.data ?? raw;
};

/** Revokes a previously-verified vendor's verification — hides them from public discovery without deleting the record. */
export const suspendVendor = async (vendorId: string) => {
  const raw = await api.patch(`/admin/vendor/${vendorId}/suspend`);
  return (raw as any)?.data ?? raw;
};

// ═══════════════════ SERVICE APPROVALS ═══════════════════

export const getPendingServices = async () => {
  const raw = await api.get('/admin/services/pending', { skipCache: true });
  return (raw as any)?.data ?? raw;
};

export const approveService = async (serviceId: number) => {
  const raw = await api.patch(`/admin/services/${serviceId}/approve`);
  return (raw as any)?.data ?? raw;
};

export const rejectService = async (serviceId: number, reason?: string) => {
  const raw = await api.patch(`/admin/services/${serviceId}/reject`, reason ? { reason } : {});
  return (raw as any)?.data ?? raw;
};

/** Approves exactly the given pending services (never "all"). */
export const bulkApproveServices = async (ids: number[]) => {
  const raw = await api.patch('/admin/services/bulk-approve', { ids });
  return (raw as any)?.data ?? raw;
};


// ═══════════════════ REVENUE ═══════════════════

export const getRevenue = async (startDate?: string, endDate?: string) => {
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);
  return api.get(`/admin/revenue?${params.toString()}`, { skipCache: true });
};

// ═══════════════════ ANALYTICS ═══════════════════

export const getConversionFunnel = async (startDate?: string, endDate?: string) => {
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);
  return api.get(`/sessions/analytics/funnel?${params.toString()}`, { skipCache: true });
};

export const getPopularDestinations = async (limit = 10) => {
  return api.get(`/sessions/analytics/destinations?limit=${limit}`, { skipCache: true });
};

export const getPopularVendors = async (limit = 10) => {
  return api.get(`/sessions/analytics/vendors?limit=${limit}`, { skipCache: true });
};

export const getTrafficSources = async (startDate?: string, endDate?: string) => {
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);
  return api.get(`/sessions/analytics/traffic?${params.toString()}`, { skipCache: true });
};

export const getDeviceBreakdown = async (startDate?: string, endDate?: string) => {
  const params = new URLSearchParams();
  if (startDate) params.append('startDate', startDate);
  if (endDate) params.append('endDate', endDate);
  return api.get(`/sessions/analytics/devices?${params.toString()}`, { skipCache: true });
};

export const getAbandonedBookings = async (hoursAgo = 24) => {
  return api.get(`/sessions/analytics/abandoned?hoursAgo=${hoursAgo}`, { skipCache: true });
};

export const getVendorAnalytics = async () => {
  return api.get('/admin/vendor-analytics', { skipCache: true });
};

export const getZeroResultSearches = async (limit = 20) => {
  return api.get(`/sessions/analytics/zero-results?limit=${limit}`, { skipCache: true });
};

export const getSupplyDemandReport = async () => {
  return api.get('/sessions/analytics/supply-demand', { skipCache: true });
};

export const getVendorsPerformanceReport = async () => {
  return api.get('/sessions/analytics/vendor-performance', { skipCache: true });
};

export const getReferralReport = async () => {
  return api.get('/sessions/analytics/referrals', { skipCache: true });
};

export const createCampaign = async (data: any) => {
  return api.post('/sessions/campaigns', data);
};

export const getCampaigns = async () => {
  return api.get('/sessions/campaigns', { skipCache: true });
};

export const getCampaignRoiReport = async () => {
  return api.get('/sessions/campaigns/roi', { skipCache: true });
};

import { shareRatesBody } from "@/lib/shareRatesBody";
import { api } from '@/lib/apiClient';

/** Partner network (local-connect-api src/feature/vendor/partnership). Agents are vendors with type "agency". */
const unwrap = (raw: any) => (raw && typeof raw === 'object' && 'data' in raw ? raw.data : raw);

export const REGIONS = [
  { id: 'parvati', label: 'Parvati Valley' },
  { id: 'kasauli_solan', label: 'Kasauli & Solan' },
  { id: 'shimla', label: 'Shimla' },
  { id: 'manali_kullu', label: 'Manali & Kullu' },
] as const;

export const TYPE_LABEL: Record<string, string> = {
  hotel: 'Stay',
  restaurant: 'Food',
  transport: 'Transport',
  adventure: 'Guide / adventure',
  agency: 'Trips / agent',
};

export type PartnerVendor = {
  id: string;
  businessName: string;
  description: string;
  types: string[];
  regions: string[];
  agencyProfile: Record<string, string> | null;
  isVerified: boolean;
};

export type Partnership = {
  id: number;
  direction: 'sent' | 'received';
  status: 'Pending' | 'Active' | 'Inactive' | 'Terminated';
  relation: string;
  note: string | null;
  iShareRates: boolean;
  theyShareRates: boolean;
  /** When each side agreed to give the other its partner (B2B) price; null = off. */
  iAgreedAt?: string | null;
  theyAgreedAt?: string | null;
  myRateNote: string | null;
  theirRateNote: string | null;
  rateUpdatedAt: string | null;
  createdAt: string;
  startDate: string | null;
  endDate: string | null;
  partner: PartnerVendor;
};

export type DirectoryRow = { vendor: PartnerVendor; link: { id: number; status: string; direction: 'sent' | 'received' } | null };

export const regionLabel = (id: string) => REGIONS.find((r) => r.id === id)?.label ?? id;

export const getPartnerDirectory = async (q: { region?: string; type?: string; q?: string }): Promise<DirectoryRow[]> => {
  const p = new URLSearchParams();
  Object.entries(q).forEach(([k, v]) => v && p.set(k, v));
  const out = unwrap(await api.get(`/partnership/directory${p.toString() ? `?${p}` : ''}`, { skipCache: true }));
  return Array.isArray(out) ? out : [];
};

export const getMyPartnerships = async (): Promise<Partnership[]> => {
  const out = unwrap(await api.get('/partnership/mine', { skipCache: true }));
  return Array.isArray(out) ? out : [];
};

export const requestPartnership = async (partnerId: string, note?: string): Promise<Partnership> =>
  unwrap(await api.post('/partnership', { partnerId, ...(note ? { note } : {}) }));

export const respondPartnership = async (id: number, accept: boolean): Promise<Partnership> =>
  unwrap(await api.patch(`/partnership/${id}/respond`, { accept }));

/** Turning sharing ON needs the explicit agreement (the "I agree" line); the API rejects it otherwise. */
export const sharePartnerRates = async (id: number, share: boolean, agreed = false): Promise<Partnership> =>
  unwrap(await api.patch(`/partnership/${id}/share-rates`, shareRatesBody(share, agreed)));

export const endPartnership = async (id: number): Promise<Partnership> =>
  unwrap(await api.patch(`/partnership/${id}/end`, {}));

export const setMyRateNote = async (id: number, note: string): Promise<Partnership> =>
  unwrap(await api.patch(`/partnership/${id}/rate`, { note }));

export type PartnerServiceDay = { date: string; total: number; booked: number; remaining: number; isOpen: boolean };
export type PartnerServiceAvailability = {
  serviceId: number;
  name: string;
  pricingUnit: string;
  inventory: { units: number | null; label: string };
  /** Lowest public price (null if none). */
  publicPrice?: number | null;
  /** Their partner price for me: present only when they gave me their B2B price. */
  partnerPrice?: number | null;
  days: PartnerServiceDay[];
};

export const getPartnerAvailability = async (id: number, from: string, to: string): Promise<PartnerServiceAvailability[]> => {
  const out = unwrap(await api.get(`/partnership/${id}/availability?from=${from}&to=${to}`, { skipCache: true }));
  return Array.isArray(out?.services) ? out.services : [];
};

export type PartnerBookingRequest = {
  serviceId: number;
  travelDate: string;
  endDate?: string;
  quantity?: number;
  guestCount: number;
  note?: string;
  idempotencyKey?: string;
};

export const sendPartnerBookingRequest = async (id: number, body: PartnerBookingRequest): Promise<{ bookingId: number; status: string }> =>
  unwrap(await api.post(`/partnership/${id}/booking-request`, body));

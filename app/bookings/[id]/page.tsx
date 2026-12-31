"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/apiClient";
import {
  cancelBooking,
  respondToBookingItem as _respondToBookingItem,
  replaceBookingItem,
  removeBookingItem,
  getBookingVendorContacts,
} from "@/services/bookingService";
import { getPaymentStatus, type PaymentStatusView } from "@/services/paymentService";
import { discoverServices, buildDiscoveryParams, mapServicesToVendors, EMPTY_VENDORS } from "@/services/vendorService";
import DiscoveryDrawer from "../../components/molecules/DiscoveryDrawer";
import SupportContact from "../../components/molecules/SupportContact";
import { closeReasonOf, expiredBookingMessage } from "@/lib/status-labels";
import PriceSplit from "../../components/molecules/PriceSplit";
import { formatINRWithSymbol, guestCountLabel } from "@/utils/price";
import { tripStatusLabel, UNPAID_STATUSES } from "@/utils/travelerTrips";
import { formatShort } from "../../components/molecules/StayCalendar";
import { nightsBetween } from "@/lib/tripDates";
import { recallPinTicket } from "@/lib/authPhone";
import type { Vendor } from "../../results/components/VendorSelectionCard";

type BookingStatus =
  | 'CREATED' | 'REPLACEMENT_REQUIRED' | 'VENDOR_REJECTED' | 'VENDOR_ACCEPTED'
  | 'PAYMENT_PENDING' | 'PAYMENT_FAILED' | 'CONFIRMED' | 'TRAVEL_IN_PROGRESS'
  | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | 'REFUNDED' | 'ABANDONED' | 'UNKNOWN';

type ItemStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'REPLACED' | 'REMOVED';

interface BookingItemData {
  pickupDetails?: string | null;
  completedAt?: string | null;
  id: number;
  day: number;
  category: string;
  vendorPrice: number;
  status: ItemStatus;
  rejectionReason: string | null;
  service?: { id: number; name: string; pricingUnit?: string };
  quantity?: number;
  vendor?: { id: string; businessName: string };
}

interface BookingData {
  id: number;
  status: BookingStatus;
  totalAmount: number;
  reservationFeeAmount: number | null;
  currency: string;
  travelDate: string;
  guestCount?: number;
  metadata?: { endDate?: string | null; quantity?: number; closeReason?: string } | null;
  payments?: { status?: string | null }[];
  package?: { name?: string; destinations?: string[] };
  tripSnapshot?: { destinations?: string[] };
  items?: BookingItemData[];
  createdAt: string;
  source?: string;
}

// PAYMENT-FIRST MODEL (2026-09, see DECISION_LOG.md): a traveler pays the
// reservation fee immediately after requesting a booking, without waiting on
// any local partner response — so CREATED here means "payment not completed
// yet" (never attempted, or abandoned), not "waiting on partners".
const STATUS_LABELS: Record<BookingStatus, string> = {
  CREATED: 'Complete your payment',
  REPLACEMENT_REQUIRED: 'Action needed',
  VENDOR_REJECTED: 'Request declined',
  VENDOR_ACCEPTED: 'Ready to reserve!',
  PAYMENT_PENDING: 'Processing your payment...',
  PAYMENT_FAILED: 'Payment failed',
  CONFIRMED: 'Payment received ✓',
  TRAVEL_IN_PROGRESS: 'Trip in progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
  REFUNDED: 'Refunded',
  ABANDONED: 'Expired',
  UNKNOWN: 'Loading...',
};

const STATUS_COLORS: Record<BookingStatus, string> = {
  CREATED: 'text-amber-600 bg-amber-50 border-amber-100',
  REPLACEMENT_REQUIRED: 'text-orange-600 bg-orange-50 border-orange-100',
  VENDOR_REJECTED: 'text-red-600 bg-red-50 border-red-100',
  VENDOR_ACCEPTED: 'text-emerald-700 bg-emerald-50 border-emerald-100',
  PAYMENT_PENDING: 'text-blue-600 bg-blue-50 border-blue-100',
  PAYMENT_FAILED: 'text-red-600 bg-red-50 border-red-100',
  CONFIRMED: 'text-emerald-700 bg-emerald-50 border-emerald-100',
  TRAVEL_IN_PROGRESS: 'text-indigo-600 bg-indigo-50 border-indigo-100',
  COMPLETED: 'text-slate-500 bg-slate-50 border-slate-100',
  CANCELLED: 'text-red-600 bg-red-50 border-red-100',
  EXPIRED: 'text-slate-500 bg-slate-50 border-slate-100',
  REFUNDED: 'text-slate-500 bg-slate-50 border-slate-100',
  ABANDONED: 'text-slate-500 bg-slate-50 border-slate-100',
  UNKNOWN: 'text-slate-400 bg-slate-50 border-slate-100',
};

const ITEM_STATUS_STYLE: Record<ItemStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-600',
  ACCEPTED: 'bg-emerald-50 text-emerald-600',
  REJECTED: 'bg-red-50 text-red-500',
  REPLACED: 'bg-slate-100 text-slate-400',
  REMOVED: 'bg-slate-100 text-slate-400',
};

const CONTACTS_UNLOCKED: BookingStatus[] = ['CONFIRMED', 'TRAVEL_IN_PROGRESS', 'COMPLETED'];
const IN_FLIGHT: BookingStatus[] = ['CREATED', 'REPLACEMENT_REQUIRED', 'VENDOR_ACCEPTED', 'PAYMENT_PENDING'];

export default function BookingDetailPage() {
  const { id } = useParams() as { id: string };
  const router = useRouter();
  const { user } = useAuth();

  const [booking, setBooking] = useState<BookingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [contacts, setContacts] = useState<any[] | null>(null);
  const [busyItemId, setBusyItemId] = useState<number | null>(null);
  // T7: traveller can cancel an unpaid request (nothing charged). Two taps: ask, then confirm.
  const [cancelStep, setCancelStep] = useState<'idle' | 'confirm' | 'busy'>('idle');
  const [cancelError, setCancelError] = useState<string | null>(null);
  // T3: PIN offered AFTER the request is sent (signed in with a code on the booking page).
  const [pinTicket, setPinTicket] = useState<string | null>(null);
  useEffect(() => { setPinTicket(user?.id ? recallPinTicket(user.id) : null); }, [user?.id]);
  const [replaceDrawer, setReplaceDrawer] = useState<{ item: BookingItemData | null; vendors: Vendor[]; loading: boolean }>({ item: null, vendors: [], loading: false });

  // Server-side payment view (GET /payments/status) — the only source for what
  // a PAYMENT_PENDING / PAYMENT_FAILED booking should show. `null` while
  // unknown; `payCheckFailed` when the status call itself failed.
  const [pay, setPay] = useState<PaymentStatusView | null>(null);
  const [payChecking, setPayChecking] = useState(false);
  const [payCheckFailed, setPayCheckFailed] = useState(false);

  const fetchBooking = useCallback(async () => {
    try {
      const resp = await api.get(`/booking/${id}`, { skipCache: true });
      const data: BookingData = (resp as any)?.data || resp;
      setBooking(data);
      setError('');
      return data.status;
    } catch (err: any) {
      setError(err?.message || 'Could not load booking details.');
      return 'UNKNOWN' as BookingStatus;
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { fetchBooking(); }, [fetchBooking]);

  const bookingStatus = booking?.status;

  // refresh=true asks the backend to check with Razorpay first, so a payment
  // whose browser response was lost becomes PAID here on re-entry.
  const checkPayment = useCallback(async (refresh: boolean) => {
    setPayChecking(true);
    try {
      const view = await getPaymentStatus(id, refresh);
      setPay(view);
      setPayCheckFailed(false);
      if (view.bookingStatus !== bookingStatus) await fetchBooking();
    } catch {
      setPayCheckFailed(true);
    } finally {
      setPayChecking(false);
    }
  }, [id, bookingStatus, fetchBooking]);

  const paymentOpen = bookingStatus === 'PAYMENT_PENDING' || bookingStatus === 'PAYMENT_FAILED';
  useEffect(() => {
    if (paymentOpen) checkPayment(true);
    // Only on entering a payment-open status, not on every checkPayment identity change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentOpen, id]);

  // Poll while in-flight — vendor responses or payment capture happen asynchronously.
  // pollAttempts is a ref (not state) so the cap survives across IN_FLIGHT status
  // transitions (e.g. CREATED -> VENDOR_ACCEPTED -> PAYMENT_PENDING): each status
  // change re-runs this effect, and a local/state counter would reset to 0 every
  // time, letting a booking that keeps changing status poll indefinitely instead
  // of stopping after 10 attempts total.
  const pollAttempts = useRef(0);
  useEffect(() => {
    pollAttempts.current = 0;
  }, [id]);

  useEffect(() => {
    if (!bookingStatus || !IN_FLIGHT.includes(bookingStatus as BookingStatus)) return;
    if (pollAttempts.current >= 10) return;

    const interval = setInterval(async () => {
      pollAttempts.current += 1;
      if (pollAttempts.current > 10) {
        clearInterval(interval);
        return;
      }
      const s = await fetchBooking();
      if (s === 'PAYMENT_PENDING') await checkPayment(false);
    }, 6000);

    return () => clearInterval(interval);
  }, [bookingStatus, fetchBooking, checkPayment, id]);

  // Load vendor contacts once unlocked.
  useEffect(() => {
    if (!booking || !CONTACTS_UNLOCKED.includes(booking.status)) return;
    let cancelled = false;
    getBookingVendorContacts(booking.id)
      .then((res) => { if (!cancelled) setContacts(res.items || []); })
      .catch(() => { /* non-fatal — page still works without contacts */ });
    return () => { cancelled = true; };
  }, [booking?.status, booking?.id]);

  const respond = async (itemId: number, decision: 'accept' | 'reject') => {
    setBusyItemId(itemId);
    try {
      await _respondToBookingItem(itemId, decision);
      await fetchBooking();
    } finally {
      setBusyItemId(null);
    }
  };

  const openReplaceDrawer = async (item: BookingItemData) => {
    setReplaceDrawer({ item, vendors: [], loading: true });
    try {
      const destinations = booking?.tripSnapshot?.destinations || booking?.package?.destinations || [];
      const params = buildDiscoveryParams({ destinations, servicePreferences: [], guestCount: 2 });
      const response: any = await discoverServices(params);
      const services = response?.data ?? response?.services ?? [];
      const byBucket = services.length > 0 ? mapServicesToVendors(services) : EMPTY_VENDORS;
      const options = (byBucket[item.category] || []).filter((v) => v.id !== String(item.service?.id));
      setReplaceDrawer({ item, vendors: options, loading: false });
    } catch {
      setReplaceDrawer({ item, vendors: [], loading: false });
    }
  };

  const handleReplaceSelect = async (serviceId: string) => {
    const item = replaceDrawer.item;
    if (!item || !booking) return;
    setReplaceDrawer({ item: null, vendors: [], loading: false });
    setBusyItemId(item.id);
    try {
      await replaceBookingItem(booking.id, item.id, parseInt(serviceId, 10));
      await fetchBooking();
    } finally {
      setBusyItemId(null);
    }
  };

  const handleRemoveItem = async (item: BookingItemData) => {
    if (!booking) return;
    setBusyItemId(item.id);
    try {
      await removeBookingItem(booking.id, item.id);
      await fetchBooking();
    } finally {
      setBusyItemId(null);
    }
  };

  // PAYMENT-FIRST MODEL (2026-09): payment is available immediately — this
  // no longer waits on VENDOR_ACCEPTED. Routes to /checkout, the actual
  // payment page (bookings/[id]/payment is a legacy fallback, unused by any
  // current flow).
  const handlePayNow = () => {
    if (!booking) return;
    router.push(`/checkout?bookingId=${id}`);
  };

  const status = (booking?.status || 'UNKNOWN') as BookingStatus;
  // VENDOR_ACCEPTED is the legacy manual-approval path's own payable state;
  // CREATED/PAYMENT_FAILED are the normal payment-first payable states.
  // PAYMENT_PENDING is payable again when the server says the last attempt was
  // cancelled / failed / never completed (never while one is VERIFYING).
  const payDisplay = status === 'PAYMENT_PENDING'
    ? (pay?.displayState ?? (payCheckFailed ? 'VERIFYING' : null))
    : null;
  // Partner-channel bookings are settled directly between traveller and partner:
  // no platform payment step, so no pay CTA / payment copy.
  const isPartner = booking?.source === 'PARTNER';
  const isPayable = !isPartner && (['CREATED', 'PAYMENT_FAILED', 'VENDOR_ACCEPTED'].includes(status)
    || (status === 'PAYMENT_PENDING' && !!pay?.retryable));
  const isVerifying = payDisplay === 'VERIFYING';
  const pendingLabel =
    payDisplay === 'CANCELLED' ? 'Payment cancelled'
    : payDisplay === 'FAILED' ? 'Payment failed'
    : payDisplay === 'VERIFYING' ? 'Payment verification in progress'
    : payDisplay === 'AWAITING_PAYMENT' || payDisplay === 'NOT_STARTED' || payDisplay === 'EXPIRED' ? 'Complete your payment'
    : 'Checking payment status...';
  const isReserved = CONTACTS_UNLOCKED.includes(status);
  const isDeadEnd = ['CANCELLED', 'EXPIRED', 'VENDOR_REJECTED', 'ABANDONED'].includes(status);
  const activeItems = (booking?.items || []).filter((i) => i.status !== 'REPLACED' && i.status !== 'REMOVED');
  // Payment-first: CONFIRMED means the fee is paid, not that the host has accepted yet.
  const waitingForHost = status === 'CONFIRMED' && activeItems.some((i) => i.status === 'PENDING');
  const partnerDeclined = isPartner && activeItems.some((i) => i.status === 'REJECTED');
  const partnerAccepted = isPartner && activeItems.length > 0 && activeItems.every((i) => i.status === 'ACCEPTED');
  // T7: ONE status for the whole booking, the same words as My Trips.
  const today = (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const headline = status === 'UNKNOWN' ? STATUS_LABELS.UNKNOWN
    : status === 'PAYMENT_PENDING' && payDisplay !== 'AWAITING_PAYMENT' && payDisplay !== 'NOT_STARTED' && payDisplay !== 'EXPIRED' ? pendingLabel
    : booking ? tripStatusLabel(booking, today) : STATUS_LABELS[status];
  const isUnpaid = !isPartner && UNPAID_STATUSES.includes(status);
  const hostAcceptedUnpaid = isUnpaid && activeItems.length > 0 && activeItems.every((i) => i.status === 'ACCEPTED');
  // Unpaid requests can be cancelled by the traveller: nothing has been charged.
  // Never while a payment is being verified (money may have moved).
  const canCancel = isUnpaid && (status !== 'PAYMENT_PENDING' || !!pay?.retryable);
  // Dates and party, from the booking itself.
  const endDate = typeof booking?.metadata?.endDate === 'string' ? booking.metadata.endDate.slice(0, 10) : '';
  const startDate = typeof booking?.travelDate === 'string' ? booking.travelDate.slice(0, 10) : '';
  const nights = nightsBetween(startDate, endDate);
  const unitOf = activeItems[0]?.service?.pricingUnit;
  const datesLine = startDate
    ? `${formatShort(startDate)}${endDate && nights && nights > 0 ? ` – ${formatShort(endDate)} · ${nights} ${unitOf === 'PER_VEHICLE_DAY' ? (nights === 1 ? 'day' : 'days') : (nights === 1 ? 'night' : 'nights')}` : ''}`
    : '';
  const partyLine = booking?.guestCount ? guestCountLabel({ pricingUnit: unitOf }, Number(booking.guestCount), booking?.metadata?.quantity ?? activeItems[0]?.quantity) : '';

  const handleCancel = async () => {
    if (cancelStep === 'idle') { setCancelStep('confirm'); setCancelError(null); return; }
    setCancelStep('busy');
    try {
      await cancelBooking(String(id));
      await fetchBooking();
      setCancelStep('idle');
    } catch (err: any) {
      setCancelError(err?.message || 'Could not cancel. Please try again.');
      setCancelStep('confirm');
    }
  };
  const rejectedItems = activeItems.filter((i) => i.status === 'REJECTED');
  const vendorPayTotal = Number(booking?.totalAmount || 0);
  const feeAmount = booking?.reservationFeeAmount != null ? Number(booking.reservationFeeAmount) : null;
  // Fee captured: CONFIRMED onwards (REFUNDED shows its own status).
  const feePaid = ['CONFIRMED', 'TRAVEL_IN_PROGRESS', 'COMPLETED'].includes(status);
  // Closed (expired / abandoned / declined / cancelled) or an unpaid request whose
  // trip date has passed: never offer a payment (server-side sweep: see report).
  const datePassed = !!startDate && (endDate || startDate) < today && isUnpaid;
  const isClosed = isDeadEnd || status === 'REFUNDED' || datePassed;

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-white px-6 pt-6 sm:pt-10 pb-32">
      <div className="w-full max-w-lg mx-auto">

        {/* Header */}
        <div className="mb-6">
          <p className="text-xs font-medium text-slate-400">Booking YATRI-{id}</p>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1" data-testid="booking-status">{headline}</h1>
          {(datesLine || partyLine) && (
            <p className="text-sm text-slate-600 mt-1" data-testid="booking-dates">
              {[datesLine, partyLine].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>

        {/* Status banner */}
        <div className={`mb-6 p-4 rounded-2xl border flex items-center gap-3 ${STATUS_COLORS[status]}`}>
          {IN_FLIGHT.includes(status) && !(isUnpaid && status !== 'PAYMENT_PENDING') && (status !== 'PAYMENT_PENDING' || isVerifying || payDisplay === null) && (
            <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin flex-shrink-0" />
          )}
          <div>
            <p className="text-xs font-medium">
              {isPartner && !isDeadEnd && status !== 'COMPLETED' && (
                partnerDeclined ? 'Partner request – settled directly with your partner. Your partner declined this request.'
                : partnerAccepted ? 'Partner request – settled directly with your partner. Your partner accepted.'
                : 'Partner request – settled directly with your partner. Waiting for your partner to accept or decline.'
              )}
              {!isPartner && datePassed && 'The trip date has passed, so this request can no longer be paid. Nothing has been charged.'}
              {!isPartner && !isClosed && status === 'CREATED' && !hostAcceptedUnpaid && "Pay the reservation fee to confirm your booking. Your host has been sent the request."}
              {!isPartner && !isClosed && (status === 'CREATED' || status === 'VENDOR_ACCEPTED') && hostAcceptedUnpaid && "Host accepted. Pay the reservation fee to confirm."}
              {!isPartner && status === 'PAYMENT_FAILED' && "Your payment didn't go through. No charge was made — try again below."}
              {status === 'REPLACEMENT_REQUIRED' && 'One or more partners couldn\'t confirm — pick a replacement below to continue.'}
              {!isPartner && !isClosed && status === 'VENDOR_ACCEPTED' && !hostAcceptedUnpaid && 'Your host accepted. Pay the reservation fee to confirm.'}
              {!isPartner && status === 'PAYMENT_PENDING' && payDisplay === 'CANCELLED' && 'Payment cancelled. Your booking has not been charged.'}
              {!isPartner && status === 'PAYMENT_PENDING' && payDisplay === 'FAILED' && "Your payment didn't go through. No charge was made — try again below."}
              {!isPartner && status === 'PAYMENT_PENDING' && (payDisplay === 'AWAITING_PAYMENT' || payDisplay === 'NOT_STARTED' || payDisplay === 'EXPIRED') && "Your payment hasn't been completed yet — no charge was made."}
              {!isPartner && status === 'PAYMENT_PENDING' && isVerifying && "We're confirming your payment with Razorpay. Please don't pay again — if money left your account, this booking will update automatically."}
              {!isPartner && status === 'PAYMENT_PENDING' && payDisplay === null && 'Checking with Razorpay...'}
              {!isPartner && waitingForHost && "Your reservation fee is paid. The host has not accepted yet — if they decline, the fee is refunded."}
              {!isPartner && status === 'CONFIRMED' && !waitingForHost && "Payment completed — we're handling the confirmations for you. Local partner contacts appear below as they confirm."}
              {status === 'VENDOR_REJECTED' && 'This booking could not be confirmed by local partners.'}
              {status === 'EXPIRED' && expiredBookingMessage(booking ? closeReasonOf(booking) : null)}
              {status === 'CANCELLED' && 'This booking was cancelled.'}
            </p>
          </div>
        </div>

        {/* No self-service cancel action yet — the API supports it
            (POST /booking/:id/cancel) but there's no UI for it. Until that's
            built, point people at support/policy rather than promising
            something that isn't there or an instant refund timeline we don't
            control (Razorpay processes refunds on their own schedule). */}
        {isReserved && (
          <p className="mb-6 text-xs text-slate-400 font-medium text-center">
            Need to cancel?{" "}
            <Link href={`/terms-conditions`} className="text-emerald-600 font-bold hover:text-emerald-700">
              See the cancellation &amp; refund terms
            </Link>
            {" "}or use the support link below — refunds are reviewed, not instant.
          </p>
        )}

        {error && (
          <div className="mb-4 p-4 bg-red-50 rounded-2xl border border-red-100">
            <p className="text-red-700 text-sm font-semibold">{error}</p>
            <button onClick={fetchBooking} className="mt-2 text-xs font-semibold text-red-600 underline">Retry</button>
          </div>
        )}

        {/* Day-wise items */}
        {activeItems.length > 0 && (
          <section className="mb-6">
            <h2 className="text-xs font-semibold text-slate-400 mb-3 px-1">Trip services</h2>
            <div className="space-y-3">
              {activeItems.map((item) => (
                <div key={item.id} className="p-4 rounded-2xl border border-slate-100 bg-white shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-400">Day {item.day} · {item.category}</p>
                      <p className="text-sm font-semibold text-slate-900 mt-0.5 truncate">{item.service?.name || 'Service'}</p>
                      <p className="text-xs text-slate-400 font-medium mt-0.5">{item.vendor?.businessName}</p>
                      {item.pickupDetails && (
                        <p className="text-xs text-slate-700 mt-1.5" data-testid="booking-item-pickup"><span className="font-semibold">Pickup:</span> {item.pickupDetails}</p>
                      )}
                      {item.completedAt && (
                        <p className="text-xs font-semibold text-emerald-700 mt-1" data-testid="booking-item-completed">✓ Completed</p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-slate-900">{formatINRWithSymbol(item.vendorPrice)}</p>
                      {/* T7: while the fee is unpaid the booking has ONE status (Payment due);
                          the item only shows the host's answer once there is one. */}
                      {!((isUnpaid || isClosed) && item.status === 'PENDING') && (
                        <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${ITEM_STATUS_STYLE[item.status]}`}>
                          {item.status === 'PENDING' ? '⏳ Waiting for host' : item.status === 'ACCEPTED' ? (isUnpaid ? '✓ Host accepted' : '✓ Confirmed') : '✕ Declined'}
                        </span>
                      )}
                    </div>
                  </div>
                  {item.status === 'REJECTED' && (
                    <div className="mt-3 pt-3 border-t border-slate-50">
                      {item.rejectionReason && (
                        <p className="text-xs text-slate-500 font-medium mb-2">"{item.rejectionReason}"</p>
                      )}
                      <div className="flex gap-2">
                        <button
                          onClick={() => openReplaceDrawer(item)}
                          disabled={busyItemId === item.id}
                          className="flex-1 h-10 rounded-xl bg-slate-900 text-white text-xs font-semibold disabled:opacity-50"
                        >
                          Pick replacement
                        </button>
                        <button
                          onClick={() => handleRemoveItem(item)}
                          disabled={busyItemId === item.id}
                          className="h-10 px-4 rounded-xl bg-slate-50 text-slate-500 text-xs font-semibold disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* T2: one Total, then the fee (paid online) and the amount paid to the host — never implies the full trip is already paid */}
        {!isPartner && (vendorPayTotal > 0 || feeAmount != null) && (
          <PriceSplit
            className="mb-6"
            serviceTotal={vendorPayTotal}
            fee={feeAmount}
            feePaid={feePaid}
            // Closed bookings: amounts for reference only — no "Pay now" wording.
            nowLabel={isClosed ? "Reservation fee" : undefined}
            hostLabel={isClosed ? "Host's price" : new Set(activeItems.map((i) => i.vendor?.id).filter(Boolean)).size > 1 ? "Pay local partners directly" : "Pay your host directly"}
            note={isClosed ? "This booking is closed. Nothing more is due." : "The reservation fee is paid online and is refunded in full if the host declines. The rest is paid directly to your host."}
          />
        )}

        {/* Payment verification in progress — never an endless spinner: a
            status check the traveler can repeat, plus support. */}
        {!isPartner && status === 'PAYMENT_PENDING' && isVerifying && (
          <div className="mb-6 space-y-2">
            <button
              onClick={() => checkPayment(true)}
              disabled={payChecking}
              className="w-full h-14 font-semibold text-base rounded-2xl border border-blue-200 bg-blue-50 text-blue-700 active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {payChecking && <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />}
              <span>{payChecking ? 'Checking...' : 'Check payment status'}</span>
            </button>
            {payCheckFailed && (
              <p className="text-center text-xs text-red-600 font-medium">Couldn't reach the server. Check your connection and try again.</p>
            )}
          </div>
        )}

        {/* Pay CTA — payment-first: available immediately (CREATED),
            retryable after a failed attempt (PAYMENT_FAILED), or the legacy
            manual-approval path's own payable state (VENDOR_ACCEPTED). */}
        {isPayable && !isClosed && (
          <div className="mb-6 space-y-2">
            <button
              onClick={handlePayNow}
              disabled={busyItemId !== null}
              className="w-full h-14 font-semibold text-base rounded-2xl shadow-lg active:scale-[0.98] transition-all flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/25 disabled:opacity-50"
            >
              <span>
                {status === 'PAYMENT_FAILED' || payDisplay === 'FAILED'
                  ? 'Try payment again'
                  : payDisplay === 'CANCELLED'
                    ? 'Pay again'
                    : feeAmount != null
                    ? `Pay ${formatINRWithSymbol(feeAmount)} reservation fee`
                    : 'Pay reservation fee'}
              </span>
            </button>
            <p className="text-center text-xs text-slate-400 font-medium">
              Your host has the request. You don&apos;t need to wait for them to pay.
            </p>
          </div>
        )}

        {/* T7: cancel an unpaid request — nothing has been charged. Paid
            bookings keep the terms link above (refund rules: founder D3). */}
        {canCancel && (
          <div className="mb-6 text-center" data-testid="booking-cancel">
            {cancelStep === 'idle' ? (
              <button type="button" onClick={handleCancel} className="min-h-11 px-4 text-sm font-semibold text-slate-600 underline underline-offset-2 hover:text-slate-900">
                Cancel this request
              </button>
            ) : (
              <div className="p-4 rounded-2xl border border-slate-200 bg-slate-50 text-sm space-y-3">
                <p className="text-slate-700">Cancel this request? Nothing has been charged.</p>
                <div className="flex gap-2 justify-center">
                  <button type="button" onClick={handleCancel} disabled={cancelStep === 'busy'} className="min-h-11 px-4 rounded-xl bg-slate-900 text-white text-sm font-semibold disabled:opacity-50">
                    {cancelStep === 'busy' ? 'Cancelling…' : 'Yes, cancel'}
                  </button>
                  <button type="button" onClick={() => { setCancelStep('idle'); setCancelError(null); }} disabled={cancelStep === 'busy'} className="min-h-11 px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700">
                    Keep it
                  </button>
                </div>
                {cancelError && <p role="alert" className="text-xs font-semibold text-red-600">{cancelError}</p>}
              </div>
            )}
          </div>
        )}

        {/* Vendor contacts — unlocked only after CONFIRMED */}
        {isReserved && (
          <section className="mb-6">
            <h2 className="text-xs font-semibold text-slate-400 mb-3 px-1">Local partner contacts</h2>
            {contacts === null ? (
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 animate-pulse h-16" />
            ) : contacts.length === 0 ? (
              <p className="text-sm text-slate-400 font-medium px-1">Contact details will appear here shortly.</p>
            ) : (
              <div className="space-y-3">
                {contacts.map((c, i) => (
                  <div key={i} className="p-4 rounded-2xl border border-slate-100 bg-white shadow-sm">
                    <p className="text-xs font-medium text-slate-400">Day {c.day} · {c.category}</p>
                    <p className="text-sm font-semibold text-slate-900 mt-0.5">{c.businessName}</p>
                    {c.contactName && <p className="text-xs text-slate-500 font-medium mt-1">{c.contactName}</p>}
                    {c.phone && (
                      <a href={`tel:${c.phone}`} className="inline-block mt-2 text-xs font-semibold text-emerald-600">{c.phone}</a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {pinTicket && (
          <Link
            href={`/auth/pin?mode=add&redirectTo=${encodeURIComponent(`/bookings/${id}`)}`}
            data-testid="offer-pin"
            className="mb-6 block p-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 text-sm"
          >
            <span className="font-semibold text-slate-900 block">Sign in faster next time</span>
            <span className="text-slate-600">Set a 4-digit PIN instead of waiting for a code. Optional. →</span>
          </Link>
        )}

        {isReserved && user && (user.name === 'User' || user.name === 'Traveller') && (
          <Link
            href={`/auth/name?redirectTo=${encodeURIComponent(`/bookings/${id}`)}`}
            className="mb-6 block p-4 rounded-2xl border border-slate-200 text-sm font-semibold text-emerald-700"
          >
            Add your name so your host knows who is coming →
          </Link>
        )}

        {isDeadEnd && (
          <button
            onClick={() => router.push(`/builder`)}
            className="w-full h-12 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm rounded-2xl shadow-lg active:scale-95 transition-all"
          >
            Build a new trip
          </button>
        )}

        {/* PY-004 — this line used to be plain text with nothing behind it:
            "Need help? WhatsApp us" while the site had no WhatsApp anywhere.
            Now a real, config-driven link (and it disappears when no channel
            is configured, rather than promising a channel that doesn't exist). */}
        <SupportContact
          variant="bar"
          className="mt-8"
          reference={`Booking YATRI-${id}`}
          heading={`Need help with Booking YATRI-${id}?`}
        />
      </div>

      <DiscoveryDrawer
        isOpen={!!replaceDrawer.item}
        onClose={() => setReplaceDrawer({ item: null, vendors: [], loading: false })}
        category={replaceDrawer.item?.category || ''}
        vendors={replaceDrawer.vendors}
        onSelect={handleReplaceSelect}
      />
    </main>
  );
}

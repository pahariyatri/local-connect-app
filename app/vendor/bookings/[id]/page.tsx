"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Loading from "@/app/components/atoms/Loading";
import { useMyVendorId } from "@/hooks/useMyVendorId";
import { getVendorBookingDetail, respondToBookingItem, updateBookingItemFulfilment } from "@/services/bookingService";
import { toApiUiError } from "@/utils/apiErrors";
import { HOST_STATUS_BADGE, HOST_STATUS_LABEL, acceptedMessage, bookingAmountLabel, formatInr, hostItemStatus, hostStatus, phoneHiddenReason, stageOf, tripDayLabel } from "@/utils/vendorStage";
import { formatDate } from "@/utils/date";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-slate-100 last:border-0">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="text-sm font-semibold text-slate-900 text-right">{value}</dd>
    </div>
  );
}

export default function VendorBookingDetailPage() {
  const params = useParams<{ id: string }>();
  const bookingId = params?.id;
  const { vendorId, resolving } = useMyVendorId();

  const [booking, setBooking] = useState<any>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [busyItem, setBusyItem] = useState<number | null>(null);
  const [itemMsg, setItemMsg] = useState<Record<number, string>>({});
  const [pickupDrafts, setPickupDrafts] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    if (!vendorId || !bookingId) return;
    setState("loading");
    try {
      setBooking(await getVendorBookingDetail(vendorId, bookingId));
      setState("ready");
    } catch (err) {
      setError(toApiUiError(err, "We could not load this booking.").message);
      setState("error");
    }
  }, [vendorId, bookingId]);

  useEffect(() => { load(); }, [load]);

  const respond = async (itemId: number, decision: "accept" | "reject") => {
    setBusyItem(itemId);
    setItemMsg((m) => ({ ...m, [itemId]: "" }));
    try {
      const res: any = await respondToBookingItem(itemId, decision, decision === "reject" ? "Unable to accommodate this request" : undefined);
      await load();
      // Say what happens next (H6), and keep it on screen under the item.
      setItemMsg((m) => ({ ...m, [itemId]: decision === "accept" ? acceptedMessage(res?.bookingStatus) : "Declined. The traveller has been told." }));
    } catch (err: any) {
      setItemMsg((m) => ({ ...m, [itemId]: err?.message || "Could not save your answer. Please try again." }));
    } finally {
      setBusyItem(null);
    }
  };

  const fulfil = async (itemId: number, body: { pickupDetails?: string; completed?: boolean }) => {
    setBusyItem(itemId);
    try {
      await updateBookingItemFulfilment(itemId, body);
      setItemMsg((m) => ({ ...m, [itemId]: body.completed ? "Marked as completed." : "Saved. The traveler sees it in their booking." }));
      await load();
    } catch (err: any) {
      setItemMsg((m) => ({ ...m, [itemId]: err?.message || "Could not save. Please try again." }));
    } finally {
      setBusyItem(null);
    }
  };

  if (resolving) return <Loading />;

  if (!vendorId) {
    return (
      <div className="max-w-md mx-auto text-center py-20 px-4">
        <h1 className="text-xl font-bold text-slate-900 mb-2">No vendor profile</h1>
        <p className="text-sm text-slate-500 mb-6">Only the vendor who received this booking can open it.</p>
        <Link href="/vendor/dashboard" className="text-sm font-semibold text-emerald-700 underline">Back to dashboard</Link>
      </div>
    );
  }

  const back = (
    <Link href="/vendor/bookings" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 min-h-[44px]">
      <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      All bookings
    </Link>
  );

  if (state === "loading" && !booking) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-4" aria-busy="true">
        {back}
        <div className="h-28 rounded-3xl bg-white border border-slate-100 animate-pulse" />
        <div className="h-48 rounded-3xl bg-white border border-slate-100 animate-pulse" />
      </div>
    );
  }

  if (state === "error" || !booking) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        {back}
        <div className="mt-4 text-center py-14 bg-white rounded-3xl border border-red-100" role="alert">
          <p className="text-sm text-red-600 mb-4">{error || "Booking not found."}</p>
          <button onClick={load} className="min-h-[44px] px-5 rounded-xl border border-slate-200 text-sm font-semibold">Try again</button>
        </div>
      </div>
    );
  }

  const stage = stageOf(booking);
  // The same host-side status as Today and the Bookings cards (NEW-6).
  const status = hostStatus({ ...booking, vendorItems: booking.items });
  const traveler = booking.traveler || {};
  const travelerName = [traveler.firstName, traveler.lastName].filter(Boolean).join(" ") || "Guest";
  const paid = ["CONFIRMED", "TRAVEL_IN_PROGRESS", "COMPLETED"].includes(booking.status);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-5" data-testid="vendor-booking-detail">
      {back}

      <header className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5 sm:p-6">
        {/* Booking number + status badge on one row, title full width under
            it: the badge beside the title squeezed long names into ~8 lines
            at 390px (UX audit M3). */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="text-xs font-semibold text-emerald-700">Booking #{booking.id}</p>
          <span className={`shrink-0 px-3 py-1 rounded-full text-xs font-semibold ${HOST_STATUS_BADGE[status]}`} data-testid="vendor-stage">
            {HOST_STATUS_LABEL[status]}
          </span>
        </div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1 [overflow-wrap:anywhere]">
          {booking.items?.[0]?.service?.name || booking.packageName || "Trip request"}
        </h1>
        <p className="text-xs text-slate-500 mt-1">Requested {formatDate(booking.createdAt)}</p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
          <div className="rounded-2xl bg-slate-50 p-3"><p className="text-[11px] text-slate-500">Travel date</p><p className="text-sm font-bold text-slate-900">{formatDate(booking.travelDate)}</p></div>
          <div className="rounded-2xl bg-slate-50 p-3"><p className="text-[11px] text-slate-500">Until</p><p className="text-sm font-bold text-slate-900">{formatDate(booking.endDate)}</p></div>
          <div className="rounded-2xl bg-slate-50 p-3"><p className="text-[11px] text-slate-500">Guests</p><p className="text-sm font-bold text-slate-900">{booking.guestCount}</p></div>
          <div className="rounded-2xl bg-emerald-50 p-3"><p className="text-[11px] text-emerald-800">Your amount</p><p className="text-sm font-bold text-emerald-700">{bookingAmountLabel(booking)}</p></div>
        </div>
      </header>

      <section className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5 sm:p-6" aria-labelledby="traveler-h">
        <h2 id="traveler-h" className="text-sm font-bold text-slate-900 mb-2">Traveler</h2>
        <dl>
          <Row label="Name" value={travelerName} />
          <Row
            label="Phone"
            value={traveler.contactUnlocked && traveler.phone
              ? <a href={`tel:${traveler.phone}`} className="text-emerald-700 underline" data-testid="traveler-phone">{traveler.phone}</a>
              : <span className="text-slate-500 font-medium" data-testid="traveler-phone-hidden">{phoneHiddenReason(stage)}</span>}
          />
          <Row label="Reservation fee" value={paid ? <span className="text-emerald-700">Paid</span> : <span className="text-amber-700">Not paid yet</span>} />
          {booking.notes && <Row label="Traveler's note" value={<span className="font-medium whitespace-pre-line">{booking.notes}</span>} />}
        </dl>
      </section>

      <section className="space-y-3" aria-labelledby="items-h">
        <h2 id="items-h" className="text-sm font-bold text-slate-900 px-1">Your services in this booking</h2>
        {(booking.items || []).length === 0 && (
          <p className="text-sm text-slate-500 bg-white rounded-2xl border border-slate-100 p-4">This is an older trip booking without per-service details.</p>
        )}
        {(booking.items || []).map((item: any) => {
          const busy = busyItem === item.id;
          const draft = pickupDrafts[item.id] ?? item.pickupDetails ?? "";
          const canDeliver = item.status === "ACCEPTED" && paid && !item.completedAt;
          const itemStatus = hostItemStatus({ status: item.status, completedAt: item.completedAt, booking: { status: booking.status } });
          return (
            <article key={item.id} className="bg-white rounded-3xl border border-slate-100 shadow-sm p-5" data-testid="vendor-booking-item">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <p className="text-xs font-semibold text-slate-500" data-testid="vendor-item-heading">{[tripDayLabel(booking.source, item.day), item.service?.city].filter(Boolean).join(" · ") || "Your service"}</p>
                <span className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold ${HOST_STATUS_BADGE[itemStatus]}`} data-testid="vendor-item-status">{HOST_STATUS_LABEL[itemStatus]}</span>
              </div>
              <h3 className="mt-1 text-base font-bold text-slate-900 [overflow-wrap:anywhere]">{item.service?.name || "Service"}</h3>
              <dl className="mt-3">
                <Row label="Quantity" value={item.quantity ?? 1} />
                <Row label="Amount" value={formatInr(item.subtotal ?? item.vendorPrice)} />
                {item.respondedAt && <Row label="You answered" value={formatDate(item.respondedAt)} />}
                {item.rejectionReason && <Row label="Decline reason" value={item.rejectionReason} />}
                {item.pickupDetails && <Row label="Pickup / meeting point" value={item.pickupDetails} />}
                {item.completedAt && <Row label="Completed on" value={formatDate(item.completedAt)} />}
              </dl>

              {item.status === "PENDING" && stage !== "cancelled" && (
                <div className="flex gap-2 mt-4">
                  <button type="button" disabled={busy} onClick={() => respond(item.id, "reject")} className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 disabled:opacity-50">Decline</button>
                  <button type="button" disabled={busy} onClick={() => respond(item.id, "accept")} className="flex-1 min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50">{busy ? "Saving…" : "Accept"}</button>
                </div>
              )}

              {canDeliver && (
                <div className="mt-4 space-y-2">
                  <label className="block">
                    <span className="text-xs font-bold text-slate-700">Pickup / meeting point and time</span>
                    <textarea
                      value={draft}
                      maxLength={500}
                      rows={2}
                      onChange={(e) => setPickupDrafts((d) => ({ ...d, [item.id]: e.target.value }))}
                      placeholder="e.g. Kasol bus stand, 8:00 AM"
                      className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 outline-none"
                    />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy || draft.trim().length < 3 || draft.trim() === (item.pickupDetails ?? "")} onClick={() => fulfil(item.id, { pickupDetails: draft.trim() })} className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-sm font-semibold disabled:opacity-50">Send pickup details</button>
                    <button type="button" disabled={busy} onClick={() => fulfil(item.id, { completed: true })} className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-sm font-semibold disabled:opacity-50">{busy ? "Saving…" : "Mark completed"}</button>
                  </div>
                </div>
              )}
              {itemMsg[item.id] && <p className="text-xs text-slate-600 mt-2" role="status">{itemMsg[item.id]}</p>}
            </article>
          );
        })}
      </section>
    </div>
  );
}

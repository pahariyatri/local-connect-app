"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Typography from "@/app/components/atoms/Typography";
import Button from "@/app/components/atoms/Button";
import Loading from "@/app/components/atoms/Loading";
import PayoutBanner from "../components/PayoutBanner";
import { useMyVendorId } from "@/hooks/useMyVendorId";
import { useNotification } from "@/contexts/NotificationContext";
import { getVendorBookings, getVendorItems, respondToBookingItem } from "@/services/bookingService";
import { getMyAvailability, setDayAvailability, setServiceInventory, type ServiceDayAvailability } from "@/services/availabilityService";
import { addDaysToDateString, todayInIST } from "@/lib/travelDate";
import PendingRequestCard from "../components/PendingRequestCard";
import AnsweredNote from "../components/AnsweredNote";
import { HOST_STATUS_BADGE, HOST_STATUS_LABEL, acceptedMessage, guestsArrivingOn, hostStatus } from "@/utils/vendorStage";
import { useRouter } from "next/navigation";
import { useVendorKind } from "@/hooks/useVendorKind";
import { vendorHome } from "@/utils/vendorHome";
import { inventoryNoun } from "@/utils/price";
import { SERVICE_STATUS_BADGE, SERVICE_STATUS_LABEL, serviceStatus, serviceStatusHint } from "@/utils/serviceStatus";
import { formatLongWeekdayDate, formatMonthShort, formatWeekdayShort } from "@/utils/date";

const DAYS_IN_STRIP = 14;
const MAX_UNITS = 500;

// The API works in India time, so the strip starts from today in IST.
function buildStrip(): { iso: string; weekday: string; day: number; month: string }[] {
  const today = todayInIST();
  return Array.from({ length: DAYS_IN_STRIP }, (_, i) => {
    const iso = addDaysToDateString(today, i);
    return {
      iso,
      weekday: i === 0 ? "Today" : formatWeekdayShort(iso),
      day: Number(iso.slice(8, 10)),
      month: formatMonthShort(iso),
    };
  });
}

export default function VendorTodayPage() {
  const { vendorId, resolving } = useMyVendorId();
  const router = useRouter();
  // A travel agent has no rooms or seats to manage: their home is Requests (A1).
  const { kind } = useVendorKind(!!vendorId);
  useEffect(() => { if (kind === "agency") router.replace(vendorHome(kind)); }, [kind, router]);
  const { showNotification } = useNotification();
  const strip = useMemo(buildStrip, []);
  const today = strip[0].iso;
  const [date, setDate] = useState(strip[0].iso);

  const [items, setItems] = useState<any[]>([]);
  const [itemsState, setItemsState] = useState<"loading" | "error" | "ready">("loading");
  const [respondingId, setRespondingId] = useState<number | null>(null);
  // What happens next after Accept / Decline (H6), kept on screen.
  const [answered, setAnswered] = useState<{ bookingId: number | null; text: string } | null>(null);

  // Today's guests (H5): bookings arriving today that are still on.
  const [guests, setGuests] = useState<any[]>([]);
  const [guestsState, setGuestsState] = useState<"loading" | "error" | "ready">("loading");

  const [rows, setRows] = useState<ServiceDayAvailability[]>([]);
  const [rowsState, setRowsState] = useState<"loading" | "error" | "ready">("loading");
  const [busyService, setBusyService] = useState<number | null>(null);
  const [unitDrafts, setUnitDrafts] = useState<Record<number, string>>({});

  const loadItems = useCallback(async () => {
    if (!vendorId) return;
    setItemsState("loading");
    try {
      setItems(await getVendorItems(vendorId, "PENDING"));
      setItemsState("ready");
    } catch {
      setItemsState("error");
    }
  }, [vendorId]);

  const loadRows = useCallback(async () => {
    setRowsState("loading");
    try {
      setRows(await getMyAvailability(date));
      setRowsState("ready");
    } catch {
      setRowsState("error");
    }
  }, [date]);

  const loadGuests = useCallback(async () => {
    if (!vendorId) return;
    setGuestsState("loading");
    try {
      const { bookings } = await getVendorBookings(vendorId, { limit: 100 });
      setGuests(guestsArrivingOn(bookings, today));
      setGuestsState("ready");
    } catch {
      setGuestsState("error");
    }
  }, [vendorId, today]);

  useEffect(() => { loadItems(); }, [loadItems]);
  useEffect(() => { loadGuests(); }, [loadGuests]);
  useEffect(() => { if (vendorId) loadRows(); }, [vendorId, loadRows]);

  const respond = async (itemId: number, decision: "accept" | "reject") => {
    setRespondingId(itemId);
    try {
      const res: any = await respondToBookingItem(itemId, decision, decision === "reject" ? "Unable to accommodate this request" : undefined);
      const bookingId = res?.bookingId ?? items.find((i) => i.id === itemId)?.booking?.id ?? null;
      setAnswered({ bookingId, text: decision === "accept" ? acceptedMessage(res?.bookingStatus) : "Declined. The traveller has been told." });
      setItems((prev) => prev.filter((i) => i.id !== itemId));
      loadRows();
    } catch (err: any) {
      showNotification(err?.message || "Could not save your response. Please try again.", "error");
    } finally {
      setRespondingId(null);
    }
  };

  const update = async (row: ServiceDayAvailability, body: { totalCapacity?: number; isOpen?: boolean }) => {
    setBusyService(row.serviceId);
    try {
      const day = await setDayAvailability(row.serviceId, row.date, body);
      setRows((prev) => prev.map((r) => (r.serviceId === row.serviceId ? { ...r, ...day, date: r.date } : r)));
    } catch (err: any) {
      showNotification(err?.message || "Could not update this day. Please try again.", "error");
    } finally {
      setBusyService(null);
    }
  };

  const saveUnits = async (row: ServiceDayAvailability) => {
    const n = Number(unitDrafts[row.serviceId]);
    if (!Number.isInteger(n) || n < 1 || n > MAX_UNITS) {
      showNotification(`Enter a whole number from 1 to ${MAX_UNITS}`, "error");
      return;
    }
    setBusyService(row.serviceId);
    try {
      await setServiceInventory(row.serviceId, n);
      await loadRows();
    } catch (err: any) {
      showNotification(err?.message || "Could not save. Please try again.", "error");
    } finally {
      setBusyService(null);
    }
  };

  if (resolving || kind === "agency") return <Loading />;

  if (vendorId === null) {
    return (
      <div className="max-w-md mx-auto text-center py-20 px-4">
        <Typography variant="h1" className="text-2xl font-black text-slate-900 mb-2">No vendor profile yet</Typography>
        <p className="text-slate-500 text-sm mb-8">Complete vendor onboarding to start receiving bookings.</p>
        <Link href="/vendor/onboarding">
          <Button className="h-14 px-8 rounded-2xl text-sm font-bold">Start onboarding</Button>
        </Link>
      </div>
    );
  }

  const chosenLabel = formatLongWeekdayDate(date);

  return (
    <div className="max-w-2xl mx-auto px-4 pb-24 space-y-8">
      <header>
        <Typography variant="h1" className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight">Today</Typography>
        <p className="text-slate-500 text-sm mt-1">Answer requests, see who arrives today, and say what you have left.</p>
      </header>

      <PayoutBanner />

      {/* Requests waiting for this vendor's answer */}
      <section aria-label="Booking requests" className="space-y-3" data-testid="today-requests">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">Requests to answer</h2>
          {itemsState === "ready" && items.length > 0 && (
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">{items.length}</span>
          )}
        </div>
        {answered && <AnsweredNote {...answered} />}
        {itemsState === "loading" && <div className="h-24 rounded-2xl bg-white border border-slate-100 animate-pulse" />}
        {itemsState === "error" && (
          <div className="p-5 rounded-2xl bg-white border border-red-100 text-center">
            <p className="text-sm text-red-600 mb-3">Could not load requests.</p>
            <Button variant="outline" onClick={loadItems} className="min-h-[44px] px-6 rounded-xl text-xs font-bold">Try again</Button>
          </div>
        )}
        {itemsState === "ready" && items.length === 0 && (
          <div className="p-6 rounded-2xl bg-white border border-dashed border-slate-200 text-center">
            <p className="text-sm font-semibold text-slate-900">All caught up</p>
            <p className="text-xs text-slate-500 mt-1">No booking requests are waiting for you.</p>
          </div>
        )}
        {itemsState === "ready" && items.map((item) => (
          <PendingRequestCard key={item.id} item={item} busy={respondingId === item.id} onRespond={respond} />
        ))}
      </section>

      {/* Guests arriving today */}
      <section aria-label="Today's guests" className="space-y-3" data-testid="today-guests">
        <h2 className="text-base font-bold text-slate-900">Today&apos;s guests</h2>
        {guestsState === "loading" && <div className="h-16 rounded-2xl bg-white border border-slate-100 animate-pulse" />}
        {guestsState === "error" && (
          <div className="p-5 rounded-2xl bg-white border border-red-100 text-center">
            <p className="text-sm text-red-600 mb-3">Could not load today&apos;s guests.</p>
            <Button variant="outline" onClick={loadGuests} className="min-h-[44px] px-6 rounded-xl text-xs font-bold">Try again</Button>
          </div>
        )}
        {guestsState === "ready" && guests.length === 0 && (
          <p className="p-4 rounded-2xl bg-white border border-dashed border-slate-200 text-sm text-slate-600">No guests arriving today.</p>
        )}
        {guestsState === "ready" && guests.map((b) => {
          const status = hostStatus(b);
          const name = [b.user?.firstName, b.user?.lastName].filter(Boolean).join(" ") || "Guest";
          return (
            <Link key={b.id} href={`/vendor/bookings/${b.id}`} data-testid="today-guest"
              className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-slate-100 shadow-sm hover:border-emerald-200">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate">{name}</p>
                <p className="text-xs text-slate-500 truncate">#{b.id} · {b.directService?.name || b.package?.name || "Booking"} · {b.guestCount} guest{b.guestCount === 1 ? "" : "s"}</p>
              </div>
              <span data-testid="today-guest-status" className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-semibold ${HOST_STATUS_BADGE[status]}`}>{HOST_STATUS_LABEL[status]}</span>
            </Link>
          );
        })}
      </section>

      {/* Availability for the chosen day */}
      <section aria-label="Availability" className="space-y-3" data-testid="today-availability">
        <h2 className="text-base font-bold text-slate-900">What is left</h2>
        <div role="group" aria-label="Choose a day" className="flex gap-2 overflow-x-auto -mx-4 px-4 pb-1" data-testid="today-day-strip">
          {strip.map((d) => {
            const active = d.iso === date;
            return (
              <button
                key={d.iso}
                type="button"
                onClick={() => setDate(d.iso)}
                aria-pressed={active}
                className={`shrink-0 w-14 min-h-[56px] rounded-xl border-2 text-center transition-colors ${
                  active ? "border-emerald-600 bg-emerald-50 text-slate-900" : "border-slate-200 bg-white text-slate-600"
                }`}
              >
                <span className="block text-[10px] font-semibold uppercase tracking-wide">{d.weekday}</span>
                <span className="block text-base font-bold leading-tight">{d.day}</span>
                <span className="block text-[10px] text-slate-500">{d.month}</span>
              </button>
            );
          })}
        </div>
        <p className="text-sm font-medium text-slate-600" aria-live="polite">{chosenLabel}</p>

        {rowsState === "loading" && <div className="h-28 rounded-2xl bg-white border border-slate-100 animate-pulse" />}
        {rowsState === "error" && (
          <div className="p-5 rounded-2xl bg-white border border-red-100 text-center">
            <p className="text-sm text-red-600 mb-3">Could not load availability.</p>
            <Button variant="outline" onClick={loadRows} className="min-h-[44px] px-6 rounded-xl text-xs font-bold">Try again</Button>
          </div>
        )}
        {rowsState === "ready" && rows.length === 0 && (
          <div className="p-6 rounded-2xl bg-white border border-dashed border-slate-200 text-center">
            <p className="text-sm font-semibold text-slate-900">No services to show</p>
            <p className="text-xs text-slate-500 mt-1">Add a service to manage its availability here.</p>
            <Link href="/vendor/services/new" className="inline-block mt-3 text-xs font-semibold text-emerald-700 underline underline-offset-2">Add a service</Link>
          </div>
        )}
        {rowsState === "ready" && rows.map((row) => {
          const busy = busyService === row.serviceId;
          const unitsSet = row.inventory.units !== null;
          const canDec = !busy && row.totalCapacity > row.bookedCapacity && row.totalCapacity > 0;
          const canInc = !busy && row.totalCapacity < MAX_UNITS;
          return (
            <div key={row.serviceId} className="p-4 rounded-2xl bg-white border border-slate-100 shadow-sm" data-testid="today-service" data-service-id={row.serviceId}>
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-bold text-slate-900 break-words min-w-0">{row.serviceName}</h3>
                {/* Service status, same word as Services and Edit (H4). */}
                <span data-testid="today-service-status" className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${SERVICE_STATUS_BADGE[serviceStatus(row)]}`}>
                  {SERVICE_STATUS_LABEL[serviceStatus(row)]}
                </span>
              </div>
              {serviceStatus(row) !== "live" && (
                <p className="text-xs font-semibold text-amber-700 mt-1" data-testid="today-review-status">{serviceStatusHint(row)}</p>
              )}
              {!row.isOpen && (
                <p className="text-xs font-semibold text-red-700 mt-1" data-testid="today-day-closed">Day closed: no new bookings for this date.</p>
              )}
              {row.inventory.units === null && (
                <div className="mt-3" data-testid="today-set-units">
                  <label htmlFor={`units-${row.serviceId}`} className="text-sm font-medium text-slate-700 block mb-2">
                    Set how many {inventoryNoun(row.pricingUnit, row.inventory.label)} you have
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id={`units-${row.serviceId}`}
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={MAX_UNITS}
                      value={unitDrafts[row.serviceId] ?? ""}
                      onChange={(e) => setUnitDrafts((d) => ({ ...d, [row.serviceId]: e.target.value }))}
                      className="min-h-[44px] w-24 px-3 rounded-xl border border-slate-200 text-base font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => saveUnits(row)}
                      disabled={busy || !unitDrafts[row.serviceId]}
                      className="min-h-[44px] px-5 rounded-xl bg-emerald-600 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {busy ? "..." : "Save"}
                    </button>
                  </div>
                </div>
              )}
              {row.pricingUnit === "PER_VEHICLE_TRIP" && row.capacity !== null && row.capacity <= 1 && (
                <div className="mt-3" data-testid="today-set-seats">
                  <p className="text-sm font-medium text-slate-700">Set seats: how many passengers fit in this vehicle</p>
                  <Link href={`/vendor/services/${row.serviceId}/edit`} className="inline-block mt-1 text-xs font-semibold text-emerald-700 underline underline-offset-2">Set seats</Link>
                </div>
              )}
              {unitsSet ? (
                <p className="text-sm text-slate-600 mt-1">
                  <span className="font-bold text-slate-900">{row.remaining}</span> of {row.totalCapacity} {inventoryNoun(row.pricingUnit, row.inventory.label, row.totalCapacity)} left
                  {row.bookedCapacity > 0 ? ` · ${row.bookedCapacity} booked` : ""}
                </p>
              ) : (
                <p className="text-sm text-slate-600 mt-1">{row.bookedCapacity} {inventoryNoun(row.pricingUnit, row.inventory.label, row.bookedCapacity)} booked</p>
              )}
              <div className="flex items-center justify-between gap-3 mt-3">
                {unitsSet ? (
                  <div className="flex items-center gap-2" role="group" aria-label={`Total ${inventoryNoun(row.pricingUnit, row.inventory.label)} for ${row.serviceName}`}>
                    <button
                      type="button"
                      aria-label="One fewer"
                      onClick={() => update(row, { totalCapacity: row.totalCapacity - 1 })}
                      disabled={!canDec}
                      className="w-11 h-11 rounded-xl bg-white border border-slate-200 disabled:opacity-30 text-slate-800 font-bold text-lg flex items-center justify-center active:scale-95"
                    >
                      −
                    </button>
                    <span className="min-w-[2rem] text-center text-base font-bold text-slate-900" data-testid="today-total">{row.totalCapacity}</span>
                    <button
                      type="button"
                      aria-label="One more"
                      onClick={() => update(row, { totalCapacity: row.totalCapacity + 1 })}
                      disabled={!canInc}
                      className="w-11 h-11 rounded-xl bg-white border border-slate-200 disabled:opacity-30 text-slate-800 font-bold text-lg flex items-center justify-center active:scale-95"
                    >
                      +
                    </button>
                  </div>
                ) : <span />}
                <button
                  type="button"
                  onClick={() => update(row, { isOpen: !row.isOpen })}
                  disabled={busy}
                  className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold disabled:opacity-50 ${
                    row.isOpen ? "bg-slate-50 text-slate-700 border border-slate-200" : "bg-emerald-600 text-white"
                  }`}
                >
                  {row.isOpen ? "Close day" : "Reopen day"}
                </button>
              </div>
              {unitsSet && row.totalCapacity <= row.bookedCapacity && row.bookedCapacity > 0 && (
                <p className="text-[11px] text-slate-500 mt-2">You cannot go below what is already booked.</p>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
}

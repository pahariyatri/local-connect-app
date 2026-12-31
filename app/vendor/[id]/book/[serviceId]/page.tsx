"use client";

import React, { useEffect, useRef, useState, Suspense } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import LocalImage from "../../../../components/atoms/Image";
import { useNotification } from "@/contexts/NotificationContext";
import { useAuth } from "@/contexts/AuthContext";
import { getVendorById } from "@/services/vendorService";
import { searchDiscoveryServices } from "@/services/searchService";
import { createDirectBooking } from "@/services/bookingService";
import { getServiceQuote, ServiceQuote } from "@/services/catalogService";
import { ApiClientError } from "@/lib/apiClient";
import Link from "next/link";
import { servicePriceUnit, capacityLabel, requestHref, seatsUnknown, formatINRWithSymbol, quoteBreakdownLabel } from "@/utils/price";
import PriceSplit from "../../../../components/molecules/PriceSplit";
import StayCalendar, { formatShort } from "../../../../components/molecules/StayCalendar";
import PhoneSignInFields, { usePhoneSignIn } from "../../../../components/organisms/PhoneSignIn";
import { rememberAuthPhone } from "@/lib/authPhone";

interface BookingService {
  id: string;
  name: string;
  description: string;
  price: number;
  unit: string;
  pricingUnit?: string | null;
  capacity: number;
  /** R2-NEW-2: most guests one booking can take (stays: rooms x per-room capacity); null = use capacity. */
  maxGuests?: number | null;
  category: string;
  image: string;
}

/** Bike stepper cap until the quote says how many are free. */
const MAX_BIKES = 10;

/** "Up to 2 riders per bike (rider + pillion)" — copy only; not enforced. */
function ridersNote(capacity: number): string {
  const n = capacity > 0 ? capacity : 2;
  return n === 2 ? "Up to 2 riders per bike (rider + pillion)" : `Up to ${n} ${n === 1 ? "rider" : "riders"} per bike`;
}

interface HostInfo {
  id: string;
  name: string;
  hometown: string;
}

/**
 * Dedicated booking page — replaces the "Direct Booking Request" modal that
 * used to live inline on the vendor profile page. Same booking logic/APIs
 * (createDirectBooking, getServiceQuote), just given its own URL instead of
 * a createPortal overlay, so: it survives a page reload, is bookmarkable/
 * shareable, and the sign-in detour can resume via ordinary query params
 * instead of a sessionStorage side-channel.
 */
function BookServicePageContent() {
  const params = useParams<{ id: string; serviceId: string }>();
  const vendorId = params.id as string;
  const serviceId = params.serviceId as string;
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showNotification } = useNotification();
  const { user } = useAuth();

  const [host, setHost] = useState<HostInfo | null>(null);
  const [service, setService] = useState<BookingService | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<"not_found" | "error" | null>(null);

  // Selections resume from the URL after a sign-in detour (redirectTo carries
  // these same params back here) — no sessionStorage needed since this is a
  // real page, not a modal that disappears on navigation.
  const [travelDate, setTravelDate] = useState(() => searchParams.get("date") || "");
  const [endDate, setEndDate] = useState(() => searchParams.get("endDate") || "");
  // Closed until the traveller taps the date field (founder 2026-12-29).
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [guestCount, setGuestCount] = useState(() => {
    const g = Number(searchParams.get("guests"));
    return g > 0 ? g : 1;
  });
  const [notes, setNotes] = useState(() => searchParams.get("notes") || "");
  // Taxi: pickup and drop points travel to the host inside the booking note (already shown in the vendor inbox).
  const [pickup, setPickup] = useState(() => searchParams.get("pickup") || "");
  const [pickupTouched, setPickupTouched] = useState(false);
  const [drop, setDrop] = useState(() => searchParams.get("drop") || "");
  // Bike rental: how many bikes.
  const [quantity, setQuantity] = useState(() => {
    const q = Number(searchParams.get("qty"));
    return q > 0 ? Math.floor(q) : 1;
  });
  // Taxi: the traveller tapped + past the seats; show the request note instead of allowing it.
  const [overSeats, setOverSeats] = useState(false);
  const [quote, setQuote] = useState<ServiceQuote | null>(null);
  const [isQuoting, setIsQuoting] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Server's own message for a rejected date (e.g. a day the host has closed). Shown inline, not only as a toast.
  const [dateError, setDateError] = useState<string | null>(null);
  // One idempotency key per selection: a slow response + retry/double tap for the
  // SAME selection reuses the key (server returns the same booking); changing
  // the selection mints a new one. Ref guard blocks a second tap before state updates.
  const idemRef = useRef<{ sig: string; key: string } | null>(null);
  // M2: the calendar opens inline above the fixed submit bar; scroll just
  // enough that its last row (Clear / Done) sits above that bar.
  const calendarRef = useRef<HTMLDivElement>(null);
  const submitBarRef = useRef<HTMLDivElement>(null);
  // Re-checked when the calendar changes height (a 6-week month adds a row).
  useEffect(() => {
    const node = calendarRef.current;
    if (!isCalendarOpen || !node) return;
    let frame = 0;
    const keepVisible = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const cal = node.getBoundingClientRect();
        const barTop = submitBarRef.current?.getBoundingClientRect().top ?? window.innerHeight;
        if (cal.bottom > barTop - 8) window.scrollBy({ top: cal.bottom - barTop + 12, behavior: "smooth" });
      });
    };
    keepVisible();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(keepVisible) : null;
    ro?.observe(node);
    return () => { window.cancelAnimationFrame(frame); ro?.disconnect(); };
  }, [isCalendarOpen]);
  const submittingRef = useRef(false);
  const idempotencyKeyFor = (sig: string) => {
    if (!idemRef.current || idemRef.current.sig !== sig) {
      const key = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      idemRef.current = { sig, key };
    }
    return idemRef.current.key;
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [vendor, searchResult] = await Promise.all([
          getVendorById(vendorId),
          searchDiscoveryServices({ vendorId, limit: 50 }),
        ]);
        if (cancelled) return;
        if (!vendor?.id) {
          setLoadError("not_found");
          return;
        }
        const match = searchResult.services.find((s) => String(s.id) === serviceId);
        if (!match) {
          setLoadError("not_found");
          return;
        }
        const cleanName = vendor.businessName.replace(/\s*\(.*?\)\s*/g, "").trim();
        setHost({
          id: vendor.id,
          name: cleanName,
          hometown: match.location?.city || vendor.city || "Himachal Pradesh",
        });
        setService({
          id: String(match.id),
          name: match.name,
          description: match.shortDescription || match.description,
          price: match.pricing.unitPrice,
          unit: servicePriceUnit(match.pricing)?.long ?? "per service",
          pricingUnit: match.pricing?.pricingUnit ?? null,
          capacity: match.capacity ?? 2,
          maxGuests: match.maxGuests ?? null,
          category: match.category,
          image: match.thumbnail,
        });
        // A ?guests= from an old link or another page never exceeds the host's limit (T10).
        const cap = match.maxGuests ?? match.capacity ?? 2;
        if (match.pricing?.pricingUnit !== "PER_VEHICLE_DAY" && cap > 0) setGuestCount((g) => Math.min(g, cap));
      } catch (err) {
        if (cancelled) return;
        setLoadError(err instanceof ApiClientError && err.statusCode === 404 ? "not_found" : "error");
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [vendorId, serviceId]);

  // Live price quote from the real pricing engine — same as the modal had.
  useEffect(() => {
    if (!service || !travelDate) {
      setQuote(null);
      return;
    }
    let cancelled = false;
    setIsQuoting(true);
    const timer = setTimeout(async () => {
      try {
        const q = await getServiceQuote(service.id, {
          dateFrom: travelDate,
          dateTo: hasEndDate ? endDate || undefined : undefined,
          guests: guestCount,
          quantity: isBike ? quantity : undefined,
        });
        if (!cancelled) setQuote(q);
      } catch {
        if (!cancelled) setQuote(null);
      } finally {
        if (!cancelled) setIsQuoting(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hasEndDate/isBike derive from service
  }, [service, travelDate, endDate, guestCount, quantity]);

  const nights = (() => {
    if (!travelDate || !endDate) return 0;
    const start = new Date(travelDate);
    const end = new Date(endDate);
    return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  })();
  const isNightlyService = service?.unit.toLowerCase().includes("night") ?? false;
  const isTrip = service?.pricingUnit === "PER_VEHICLE_TRIP";
  const isBike = service?.pricingUnit === "PER_VEHICLE_DAY";
  // Stays (check-in/out) and bike rentals (pickup/return) take two dates; taxis and activities one.
  const hasEndDate = isNightlyService || isBike;
  const seatsKnown = isTrip && !seatsUnknown(service);
  // T10: a taxi whose seats were never set cannot be booked directly (it once
  // allowed 25 passengers on an Innova) — the traveller sends a request and
  // the team confirms a vehicle. Known seats cap the passenger stepper.
  const requestOnly = isTrip && !seatsKnown;
  // R2-NEW-2: stays take as many rooms as the host declared (server enforces the same number).
  const maxGuests = !service ? 1 : isTrip ? service.capacity : service.maxGuests ?? service.capacity;
  // T10: the driver needs a pickup point (server checks this too).
  const needsPickup = isTrip && !pickup.trim();
  const maxBikes = typeof quote?.availableUnits === "number" ? quote.availableUnits : MAX_BIKES;
  const startLabel = isBike ? "Pickup" : "Check-in";
  const endLabel = isBike ? "Return" : "Check-out";
  const spanNoun = isBike ? { one: "day", many: "days" } : { one: "night", many: "nights" };
  // Pickup / drop points go first in the host note, the traveller's own note after.
  const composedNotes = [
    isTrip && pickup.trim() ? `Pickup: ${pickup.trim()}` : "",
    isTrip && drop.trim() ? `Drop: ${drop.trim()}` : "",
    notes.trim(),
  ].filter(Boolean).join("\n");

  // Same selections carried along so signing in resumes exactly where the
  // traveler left off, via the URL instead of a sessionStorage side-channel.
  const currentUrlWithSelections = (opts: { send?: boolean; withNotes?: boolean } = {}) => {
    const qs = new URLSearchParams();
    if (travelDate) qs.set("date", travelDate);
    if (endDate && hasEndDate) qs.set("endDate", endDate);
    if (guestCount > 1) qs.set("guests", String(guestCount));
    if (isBike && quantity > 1) qs.set("qty", String(quantity));
    if (isTrip && pickup) qs.set("pickup", pickup);
    if (isTrip && drop) qs.set("drop", drop);
    if (notes && opts.withNotes !== false) qs.set("notes", notes);
    // T3: coming back from the PIN screen sends the request straight away.
    if (opts.send) qs.set("send", "1");
    const qsStr = qs.toString();
    return `${window.location.pathname}${qsStr ? `?${qsStr}` : ""}`;
  };

  const handleSignIn = () => {
    const here = currentUrlWithSelections();
    // Write the selections into THIS history entry too, so pressing Back on
    // the login screen returns to the chosen dates instead of a blank form.
    // (Next.js >= 14.1 keeps its router in sync with native replaceState.)
    window.history.replaceState(window.history.state, "", here);
    router.push(`/auth/login?redirectTo=${encodeURIComponent(here)}`);
  };

  /** Date and (taxi) pickup are needed before anything else, signed in or not. */
  const selectionsReady = (): boolean => {
    if (!travelDate) {
      showNotification("Please choose a travel date", "error");
      setIsCalendarOpen(true);
      return false;
    }
    if (needsPickup) {
      setPickupTouched(true);
      document.getElementById("booking-pickup")?.focus();
      return false;
    }
    return true;
  };

  const sendRequest = async () => {
    if (!service || !selectionsReady()) return;
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    setDateError(null);
    try {
      const sendEnd = hasEndDate ? endDate || undefined : undefined;
      const sendQty = isBike ? quantity : undefined;
      const result = await createDirectBooking({
        serviceId: Number(service.id),
        travelDate,
        endDate: sendEnd,
        guestCount,
        quantity: sendQty,
        notes: composedNotes ? composedNotes.slice(0, 1000) : undefined,
        metadata: isTrip ? { pickup: pickup.trim().slice(0, 120), ...(drop.trim() ? { drop: drop.trim().slice(0, 120) } : {}) } : undefined,
        idempotencyKey: idempotencyKeyFor(JSON.stringify([service.id, travelDate, sendEnd, guestCount, sendQty, composedNotes])),
      }, { destination: host?.hometown });
      showNotification(result.isDuplicate ? "You already have a request for these dates. Opening it." : "Request saved. Pay the reservation fee to send it to your host.", "success");
      // PAYMENT-FIRST MODEL (2026-09, see DECISION_LOG.md): pay immediately
      // rather than waiting on the local partner to confirm first.
      // R2-NEW-3: the same request already exists (another tab): go to it.
      if (result.isDuplicate) {
        const unpaid = ["CREATED", "PAYMENT_PENDING", "PAYMENT_FAILED", "VENDOR_ACCEPTED"].includes(String(result.status));
        router.push(unpaid ? `/checkout?bookingId=${result.bookingId}` : `/bookings/${result.bookingId}`);
        return;
      }
      router.push(`/checkout?bookingId=${result.bookingId}`);
    } catch (err: any) {
      if (err instanceof ApiClientError && err.statusCode === 401) {
        showNotification("Your session expired. Please sign in to submit your booking.", "error");
        router.push(`/auth/login?redirectTo=${encodeURIComponent(currentUrlWithSelections())}`);
        return;
      }
      if (err instanceof ApiClientError && err.statusCode === 400 && /closed|availability/i.test(err.message)) setDateError(err.message);
      showNotification(err instanceof ApiClientError ? err.message : "Could not submit your booking request. Please try again.", "error");
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  // T3: sign-in happens on this page. After the code is verified the server
  // says what is next; a new traveller is signed in and the request goes out.
  const signIn = usePhoneSignIn((outcome) => {
    const back = currentUrlWithSelections({ send: true });
    if (outcome.kind === "signed_in") { sendRequest(); return; }
    if (outcome.kind === "pin_setup") {
      router.push(`/auth/pin?mode=signup&ticket=${encodeURIComponent(outcome.ticket)}&redirectTo=${encodeURIComponent(back)}`);
      return;
    }
    // This number already has a PIN: one PIN screen, then straight back here and the request is sent.
    window.history.replaceState(window.history.state, "", currentUrlWithSelections());
    router.push(`/auth/pin?mode=login&redirectTo=${encodeURIComponent(back)}`);
  });

  const handleSubmit = async () => {
    if (!service) return;
    if (!user) {
      if (!selectionsReady()) return;
      if (signIn.step === "details") {
        const sent = await signIn.start();
        if (!sent && signIn.detailsError) document.getElementById(signIn.phoneValid ? "booking-name" : "booking-phone")?.focus();
      } else {
        signIn.verify();
      }
      return;
    }
    sendRequest();
  };

  // R2-NEW-4: keep dates, guests (and taxi points) in this page's URL, so a
  // refresh or Back from checkout returns with them. The private note stays
  // out of the address bar.
  useEffect(() => {
    if (!service) return;
    if (searchParams.get("send") === "1" && !autoSentRef.current) return;
    const next = currentUrlWithSelections({ withNotes: false });
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(window.history.state, "", next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service, travelDate, endDate, guestCount, quantity, pickup, drop]);

  // T3: back from the PIN screen with ?send=1 — send the request once, then drop the flag.
  const autoSentRef = useRef(false);
  useEffect(() => {
    if (autoSentRef.current || !user || !service || searchParams.get("send") !== "1") return;
    autoSentRef.current = true;
    window.history.replaceState(window.history.state, "", currentUrlWithSelections());
    sendRequest();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, service]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 pb-32 animate-pulse">
        <main className="max-w-lg mx-auto px-4 pt-6 space-y-4">
          <div className="h-24 bg-slate-200 rounded-2xl" />
          <div className="h-11 bg-slate-100 rounded-2xl" />
          <div className="h-16 bg-slate-100 rounded-2xl" />
        </main>
      </div>
    );
  }

  if (loadError || !service || !host) {
    return (
      <div className="min-h-screen bg-slate-50 pb-32">
        <main className="max-w-md mx-auto px-4 pt-12 text-center">
          <p className="text-slate-900 text-lg font-black mb-2">This service is currently unavailable.</p>
          <p className="text-slate-400 text-xs mb-6 font-medium">The listing may have been updated or moved.</p>
          <button
            onClick={() => router.push(`/vendor/${vendorId}`)}
            className="h-12 px-6 rounded-full bg-slate-950 text-white font-black text-xs uppercase tracking-widest hover:bg-black transition-all"
          >
            Back to Host
          </button>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-[calc(8rem+env(safe-area-inset-bottom))]">

      <main className="max-w-lg mx-auto px-4 pt-4 sm:pt-6 space-y-4">
        {/* Service Summary */}
        <div className="bg-slate-900 text-white rounded-3xl p-4 sm:p-5 flex items-center gap-3 shadow-lg">
          <div className="w-14 h-14 rounded-2xl overflow-hidden bg-slate-800 shrink-0 border border-slate-700">
            <LocalImage src={service.image} alt={service.name} className="w-full h-full object-cover" />
          </div>
          <div className="min-w-0">
            <span className="text-[9px] font-semibold uppercase text-emerald-400 tracking-wider block">
              {service.category} · {host.hometown}
            </span>
            <h1 className="text-base font-black truncate text-white">{service.name}</h1>
            <p className="text-[11px] text-slate-300 truncate">Host: {host.name}</p>
          </div>
        </div>

        {requestOnly ? (
          <div className="p-4 rounded-2xl border border-slate-200 bg-white text-sm text-slate-700 space-y-2" role="status" data-testid="seats-unknown-note">
            <p className="font-bold text-slate-900">Seats for this vehicle are not set yet</p>
            <p>Send a request with your date, group size and pickup point. We check with {host.name} and confirm a vehicle for your group. No payment now.</p>
          </div>
        ) : (<>
        {/* Date Selection */}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {isBike ? "Pickup and return" : isNightlyService ? "Your dates" : isTrip ? "Pickup date" : "Travel date"}
          </p>
          <button
            type="button"
            onClick={() => setIsCalendarOpen((o) => !o)}
            aria-label={isBike ? "Choose pickup and return dates" : isNightlyService ? "Choose check-in and check-out dates" : isTrip ? "Choose pickup date" : "Choose travel date"}
            aria-expanded={isCalendarOpen}
            data-testid="date-trigger"
            className={`w-full rounded-2xl border-2 bg-white text-left transition-colors ${
              isCalendarOpen ? "border-emerald-600" : travelDate ? "border-slate-300 hover:border-slate-400" : "border-emerald-500/70 hover:border-emerald-600"
            }`}
          >
            {hasEndDate ? (
              <div className="grid grid-cols-2 divide-x divide-slate-200">
                <div className={`px-4 py-3 rounded-tl-2xl ${isCalendarOpen && (!travelDate || endDate) ? "bg-emerald-50" : ""}`}>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{startLabel}</p>
                  <p className={`text-sm font-bold ${travelDate ? "text-slate-900" : "text-slate-400"}`}>
                    {travelDate ? formatShort(travelDate) : "Add date"}
                  </p>
                </div>
                <div className={`px-4 py-3 rounded-tr-2xl ${isCalendarOpen && travelDate && !endDate ? "bg-emerald-50" : ""}`}>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{endLabel}</p>
                  <p className={`text-sm font-bold ${endDate ? "text-slate-900" : "text-slate-400"}`}>
                    {endDate ? formatShort(endDate) : "Add date"}
                  </p>
                </div>
              </div>
            ) : (
              <div className="px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{isTrip ? "Pickup date" : "Date"}</p>
                <p className={`text-sm font-bold ${travelDate ? "text-slate-900" : "text-slate-400"}`}>
                  {travelDate ? formatShort(travelDate) : "Add date"}
                </p>
              </div>
            )}
            <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2 text-xs">
              <span className="font-semibold text-emerald-700">
                {nights > 0 && hasEndDate ? `${nights} ${nights === 1 ? spanNoun.one : spanNoun.many}` : isCalendarOpen ? "Picking dates…" : "Tap to open calendar"}
              </span>
              <span aria-hidden="true" className={`text-slate-500 transition-transform ${isCalendarOpen ? "rotate-180" : ""}`}>▾</span>
            </div>
          </button>

          {isCalendarOpen && (
            <div ref={calendarRef}>
            <StayCalendar
              mode={hasEndDate ? "range" : "single"}
              startLabel={startLabel}
              endLabel={endLabel}
              spanNoun={spanNoun}
              start={travelDate}
              end={endDate}
              onChange={(s, e) => {
                setTravelDate(s);
                setEndDate(e);
                setDateError(null);
              }}
              autoClose={!hasEndDate}
              showFields={false}
              onDone={() => setIsCalendarOpen(false)}
            />
            </div>
          )}
        </div>

        {dateError && (
          <p className="text-sm text-red-700 bg-red-50 border border-red-100 rounded-2xl p-3" role="alert" data-testid="booking-date-error">
            {dateError}
          </p>
        )}

        {isBike ? (
          /* Bike rental: count bikes, not guests */
          <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
              Bikes{typeof quote?.availableUnits === "number" ? ` (${quote.availableUnits} available)` : ""}
            </label>
            <div className="flex items-center justify-between p-2 rounded-2xl border border-slate-200 bg-white" data-testid="bike-stepper">
              <button
                type="button"
                aria-label="Fewer bikes"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                className="w-11 h-11 rounded-xl bg-white border border-slate-200 disabled:opacity-30 text-slate-800 font-black text-sm flex items-center justify-center shadow-2xs hover:bg-slate-100 transition-all active:scale-95"
              >
                −
              </button>
              <div className="text-center">
                <span className="text-sm font-black text-slate-900 block leading-tight" data-testid="bike-count">
                  {quantity} {quantity === 1 ? "Bike" : "Bikes"}
                </span>
                <span className="text-[9px] font-bold text-slate-400">{ridersNote(service.capacity)}</span>
              </div>
              <button
                type="button"
                aria-label="More bikes"
                onClick={() => setQuantity((q) => Math.min(Math.max(1, maxBikes), q + 1))}
                disabled={quantity >= maxBikes}
                className="w-11 h-11 rounded-xl bg-white border border-slate-200 disabled:opacity-30 text-slate-800 font-black text-sm flex items-center justify-center shadow-2xs hover:bg-slate-100 transition-all active:scale-95"
              >
                +
              </button>
            </div>
          </div>
        ) : (
          /* Guest / passenger counter */
          <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
              {isTrip ? `Passengers (Max ${service.capacity})` : `Number of Guests (Max ${maxGuests})`}
            </label>
            <div className="flex items-center justify-between p-2 rounded-2xl border border-slate-200 bg-white" data-testid="guest-stepper">
              <button
                type="button"
                aria-label={isTrip ? "Fewer passengers" : "Fewer guests"}
                onClick={() => { setOverSeats(false); setGuestCount((g) => Math.max(1, g - 1)); }}
                disabled={guestCount <= 1}
                className="w-11 h-11 rounded-xl bg-white border border-slate-200 disabled:opacity-30 text-slate-800 font-black text-sm flex items-center justify-center shadow-2xs hover:bg-slate-100 transition-all active:scale-95"
              >
                −
              </button>
              <div className="text-center">
                <span className="text-sm font-black text-slate-900 block leading-tight" data-testid="guest-count">
                  {guestCount} {isTrip ? (guestCount === 1 ? "Passenger" : "Passengers") : guestCount === 1 ? "Guest" : "Guests"}
                </span>
                <span className="text-[9px] font-bold text-slate-400">
                  {isTrip ? capacityLabel(service) : quote?.rooms && quote.rooms > 1 ? `${quote.rooms} rooms · up to ${maxGuests}` : `Up to ${maxGuests}`}
                </span>
              </div>
              <button
                type="button"
                aria-label={isTrip ? "More passengers" : "More guests"}
                onClick={() => {
                  // Taxi: one more than the seats shows the request note instead.
                  if (seatsKnown && guestCount >= maxGuests) { setOverSeats(true); return; }
                  setGuestCount((g) => Math.min(maxGuests, g + 1));
                }}
                disabled={seatsKnown ? overSeats : guestCount >= maxGuests}
                className="w-11 h-11 rounded-xl bg-white border border-slate-200 disabled:opacity-30 text-slate-800 font-black text-sm flex items-center justify-center shadow-2xs hover:bg-slate-100 transition-all active:scale-95"
              >
                +
              </button>
            </div>
            {overSeats && (
              <p className="text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-2xl p-3" role="status" data-testid="over-seats-note">
                This vehicle has {service.capacity} seats. For bigger groups,{" "}
                <Link href={requestHref(service.pricingUnit, host.hometown)} className="font-semibold text-emerald-700 underline underline-offset-2">
                  send a request
                </Link>{" "}
                and we will arrange more vehicles.
              </p>
            )}
          </div>
        )}

        {isTrip && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="booking-pickup" className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                Pickup point <span className="font-medium normal-case">(required)</span>
              </label>
              <input
                id="booking-pickup"
                value={pickup}
                onChange={(e) => setPickup(e.target.value)}
                maxLength={120}
                placeholder={`Hotel, bus stand or landmark${host.hometown ? ` in ${host.hometown}` : ""}`}
                required
                aria-required="true"
                aria-invalid={needsPickup && pickupTouched}
                onBlur={() => setPickupTouched(true)}
                aria-describedby={needsPickup && pickupTouched ? "booking-pickup-error" : undefined}
                className={`w-full px-3 py-2 rounded-xl border ${needsPickup && pickupTouched ? "border-red-400" : "border-slate-200"} text-base font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 bg-white`}
              />
              {needsPickup && pickupTouched && (
                <p id="booking-pickup-error" className="text-xs font-semibold text-red-600">The driver needs a pickup point.</p>
              )}
            </div>
            <div className="space-y-1.5">
              <label htmlFor="booking-drop" className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
                Drop point
              </label>
              <input
                id="booking-drop"
                value={drop}
                onChange={(e) => setDrop(e.target.value)}
                maxLength={120}
                placeholder="Where the trip ends (optional)"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-base font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 bg-white"
              />
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="booking-notes" className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">
            Note for the host <span className="font-medium normal-case">(optional)</span>
          </label>
          <textarea
            id="booking-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="Anything the host should know?"
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-base font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 resize-none bg-white mt-1"
          />
        </div>

        {/* T3: not signed in — phone + name here, the code appears in place. */}
        {!user && (
          <PhoneSignInFields
            s={signIn}
            onPinSignIn={() => {
              // Number already typed: straight to the PIN boxes; otherwise the sign-in page.
              if (!signIn.phoneValid) { handleSignIn(); return; }
              rememberAuthPhone(signIn.phone);
              window.history.replaceState(window.history.state, "", currentUrlWithSelections());
              router.push(`/auth/pin?mode=login&redirectTo=${encodeURIComponent(currentUrlWithSelections({ send: !!travelDate }))}`);
            }}
          />
        )}

        {/* Price — real quote from the pricing engine, not a guess. T2: one Total,
            then what is paid now (reservation fee) and what is paid to the host. */}
        {!travelDate ? (
          <div className="p-3 rounded-2xl border border-slate-200 bg-white text-sm" data-testid="base-rate">
            <span className="font-black text-slate-900">{formatINRWithSymbol(service.price)}</span>{" "}
            <span className="text-slate-500">{service.unit}</span>
            <p className="text-[11px] text-slate-500 mt-0.5">Choose {hasEndDate ? "your dates" : "a date"} to see the total and the reservation fee.</p>
          </div>
        ) : isQuoting && !quote ? (
          <div className="p-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">Calculating…</div>
        ) : quote ? (
          <PriceSplit
            serviceTotal={quote.totalAmount}
            fee={typeof quote.reservationFeeAmount === "number" ? quote.reservationFeeAmount : null}
            breakdown={quoteBreakdownLabel(quote, service.pricingUnit)}
            hostLabel="Pay the host directly"
            note="The reservation fee is added to the host's price. Your request goes to the host after the fee is paid. If the host declines or does not reply in time, it is refunded in full."
          />
        ) : (
          <div className="p-3 rounded-2xl border border-slate-200 bg-white text-sm text-slate-500">Price unavailable. Try again.</div>
        )}
        </>)}
        {!requestOnly && <p className="text-xs text-slate-500">
          <Link href={requestHref(service.pricingUnit, host.hometown)} className="inline-flex min-h-11 items-center font-semibold text-emerald-700 underline underline-offset-2" data-testid="booking-request-link">
            Need something different? Send a request
          </Link>
        </p>}
      </main>

      {/* Sticky Submit — sits on the bottom edge. The mobile bottom nav is
          not rendered on this route (utils/routeChrome.ts), so the old
          bottom-16 offset left a 64px gap with page content showing below
          the bar (UX audit M2). */}
      <div ref={submitBarRef} className="fixed bottom-0 left-0 right-0 p-4 sm:p-5 pb-[max(1rem,env(safe-area-inset-bottom))] bg-white/95 backdrop-blur-md border-t border-slate-100 z-20">
        <div className="max-w-lg mx-auto">
          {requestOnly ? (
            <Link
              href={requestHref(service.pricingUnit, host.hometown)}
              data-testid="seats-unknown-request"
              className="w-full h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs uppercase tracking-widest shadow-lg shadow-emerald-600/25 active:scale-95 transition-all flex items-center justify-center gap-2"
            >
              <span>Send a request</span>
              <span>→</span>
            </Link>
          ) : (
          <>
          {/* Why the button cannot go on yet, next to the button (T10/T14). */}
          {user && travelDate && needsPickup && (
            <p className="mb-2 text-xs font-semibold text-amber-800" role="status" data-testid="submit-blocker">Add a pickup point to continue.</p>
          )}
          <button
            onClick={handleSubmit}
            disabled={isSubmitting || signIn.busy || (!!user && !travelDate)}
            className="w-full h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-black text-xs uppercase tracking-widest shadow-lg shadow-emerald-600/25 active:scale-95 transition-all flex items-center justify-center gap-2"
          >
            {user ? (
              isSubmitting ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Sending Request...
                </>
              ) : (
                <>
                  <span>{travelDate ? "Continue to payment" : "Choose a date"}</span>
                  <span>→</span>
                </>
              )
            ) : signIn.busy || isSubmitting ? (
              <>
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                {signIn.step === "code" ? "Checking code…" : isSubmitting ? "Sending request…" : "Sending code…"}
              </>
            ) : (
              <>
                <span>{signIn.step === "code" ? "Verify code" : "Continue"}</span>
                <span>→</span>
              </>
            )}
          </button>
          </>
          )}
        </div>
      </div>
    </div>
  );
}

// useSearchParams() needs a Suspense boundary so the rest of the page can be
// statically prerendered (faster first paint on slow mobile connections).
export default function BookServicePage() {
  return (
    <Suspense fallback={null}>
      <BookServicePageContent />
    </Suspense>
  );
}

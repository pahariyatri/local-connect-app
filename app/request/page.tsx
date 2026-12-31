"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import Button from "../components/atoms/Button";
import StepProgress from "../builder/components/StepProgress";
import DateRangePicker from "../builder/components/DateRangePicker";
import { useLocalizationContext } from "@/contexts/LocalizationContext";
import layoutStyles from "../builder/builder.module.css";
import { getLocations } from "@/services/catalogService";
import {
  DRAFT_KEY,
  PLAN_KEY,
  REQUEST_CATEGORY_LABEL,
  createServiceRequest,
  type RequestCategory,
  type RequestSource,
} from "@/services/serviceRequestService";
import { toApiUiError } from "@/utils/apiErrors";
import { formatDate } from "@/utils/date";
import { AGENT_CONSENT_TEXT, CLIENT_CONTACT_WARNING, CLIENT_LABEL_MAX, clientRequestFields, isClientRequest, looksLikeContact } from "@/utils/requestStatus";

/**
 * "Request a service we don't list yet" as a guided journey in the same
 * layout as the trip builder (step progress, one question per screen, sticky
 * Back/Continue). Explore's zero-result state sends travelers here pre-filled.
 * Nothing is booked or paid: the request goes to the Pahari Yatri team, never
 * straight to a vendor and never as a public listing.
 */

const STEPS = ["Need", "When", "Details", "Send"];
const CATEGORIES: { id: RequestCategory; hint: string; icon: string }[] = [
  { id: "stay", hint: "Homestay, guesthouse, camp", icon: "M3 21h18M5 21V9l7-5 7 5v12M10 21v-6h4v6" },
  { id: "transport", hint: "Taxi, pickup, shared ride", icon: "M5 17h14M6 17l1.5-6h9L18 17M7 17v2M17 17v2M8 13h.01M16 13h.01" },
  { id: "adventure", hint: "Guide, trek, activity", icon: "M3 20l6-11 4 6 3-4 5 9z" },
  { id: "culinary", hint: "Home food, cafe, cooking", icon: "M4 3v8a3 3 0 0 0 6 0V3M7 3v18M17 3c-2 2-3 5-3 8h4v10" },
  { id: "other", hint: "Anything else you need", icon: "M12 8v8M8 12h8M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0" },
];

interface Draft {
  step: number;
  category: RequestCategory | null;
  place: string;
  locationId: number | null;
  startDate: string;
  endDate: string;
  flexibleDates: boolean;
  guests: number;
  rooms: number;
  from: string;
  to: string;
  tripType: "one_way" | "return";
  notes: string;
  contactPreference: "in_app" | "call" | "whatsapp";
  consent: boolean;
  /** A5: travel agent's label for the client (no phone or email). */
  clientLabel?: string;
}

const today = () => new Date().toISOString().slice(0, 10);
const fmt = (d: string) => formatDate(d, "");
const field = "w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-base text-slate-900 placeholder:text-slate-400 shadow-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";
const label = "block text-sm font-semibold text-slate-800 mb-2";

function RequestJourney() {
  const router = useRouter();
  const sp = useSearchParams();
  const { user, authStatus } = useAuth();
  const { dict } = useLocalizationContext();
  const contentRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [places, setPlaces] = useState<{ id: number; name: string; type: string }[]>([]);
  // A5: a travel agent asking for a client (button on the agent's Requests page).
  const forClient = isClientRequest(sp.get("for"));
  const source: RequestSource = forClient ? "agent" : (sp.get("source") as RequestSource) || "explore_empty";

  const initial = useMemo<Draft>(() => {
    if (typeof window !== "undefined" && sp.get("resume") === "1") {
      try {
        const saved = window.sessionStorage.getItem(DRAFT_KEY);
        if (saved) return JSON.parse(saved) as Draft;
      } catch { /* corrupt draft: start fresh */ }
    }
    const cat = sp.get("category") as RequestCategory | null;
    const place = (sp.get("place") || "").trim();
    // From the trip builder: prefill from the plan snapshot it left behind.
    let plan: any = null;
    if (typeof window !== "undefined" && sp.get("from") === "plan") {
      try { plan = JSON.parse(window.sessionStorage.getItem(PLAN_KEY) || "null"); } catch { plan = null; }
    }
    if (plan) {
      const route = [plan.origin, ...(plan.destinations || [])].filter(Boolean).join(" → ");
      return {
        step: 1, category: "other" as RequestCategory, place: place || (plan.destinations || []).join(", ").slice(0, 120), locationId: null,
        startDate: plan.startDate || "", endDate: plan.endDate || "", flexibleDates: !plan.startDate,
        guests: Math.min(30, Math.max(1, Number(plan.guestCount) || 2)), rooms: 1, from: plan.origin || "", to: "", tripType: "one_way" as const,
        notes: `Trip plan: ${route}${plan.stops?.length ? ` · stops: ${plan.stops.map((x: any) => x.name).join(", ")}` : ""}`.slice(0, 500),
        contactPreference: "in_app" as const, consent: false,
      };
    }
    return {
      step: 1,
      // Coming from "All services" (or no category) the traveler chooses; we
      // don't preselect "Something else" for them.
      category: cat && cat !== "other" && CATEGORIES.some((c) => c.id === cat) ? cat : null,
      place,
      locationId: null,
      startDate: "",
      endDate: "",
      flexibleDates: false,
      guests: 2,
      rooms: 1,
      from: "",
      to: place,
      tripType: "one_way",
      notes: "",
      contactPreference: "in_app",
      consent: false,
    };
  }, [sp]);

  const [d, setD] = useState<Draft>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ ref: string } | null>(null);
  const [idemKey] = useState(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`));
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    getLocations()
      .then((rows: any[]) => setPlaces((Array.isArray(rows) ? rows : []).filter((l) => ["DESTINATION", "MICRO_LOCATION", "ROUTE_STOP"].includes(l.type)).map((l) => ({ id: l.id, name: l.name, type: l.type }))))
      .catch(() => setPlaces([]));
  }, []);
  // Match a prefilled/typed place to a known location so the team sees a clean id.
  useEffect(() => {
    const m = places.find((p) => p.name.toLowerCase() === d.place.trim().toLowerCase());
    setD((x) => (x.locationId === (m?.id ?? null) ? x : { ...x, locationId: m?.id ?? null }));
  }, [places, d.place]);
  useEffect(() => { contentRef.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0, behavior: "smooth" }); }, [d.step]);

  const clientLabelBad = forClient && looksLikeContact(d.clientLabel);
  const notesBad = forClient && looksLikeContact(d.notes);
  const datesOk = (!d.startDate || d.startDate >= today()) && (!d.endDate || !d.startDate || d.endDate >= d.startDate);
  const valid: Record<number, boolean> = {
    1: !!d.category && d.place.trim().length >= 2,
    2: datesOk && (d.flexibleDates || !!d.startDate),
    3: d.consent && !clientLabelBad && !notesBad,
    4: !!d.category && d.place.trim().length >= 2 && datesOk && d.consent && !clientLabelBad && !notesBad,
  };

  // T14: say why Continue is grey, right next to it (the consent box can be below the fold).
  const blockedReason: Record<number, string> = {
    1: !d.category ? "Choose what you need." : "Enter a place.",
    2: !datesOk ? "Check the dates: the trip can't start in the past or end before it starts." : "Pick a start date, or choose flexible dates.",
    3: clientLabelBad || notesBad ? "Remove the phone number or email first." : forClient ? "Tick the box to confirm your client agreed." : "Tick the box to let us share the request (without your number).",
    4: "Something above is missing. Use Edit to fix it.",
  };
  const goNext = () => { setError(null); if (valid[d.step]) set("step", Math.min(4, d.step + 1)); };
  const goBack = () => { setError(null); if (d.step > 1) set("step", d.step - 1); else router.back(); };

  const submit = async () => {
    setError(null);
    if (!valid[4]) return;
    if (!user) {
      try { window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch { /* storage blocked */ }
      const back = `/request?resume=1&source=${encodeURIComponent(source)}${sp.get("from") === "plan" ? "&from=plan" : ""}${forClient ? "&for=client" : ""}`;
      router.push(`/auth/login?redirectTo=${encodeURIComponent(back)}`);
      return;
    }
    setBusy(true);
    try {
      const details: Record<string, unknown> =
        d.category === "transport" ? { from: d.from.trim() || null, to: d.to.trim() || null, tripType: d.tripType }
        : d.category === "stay" ? { rooms: d.rooms }
        : {};
      if (sp.get("from") === "plan") {
        try { const plan = JSON.parse(window.sessionStorage.getItem(PLAN_KEY) || "null"); if (plan) details.plan = plan; } catch { /* no plan */ }
      }
      const out = await createServiceRequest({
        category: d.category ?? "other",
        source,
        locationId: d.locationId ?? undefined,
        locationText: d.locationId ? undefined : d.place.trim(),
        searchQuery: sp.get("q")?.trim() || undefined,
        startDate: d.startDate || undefined,
        endDate: d.endDate || undefined,
        flexibleDates: d.flexibleDates,
        guests: d.guests,
        details,
        notes: d.notes.trim() || undefined,
        contactPreference: d.contactPreference,
        consentShareWithVendors: d.consent,
        idempotencyKey: idemKey,
        ...(forClient ? clientRequestFields(d.clientLabel) : {}),
      });
      try { window.sessionStorage.removeItem(DRAFT_KEY); window.sessionStorage.removeItem(PLAN_KEY); } catch { /* ignore */ }
      setDone({ ref: out?.ref || "" });
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      setError(e?.statusCode === 400 && e.message ? e.message : toApiUiError(err, "We could not send your request. Please try again.").message);
    } finally {
      setBusy(false);
    }
  };

  const catLabel = d.category ? REQUEST_CATEGORY_LABEL[d.category] : "Service";

  if (done && forClient) {
    return (
      <main className="max-w-xl mx-auto px-4 pt-8 pb-28" data-testid="request-done">
        <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 sm:p-8">
          <h1 className="text-center text-2xl font-black text-slate-900">Request sent</h1>
          <p className="mt-2 text-center text-sm text-slate-600">
            {catLabel} in {d.place.trim()}{d.clientLabel?.trim() ? ` for ${d.clientLabel.trim()}` : ""}: request <strong data-testid="service-request-ref">{done.ref}</strong>
          </p>
          <p className="mt-4 text-sm text-slate-700">Local partners near {d.place.trim()} can now see it, without your name or your client's. When one says they can help, our team contacts you.</p>
          <p className="mt-4 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900">We can't promise a match. Nothing is booked or charged.</p>
          <div className="mt-6 flex flex-col sm:flex-row gap-2">
            <Link href="/vendor/requests#sent-for-clients" className="flex-1 min-h-[48px] flex items-center justify-center rounded-2xl bg-emerald-700 text-white text-sm font-semibold" data-testid="request-done-sent">See Sent for clients</Link>
            <Link href="/request?for=client" onClick={() => { setDone(null); setD({ ...initial, step: 1 }); }} className="flex-1 min-h-[48px] flex items-center justify-center rounded-2xl border border-slate-300 text-sm font-semibold text-slate-700">Send another</Link>
          </div>
        </div>
      </main>
    );
  }

  if (done) {
    const steps = [
      { t: "Request received", s: `Reference ${done.ref}`, on: true },
      { t: "Our team reviews it", s: "Usually the next step", on: false },
      { t: "We check with local providers", s: "Your phone number is never shared", on: false },
      { t: "You hear back here", s: "In My requests and your notifications", on: false },
    ];
    return (
      <main className="max-w-xl mx-auto px-4 pt-8 pb-28" data-testid="request-done">
        <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 sm:p-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>
          </div>
          <h1 className="text-center text-2xl font-black text-slate-900">Request received</h1>
          <p className="mt-2 text-center text-sm text-slate-600">
            {catLabel} in {d.place.trim()}: request <strong data-testid="service-request-ref">{done.ref}</strong>
          </p>
          <ol className="mt-6 space-y-4">
            {steps.map((x, i) => (
              <li key={x.t} className="flex gap-3">
                <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${x.on ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-500"}`}>{x.on ? "✓" : i + 1}</span>
                <div><p className={`text-sm font-semibold ${x.on ? "text-slate-900" : "text-slate-700"}`}>{x.t}</p><p className="text-xs text-slate-500">{x.s}</p></div>
              </li>
            ))}
          </ol>
          <p className="mt-6 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900">We can't promise a match. Nothing is booked or charged until you choose a verified option.</p>
          <div className="mt-6 flex flex-col sm:flex-row gap-2">
            <Link href="/requests" className="flex-1 min-h-[48px] flex items-center justify-center rounded-2xl bg-emerald-700 text-white text-sm font-semibold">Track in My requests</Link>
            <Link href="/explore" className="flex-1 min-h-[48px] flex items-center justify-center rounded-2xl border border-slate-300 text-sm font-semibold text-slate-700">Keep exploring</Link>
          </div>
        </div>
      </main>
    );
  }

  const placeChips = places.filter((p) => !d.place || p.name.toLowerCase().includes(d.place.trim().toLowerCase())).slice(0, 12);

  return (
    <main className="max-w-6xl mx-auto px-4 pt-6 sm:pt-10 pb-36 sm:pb-44" data-testid="request-journey">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="lg:col-span-4 hidden lg:block sticky top-28">
          <div className="gradient-mountain-dusk text-white p-8 rounded-[2.5rem] shadow-2xl">
            <h3 className="text-2xl font-black mb-1">Tell us, we'll find it</h3>
            <p className="text-slate-300 text-sm font-medium mb-6">No verified provider here yet? Our team checks with local hosts, drivers and guides for you.</p>
            <ul className="space-y-4 text-sm font-semibold">
              <li>• No payment now</li>
              <li>• Your phone number is never shared with providers</li>
              <li>• Status updates in My requests</li>
            </ul>
          </div>
        </aside>

        <div className="lg:col-span-8">
          <p className="text-xs font-semibold text-emerald-700 mb-1" data-testid="rq-kicker">{forClient ? "Request for a client" : "Request a service"}</p>
          <StepProgress steps={STEPS} currentStep={d.step} totalSteps={STEPS.length} label={`Step ${d.step} of ${STEPS.length}`} />

          <div ref={contentRef} tabIndex={-1} className={layoutStyles.content}>
            {d.step === 1 && (
              <section className="space-y-7" aria-labelledby="rq-h1">
                <div>
                  <h1 id="rq-h1" className="text-2xl sm:text-3xl font-black text-slate-900">What do you need?</h1>
                  <p className="text-sm text-slate-600 mt-1">Pick one, then tell us where. You can send another request later.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Service type">
                  {CATEGORIES.map((c) => {
                    const on = d.category === c.id;
                    return (
                      <button key={c.id} type="button" role="radio" aria-checked={on} onClick={() => set("category", c.id)} data-testid={`rq-cat-${c.id}`}
                        className={`flex items-center gap-4 rounded-2xl border p-4 text-left transition-all ${on ? "border-emerald-600 bg-emerald-50 ring-2 ring-emerald-100" : "border-slate-200 bg-white hover:border-slate-300"}`}>
                        <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${on ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"}`}>
                          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={c.icon} /></svg>
                        </span>
                        <span><span className="block text-base font-bold text-slate-900">{REQUEST_CATEGORY_LABEL[c.id]}</span><span className="block text-xs text-slate-600">{c.hint}</span></span>
                      </button>
                    );
                  })}
                </div>
                <div>
                  <label htmlFor="rq-place" className={label}>Where?</label>
                  <input id="rq-place" className={field} value={d.place} maxLength={120} onChange={(e) => set("place", e.target.value)} placeholder="Village or town, e.g. Tosh" />
                  {placeChips.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-2" aria-label="Places we cover">
                      {placeChips.map((p) => (
                        <button key={p.id} type="button" onClick={() => setD((x) => ({ ...x, place: p.name, to: x.to || p.name }))}
                          className={`min-h-[38px] px-3 rounded-full border text-sm font-semibold ${d.place === p.name ? "border-emerald-600 bg-emerald-50 text-emerald-800" : "border-slate-300 bg-white text-slate-700"}`}>
                          {p.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            )}

            {d.step === 2 && (
              <section className="space-y-4" aria-labelledby="rq-h2">
                <div>
                  <h1 id="rq-h2" className="text-2xl sm:text-3xl font-black text-slate-900">When, and for how many?</h1>
                  <p className="text-sm text-slate-600 mt-1">{catLabel} in {d.place}</p>
                </div>
                {/* Same calendar and counters as the trip builder's dates step. */}
                <div className="p-4 sm:p-6 bg-white rounded-[2rem] shadow-sm border border-slate-100" data-testid="rq-dates">
                  <DateRangePicker
                    startDate={d.startDate || null}
                    endDate={d.endDate || null}
                    onDateChange={(start, end) => setD((x) => ({ ...x, startDate: start || "", endDate: end || "", flexibleDates: start ? false : x.flexibleDates }))}
                    dict={dict}
                  />
                  <label className="mt-4 flex min-h-[44px] items-center gap-3 text-sm font-medium text-slate-800">
                    <input type="checkbox" className="h-5 w-5 accent-emerald-700" checked={d.flexibleDates} onChange={(e) => set("flexibleDates", e.target.checked)} data-testid="rq-flexible" />
                    I don't have exact dates yet
                  </label>
                </div>
                {!datesOk && <p className="text-sm text-red-700">Dates can't be in the past, and the end date must come after the start.</p>}
                {([
                  ["Guests", "How many people are travelling?", "guests", 1, 30] as const,
                  ...(d.category === "stay" ? [["Rooms", "How many rooms do you need?", "rooms", 1, 10] as const] : []),
                ]).map(([title, sub, key, min, max]) => (
                  <div key={key} className="p-4 sm:p-6 bg-white rounded-[2rem] shadow-sm border border-slate-100 flex items-center justify-between gap-4">
                    <div>
                      <p className="font-bold text-slate-900">{title}</p>
                      <p className="text-xs text-slate-500">{sub}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button type="button" aria-label={`Fewer ${title.toLowerCase()}`} onClick={() => set(key, Math.max(min, d[key] - 1))} disabled={d[key] <= min}
                        className="w-11 h-11 rounded-full border border-slate-200 text-xl font-bold disabled:opacity-40">−</button>
                      <span className="w-8 text-center text-lg font-black tabular-nums" aria-live="polite">{d[key]}</span>
                      <button type="button" aria-label={`More ${title.toLowerCase()}`} onClick={() => set(key, Math.min(max, d[key] + 1))} disabled={d[key] >= max}
                        className="w-11 h-11 rounded-full border border-slate-200 text-xl font-bold disabled:opacity-40">+</button>
                    </div>
                  </div>
                ))}
                {d.category === "transport" && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div><label htmlFor="rq-from" className={label}>Pickup from</label><input id="rq-from" className={field} value={d.from} maxLength={80} onChange={(e) => set("from", e.target.value)} placeholder="e.g. Bhuntar airport" /></div>
                    <div><label htmlFor="rq-to" className={label}>Drop at</label><input id="rq-to" className={field} value={d.to} maxLength={80} onChange={(e) => set("to", e.target.value)} placeholder="e.g. Barshaini" /></div>
                    <div className="sm:col-span-2 flex gap-2">
                      {(["one_way", "return"] as const).map((t) => (
                        <button key={t} type="button" aria-pressed={d.tripType === t} onClick={() => set("tripType", t)}
                          className={`flex-1 min-h-[48px] rounded-2xl border text-sm font-semibold ${d.tripType === t ? "border-slate-900 bg-slate-900 text-white" : "border-slate-300 bg-white text-slate-700"}`}>
                          {t === "one_way" ? "One way" : "Return trip"}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {d.step === 3 && (
              <section className="space-y-7" aria-labelledby="rq-h3">
                <h1 id="rq-h3" className="text-2xl sm:text-3xl font-black text-slate-900">A few details</h1>
                {forClient && (
                  <div>
                    <label htmlFor="rq-client" className={label}>Who is it for? <span className="font-normal text-slate-500">(optional)</span></label>
                    <input id="rq-client" data-testid="rq-client" className={field} value={d.clientLabel ?? ""} maxLength={CLIENT_LABEL_MAX}
                      onChange={(e) => set("clientLabel", e.target.value)} placeholder="e.g. Mehta family" aria-describedby="rq-client-warn" aria-invalid={clientLabelBad} />
                    <p id="rq-client-warn" className={`mt-1 text-xs ${clientLabelBad ? "text-red-700 font-semibold" : "text-slate-600"}`} data-testid="rq-client-warn">
                      {clientLabelBad ? "This looks like a phone number or email. Please remove it." : `Only for you to recognise it. ${CLIENT_CONTACT_WARNING}`}
                    </p>
                  </div>
                )}
                <div>
                  <label htmlFor="rq-notes" className={label}>Anything we should know? <span className="font-normal text-slate-500">(optional)</span></label>
                  <textarea id="rq-notes" rows={4} maxLength={500} className={field} value={d.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Budget, pickup time, room type, food preference, language…" />
                  <p className="mt-1 text-xs text-slate-500">{d.notes.length}/500</p>
                  {notesBad && <p className="mt-1 text-xs font-semibold text-red-700" data-testid="rq-notes-warn">This looks like a phone number or email. Please remove it.</p>}
                </div>
                <fieldset>
                  <legend className={label}>How should we reach you?</legend>
                  <div className="grid grid-cols-1 gap-2">
                    {([["in_app", "Update me here in the app"], ["call", "A call from the Pahari Yatri team"], ["whatsapp", "WhatsApp from the Pahari Yatri team"]] as const).map(([v, t]) => (
                      <label key={v} className={`flex min-h-[52px] items-center gap-3 rounded-2xl border px-4 text-sm font-medium ${d.contactPreference === v ? "border-emerald-600 bg-emerald-50" : "border-slate-300 bg-white"}`}>
                        <input type="radio" name="rq-contact" className="h-4 w-4 accent-emerald-700" checked={d.contactPreference === v} onChange={() => set("contactPreference", v)} />{t}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="flex items-start gap-3 rounded-2xl bg-slate-100 p-4 text-sm text-slate-800">
                  <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700" checked={d.consent} onChange={(e) => set("consent", e.target.checked)} data-testid="rq-consent" />
                  {forClient
                    ? <span data-testid="rq-consent-text">{AGENT_CONSENT_TEXT}</span>
                    : <span>Pahari Yatri may share this request with local providers <strong>without my phone number</strong>, to check if they can help.</span>}
                </label>
              </section>
            )}

            {d.step === 4 && (
              <section className="space-y-6" aria-labelledby="rq-h4">
                <h1 id="rq-h4" className="text-2xl sm:text-3xl font-black text-slate-900">Check and send</h1>
                <dl className="rounded-3xl border border-slate-200 bg-white divide-y divide-slate-100">
                  {[
                    ...(forClient ? [["For", d.clientLabel?.trim() || "—", 3] as const] : []),
                    ["What", catLabel, 1],
                    ["Where", d.place, 1],
                    ["When", d.startDate ? `${fmt(d.startDate)}${d.endDate ? ` – ${fmt(d.endDate)}` : ""}${d.flexibleDates ? " (flexible)" : ""}` : "Dates not fixed yet", 2],
                    ["Travelers", `${d.guests}${d.category === "stay" ? ` · ${d.rooms} room${d.rooms === 1 ? "" : "s"}` : ""}`, 2],
                    ...(d.category === "transport" ? [["Route", `${d.from || "—"} → ${d.to || "—"} · ${d.tripType === "return" ? "return" : "one way"}`, 2] as const] : []),
                    ["Note", d.notes || "—", 3],
                    ["Contact", d.contactPreference === "in_app" ? "In the app" : d.contactPreference === "call" ? "Phone call from our team" : "WhatsApp from our team", 3],
                  ].map(([k, v, s]) => (
                    <div key={String(k)} className="flex items-start justify-between gap-4 px-5 py-3.5">
                      <dt className="text-sm text-slate-500">{k}</dt>
                      <dd className="flex items-start gap-1 text-right"><span className="text-sm font-semibold text-slate-900 break-words">{v}</span>
                        <button type="button" onClick={() => set("step", Number(s))} aria-label={`Edit ${String(k).toLowerCase()}`} className="-my-3 -mr-3 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center px-2 text-xs font-semibold text-emerald-700 underline">Edit</button></dd>
                    </div>
                  ))}
                </dl>
                {!user && authStatus !== "hydrating" && <p className="text-sm text-slate-700">You'll sign in with your mobile number next. Everything you entered is kept.</p>}
                {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-2xl p-3">{error}</p>}
              </section>
            )}
          </div>
        </div>
      </div>

      {mounted && createPortal(
        <div className={layoutStyles.footer}>
          <div className={layoutStyles.footerInner}>
            {!valid[d.step] && (
              <p className="mb-2 text-xs font-medium text-slate-600 text-center" data-testid="rq-blocked" aria-live="polite">
                {d.step === 3 ? (
                  <button type="button" className="underline underline-offset-2" onClick={() => { const c = document.querySelector<HTMLInputElement>("[data-testid=rq-consent]"); c?.scrollIntoView({ block: "center", behavior: "smooth" }); c?.focus({ preventScroll: true }); }}>{blockedReason[3]}</button>
                ) : blockedReason[d.step]}
              </p>
            )}
            <div className={layoutStyles.actions}>
              <Button variant="ghost" onClick={goBack} disabled={busy} className={layoutStyles.back}>Back</Button>
              {d.step < 4 ? (
                <Button onClick={goNext} disabled={!valid[d.step]} className={layoutStyles.primary} data-testid="rq-next">Continue</Button>
              ) : (
                <Button onClick={submit} disabled={!valid[4] || busy} className={layoutStyles.primary} data-testid="rq-submit">
                  {busy ? "Sending…" : user ? "Send request" : "Sign in & send"}
                </Button>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </main>
  );
}

export default function RequestPage() {
  return (
    <Suspense fallback={null}>
      <RequestJourney />
    </Suspense>
  );
}

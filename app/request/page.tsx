"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import Button from "../components/atoms/Button";
import DateRangePicker from "../builder/components/DateRangePicker";
import { useLocalizationContext } from "@/contexts/LocalizationContext";
import layoutStyles from "../builder/builder.module.css";
import { getLocations } from "@/services/catalogService";
import {
  DRAFT_KEY,
  PLAN_KEY,
  createServiceRequest,
  type RequestSource,
} from "@/services/serviceRequestService";
import { toApiUiError } from "@/utils/apiErrors";
import { todayInIST } from "@/lib/travelDate";
import { AGENT_CONSENT_TEXT, CLIENT_CONTACT_WARNING, CLIENT_LABEL_MAX, clientRequestFields, isClientRequest, looksLikeContact } from "@/utils/requestStatus";
import {
  AUTO_SEND_KEY,
  PROBLEM_TEXT,
  SEND_CONSENT_TEXT,
  WHAT_CHIPS,
  buildRequestInput,
  canAutoSend,
  claimAutoSend,
  normalizeDraft,
  orderPlaces,
  requestProblem,
  showClientLabel,
  type RequestDraft as Draft,
  type WhatId,
} from "@/utils/requestForm";

/**
 * R5-RQ: "Request a service" on ONE short screen. The traveller taps what they
 * need, says where, optionally when, and taps Send; our team then calls or
 * WhatsApps them. Everything else (rooms, pickup, notes, how to reach you, the
 * agent's client label) sits in "Add details (optional)".
 * Nothing is booked or paid: the request goes to the Pahari Yatri team, never
 * straight to a vendor and never as a public listing. Rules: utils/requestForm.ts.
 */

const field = "w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-base text-slate-900 placeholder:text-slate-400 shadow-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";
const label = "block text-sm font-semibold text-slate-800 mb-2";
const chipBase = "min-h-[44px] px-4 rounded-full border text-sm font-semibold";
const chipOn = "border-emerald-600 bg-emerald-50 text-emerald-800";
const chipOff = "border-slate-300 bg-white text-slate-700";

const readStorage = (k: string): string | null => { try { return window.sessionStorage.getItem(k); } catch { return null; } };

function RequestJourney() {
  const router = useRouter();
  const sp = useSearchParams();
  const { user, authStatus } = useAuth();
  const { dict } = useLocalizationContext();
  const [mounted, setMounted] = useState(false);
  const [places, setPlaces] = useState<{ id: number; name: string; type: string }[]>([]);
  // A5: a travel agent asking for a client (button on the agent's Requests page).
  const forClient = isClientRequest(sp.get("for"));
  const source: RequestSource = forClient ? "agent" : (sp.get("source") as RequestSource) || "explore_empty";
  const resume = sp.get("resume") === "1";

  const initial = useMemo<Draft>(() => {
    const cat = sp.get("category");
    const place = (sp.get("place") || "").trim();
    const base: Draft = {
      // Coming from "All services" (or no category) the traveller chooses; nothing is preselected.
      what: cat && cat !== "other" && (WHAT_CHIPS.some((c) => c.id === cat) || cat === "culinary") ? (cat as WhatId) : null,
      place,
      locationId: null,
      startDate: "",
      endDate: "",
      flexibleDates: true,
      guests: 2,
      rooms: 1,
      from: "",
      to: place,
      tripType: "one_way",
      notes: "",
      contactPreference: "whatsapp",
    };
    if (typeof window !== "undefined" && resume) {
      const saved = readStorage(DRAFT_KEY);
      if (saved) { try { return normalizeDraft(JSON.parse(saved), base) as Draft; } catch { /* corrupt draft: start fresh */ } }
    }
    // From the trip builder: prefill from the plan snapshot it left behind.
    let plan: any = null;
    if (typeof window !== "undefined" && sp.get("from") === "plan") {
      try { plan = JSON.parse(readStorage(PLAN_KEY) || "null"); } catch { plan = null; }
    }
    if (plan) {
      const route = [plan.origin, ...(plan.destinations || [])].filter(Boolean).join(" → ");
      return {
        ...base, what: "trip", place: place || (plan.destinations || []).join(", ").slice(0, 120),
        startDate: plan.startDate || "", endDate: plan.endDate || "", flexibleDates: !plan.startDate,
        guests: Math.min(30, Math.max(1, Number(plan.guestCount) || 2)), from: plan.origin || "", to: "",
        notes: `Trip plan: ${route}${plan.stops?.length ? ` · stops: ${plan.stops.map((x: any) => x.name).join(", ")}` : ""}`.slice(0, 500),
      };
    }
    return base;
  }, [sp, resume]);

  const [d, setD] = useState<Draft>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ ref: string } | null>(null);
  const [pickDates, setPickDates] = useState(!initial.flexibleDates);
  const [more, setMore] = useState(() => !!initial.notes || (initial.what === "trip" && !!initial.from));
  // One idempotency key per request, kept in the saved draft so a send finished after sign-in reuses it.
  const [idemKey] = useState(() => initial.idem || (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`));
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

  const today = todayInIST();
  const contactInText = forClient && (looksLikeContact(d.clientLabel) || looksLikeContact(d.notes));
  const clientLabelBad = forClient && looksLikeContact(d.clientLabel);
  const notesBad = forClient && looksLikeContact(d.notes);
  const problem = requestProblem(d, today, contactInText);

  /** The Send tap. signedOutTap = the tap that starts sign-in; auto = the same tap finished after sign-in. */
  const send = async () => {
    setError(null);
    if (problem) return;
    if (!user) {
      try {
        window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...d, sendTapped: true, idem: idemKey }));
        window.sessionStorage.removeItem(AUTO_SEND_KEY);
      } catch { /* storage blocked */ }
      const back = `/request?resume=1&source=${encodeURIComponent(source)}${sp.get("from") === "plan" ? "&from=plan" : ""}${forClient ? "&for=client" : ""}`;
      router.push(`/auth/login?redirectTo=${encodeURIComponent(back)}`);
      return;
    }
    setBusy(true);
    try {
      let plan: unknown;
      if (sp.get("from") === "plan") { try { plan = JSON.parse(readStorage(PLAN_KEY) || "null") || undefined; } catch { /* no plan */ } }
      const out = await createServiceRequest({
        ...buildRequestInput(d, { source, searchQuery: sp.get("q")?.trim() || undefined, idempotencyKey: idemKey, plan }),
        ...(forClient ? clientRequestFields(d.clientLabel) : {}),
      } as Parameters<typeof createServiceRequest>[0]);
      try { window.sessionStorage.removeItem(DRAFT_KEY); window.sessionStorage.removeItem(PLAN_KEY); window.sessionStorage.removeItem(AUTO_SEND_KEY); } catch { /* ignore */ }
      setDone({ ref: out?.ref || "" });
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      setError(e?.statusCode === 400 && e.message ? e.message : toApiUiError(err, "We could not send your request. Please try again.").message);
    } finally {
      setBusy(false);
    }
  };

  // After sign-in the page comes back with ?resume=1: finish the Send tap the traveller already made, once.
  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => {
    if (!mounted || !user || authStatus === "hydrating") return;
    const tapped = (() => { try { return JSON.parse(readStorage(DRAFT_KEY) || "null")?.sendTapped === true; } catch { return false; } })();
    if (!canAutoSend({ resume, signedIn: true, draftSendTapped: tapped, problem })) return;
    if (!claimAutoSend(window.sessionStorage)) return;
    void sendRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, user, authStatus, resume]);

  const catLabel = WHAT_CHIPS.find((c) => c.id === d.what)?.label ?? "Service";
  const where = d.place.trim();

  if (done && forClient) {
    return (
      <main className="max-w-xl mx-auto px-4 pt-8 pb-28" data-testid="request-done">
        <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 sm:p-8">
          <h1 className="text-center text-2xl font-black text-slate-900">Request sent</h1>
          <p className="mt-2 text-center text-sm text-slate-600">
            {catLabel} in {where}{d.clientLabel?.trim() ? ` for ${d.clientLabel.trim()}` : ""}: request <strong data-testid="service-request-ref">{done.ref}</strong>
          </p>
          <p className="mt-4 text-sm text-slate-700">Local partners near {where} can now see it, without your name or your client's. When one says they can help, our team contacts you.</p>
          <p className="mt-4 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900">We can't promise a match. Nothing is booked or charged.</p>
          <div className="mt-6 flex flex-col sm:flex-row gap-2">
            <Link href="/vendor/requests#sent-for-clients" className="flex-1 min-h-[48px] flex items-center justify-center rounded-2xl bg-emerald-700 text-white text-sm font-semibold" data-testid="request-done-sent">See Sent for clients</Link>
            <Link href="/request?for=client" onClick={() => { setDone(null); setD({ ...initial, sendTapped: false }); }} className="flex-1 min-h-[48px] flex items-center justify-center rounded-2xl border border-slate-300 text-sm font-semibold text-slate-700">Send another</Link>
          </div>
        </div>
      </main>
    );
  }

  if (done) {
    return (
      <main className="max-w-xl mx-auto px-4 pt-8 pb-28" data-testid="request-done">
        <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 sm:p-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>
          </div>
          <h1 className="text-2xl font-black text-slate-900">Request sent</h1>
          <p className="mt-2 text-base text-slate-800" data-testid="request-done-line">Our team will call or WhatsApp you soon.</p>
          <p className="mt-3 text-sm text-slate-600">
            {catLabel} in {where}: request <strong data-testid="service-request-ref">{done.ref}</strong>
          </p>
          <p className="mt-6 rounded-2xl bg-amber-50 p-3 text-xs text-amber-900 text-left">We can't promise a match. Nothing is booked or charged until you choose a verified option.</p>
          <div className="mt-6 flex flex-col sm:flex-row gap-2">
            <Link href="/requests" className="flex-1 min-h-[48px] flex items-center justify-center rounded-2xl bg-emerald-700 text-white text-sm font-semibold">Track in My requests</Link>
            <Link href="/explore" className="flex-1 min-h-[48px] flex items-center justify-center rounded-2xl border border-slate-300 text-sm font-semibold text-slate-700">Keep exploring</Link>
          </div>
        </div>
      </main>
    );
  }

  const chips = d.what === "culinary" ? [...WHAT_CHIPS.slice(0, 3), { id: "culinary" as WhatId, label: "Food" }, ...WHAT_CHIPS.slice(3)] : WHAT_CHIPS;
  const placeChips = orderPlaces(places).filter((p) => !d.place || p.name.toLowerCase().includes(d.place.trim().toLowerCase())).slice(0, 10);

  return (
    <main className="max-w-xl mx-auto px-4 pt-6 sm:pt-10 pb-56" data-testid="request-journey">
      <p className="text-xs font-semibold text-emerald-700 mb-1" data-testid="rq-kicker">{forClient ? "Request for a client" : "Request a service"}</p>
      <h1 className="text-2xl sm:text-3xl font-black text-slate-900">What do you need?</h1>
      <p className="text-sm text-slate-600 mt-1">Tell us in a few taps. Our team will call or WhatsApp you.</p>

      <div className="mt-6 space-y-7">
        <div role="radiogroup" aria-label="What do you need" className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={d.what === c.id} onClick={() => set("what", c.id)} data-testid={`rq-cat-${c.id}`}
              className={`${chipBase} ${d.what === c.id ? chipOn : chipOff}`}>{c.label}</button>
          ))}
        </div>

        <div>
          <label htmlFor="rq-place" className={label}>Where?</label>
          <input id="rq-place" className={field} value={d.place} maxLength={120} onChange={(e) => set("place", e.target.value)} placeholder="Village or town, e.g. Tosh" autoComplete="off" />
          {placeChips.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2" aria-label="Places we cover">
              {placeChips.map((p) => (
                <button key={p.id} type="button" onClick={() => setD((x) => ({ ...x, place: p.name, to: x.to || p.name }))}
                  className={`${chipBase} ${d.place === p.name ? chipOn : chipOff}`}>{p.name}</button>
              ))}
            </div>
          )}
        </div>

        <div data-testid="rq-dates">
          <p className={label} id="rq-when">When?</p>
          <div className="flex gap-2" role="radiogroup" aria-labelledby="rq-when">
            <button type="button" role="radio" aria-checked={!pickDates} data-testid="rq-notsure" className={`${chipBase} ${!pickDates ? chipOn : chipOff}`}
              onClick={() => { setPickDates(false); setD((x) => ({ ...x, flexibleDates: true, startDate: "", endDate: "" })); }}>Not sure yet</button>
            <button type="button" role="radio" aria-checked={pickDates} data-testid="rq-pickdates" className={`${chipBase} ${pickDates ? chipOn : chipOff}`}
              onClick={() => { setPickDates(true); set("flexibleDates", false); }}>Pick dates</button>
          </div>
          {pickDates && (
            <div className="mt-3 p-3 sm:p-4 bg-white rounded-3xl shadow-sm border border-slate-100">
              <DateRangePicker
                startDate={d.startDate || null}
                endDate={d.endDate || null}
                onDateChange={(start, end) => setD((x) => ({ ...x, startDate: start || "", endDate: end || "", flexibleDates: !start }))}
                dict={dict}
              />
              {d.startDate && <p className="mt-3 text-sm text-slate-600">Dates are optional. <button type="button" className="min-h-[44px] px-1 font-semibold text-emerald-700 underline" onClick={() => { setPickDates(false); setD((x) => ({ ...x, flexibleDates: true, startDate: "", endDate: "" })); }}>Clear dates</button></p>}
            </div>
          )}
          {problem === "dates" && <p className="mt-2 text-sm text-red-700">{PROBLEM_TEXT.dates}</p>}
        </div>

        <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-3 pl-4">
          <div><p className="font-bold text-slate-900">People</p><p className="text-xs text-slate-500">How many are travelling?</p></div>
          <div className="flex items-center gap-3">
            <button type="button" aria-label="Fewer people" onClick={() => set("guests", Math.max(1, d.guests - 1))} disabled={d.guests <= 1}
              className="w-11 h-11 rounded-full border border-slate-200 text-xl font-bold disabled:opacity-40">−</button>
            <span className="w-8 text-center text-lg font-black tabular-nums" aria-live="polite" data-testid="rq-guests">{d.guests}</span>
            <button type="button" aria-label="More people" onClick={() => set("guests", Math.min(30, d.guests + 1))} disabled={d.guests >= 30}
              className="w-11 h-11 rounded-full border border-slate-200 text-xl font-bold disabled:opacity-40">+</button>
          </div>
        </div>

        <div>
          <button type="button" aria-expanded={more} aria-controls="rq-more" onClick={() => setMore((v) => !v)} data-testid="rq-more-toggle"
            className="flex min-h-[44px] w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800">
            <span>Add details <span className="font-normal text-slate-500">(optional)</span></span>
            <span aria-hidden="true" className="text-lg">{more ? "−" : "+"}</span>
          </button>
          {more && (
            <div id="rq-more" className="mt-4 space-y-6" data-testid="rq-more">
              {showClientLabel(forClient) && (
                <div>
                  <label htmlFor="rq-client" className={label}>Who is it for? <span className="font-normal text-slate-500">(optional)</span></label>
                  <input id="rq-client" data-testid="rq-client" className={field} value={d.clientLabel ?? ""} maxLength={CLIENT_LABEL_MAX}
                    onChange={(e) => set("clientLabel", e.target.value)} placeholder="e.g. Mehta family" aria-describedby="rq-client-warn" aria-invalid={clientLabelBad} />
                  <p id="rq-client-warn" className={`mt-1 text-xs ${clientLabelBad ? "text-red-700 font-semibold" : "text-slate-600"}`} data-testid="rq-client-warn">
                    {clientLabelBad ? "This looks like a phone number or email. Please remove it." : `Only for you to recognise it. ${CLIENT_CONTACT_WARNING}`}
                  </p>
                </div>
              )}
              {d.what === "stay" && (
                <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-3 pl-4">
                  <div><p className="font-bold text-slate-900">Rooms</p><p className="text-xs text-slate-500">How many rooms?</p></div>
                  <div className="flex items-center gap-3">
                    <button type="button" aria-label="Fewer rooms" onClick={() => set("rooms", Math.max(1, d.rooms - 1))} disabled={d.rooms <= 1} className="w-11 h-11 rounded-full border border-slate-200 text-xl font-bold disabled:opacity-40">−</button>
                    <span className="w-8 text-center text-lg font-black tabular-nums" aria-live="polite">{d.rooms}</span>
                    <button type="button" aria-label="More rooms" onClick={() => set("rooms", Math.min(10, d.rooms + 1))} disabled={d.rooms >= 10} className="w-11 h-11 rounded-full border border-slate-200 text-xl font-bold disabled:opacity-40">+</button>
                  </div>
                </div>
              )}
              {d.what === "transport" && (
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
              <div>
                <label htmlFor="rq-notes" className={label}>Anything we should know? <span className="font-normal text-slate-500">(optional)</span></label>
                <textarea id="rq-notes" rows={3} maxLength={500} className={field} value={d.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Budget, pickup time, room type, food preference, language…" />
                <p className="mt-1 text-xs text-slate-500">{d.notes.length}/500</p>
                {notesBad && <p className="mt-1 text-xs font-semibold text-red-700" data-testid="rq-notes-warn">This looks like a phone number or email. Please remove it.</p>}
              </div>
              <fieldset>
                <legend className={label}>How should we reach you?</legend>
                <div className="grid grid-cols-1 gap-2">
                  {([["whatsapp", "WhatsApp from the Pahari Yatri team"], ["call", "A call from the Pahari Yatri team"], ["in_app", "Update me here in the app"]] as const).map(([v, t]) => (
                    <label key={v} className={`flex min-h-[48px] items-center gap-3 rounded-2xl border px-4 text-sm font-medium ${d.contactPreference === v ? "border-emerald-600 bg-emerald-50" : "border-slate-300 bg-white"}`}>
                      <input type="radio" name="rq-contact" className="h-4 w-4 accent-emerald-700" checked={d.contactPreference === v} onChange={() => set("contactPreference", v)} />{t}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          )}
        </div>
      </div>

      {mounted && createPortal(
        <div className={layoutStyles.footer}>
          <div className="max-w-xl mx-auto">
            {error && <p role="alert" className="mb-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-2xl p-2.5" data-testid="rq-error">{error}</p>}
            {problem && problem !== "dates" && (
              <p className="mb-1 text-xs font-semibold text-slate-700 text-center" data-testid="rq-blocked" aria-live="polite">{PROBLEM_TEXT[problem]}</p>
            )}
            <p className="mb-2 text-xs text-slate-600 text-center" data-testid="rq-consent-text">{forClient ? AGENT_CONSENT_TEXT : SEND_CONSENT_TEXT}</p>
            <div className={layoutStyles.actions} style={{ gridTemplateColumns: "minmax(0, 1fr)", marginLeft: 0 }}>
              <Button onClick={send} disabled={!!problem || busy} className={layoutStyles.primary} data-testid="rq-submit">
                {busy ? "Sending…" : "Send request"}
              </Button>
            </div>
            {!user && authStatus !== "hydrating" && <p className="mt-2 text-xs text-slate-500 text-center">Next, you enter your phone number so our team can reach you.</p>}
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

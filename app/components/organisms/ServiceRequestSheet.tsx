"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import {
  DRAFT_KEY,
  REQUEST_CATEGORY_LABEL,
  createServiceRequest,
  type RequestCategory,
  type RequestSource,
} from "@/services/serviceRequestService";
import { toApiUiError } from "@/utils/apiErrors";

export interface ServiceRequestPrefill {
  category: RequestCategory;
  place?: string;
  searchQuery?: string;
  source: RequestSource;
}

interface Draft {
  category: RequestCategory;
  place: string;
  startDate: string;
  endDate: string;
  flexibleDates: boolean;
  guests: number;
  from: string;
  to: string;
  tripType: "one_way" | "return";
  rooms: number;
  notes: string;
  contactPreference: "in_app" | "call" | "whatsapp";
  consent: boolean;
}

const today = () => new Date().toISOString().slice(0, 10);
const CATEGORIES: RequestCategory[] = ["stay", "transport", "adventure", "culinary", "other"];

const field = "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100";
const label = "block text-xs font-semibold text-slate-700 mb-1.5";

/**
 * "We don't list this yet. Tell us what you need." The request is stored for
 * the Pahari Yatri team. It never becomes a public listing and never triggers an
 * automatic message to a vendor. A guest can fill the form, sign in, and come
 * back to it: the draft lives in sessionStorage across the login round-trip.
 */
export default function ServiceRequestSheet({
  open,
  onClose,
  prefill,
  returnTo,
}: {
  open: boolean;
  onClose: () => void;
  prefill: ServiceRequestPrefill;
  /** Where login should bring the traveler back to (this page, with ?request=open). */
  returnTo: string;
}) {
  const { user } = useAuth();
  const router = useRouter();
  const initial = useMemo<Draft>(() => {
    try {
      const saved = typeof window !== "undefined" ? window.sessionStorage.getItem(DRAFT_KEY) : null;
      if (saved) return JSON.parse(saved) as Draft;
    } catch { /* ignore a corrupt draft */ }
    return {
      category: prefill.category,
      place: prefill.place || "",
      startDate: "",
      endDate: "",
      flexibleDates: false,
      guests: 2,
      from: "",
      to: prefill.place || "",
      tripType: "one_way",
      rooms: 1,
      notes: "",
      contactPreference: "in_app",
      consent: false,
    };
    // Only on open: the prefill of the moment the sheet was opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const [d, setD] = useState<Draft>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ ref: string } | null>(null);
  const [idemKey] = useState(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`));

  useEffect(() => { if (open) { setD(initial); setError(null); setDone(null); } }, [open, initial]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const placeOk = d.place.trim().length >= 2;
  const datesOk = (!d.startDate || d.startDate >= today()) && (!d.endDate || !d.startDate || d.endDate >= d.startDate);
  const canSubmit = placeOk && datesOk && d.consent && !busy;

  const submit = async () => {
    setError(null);
    if (!canSubmit) return;
    if (!user) {
      // Keep everything they typed, sign in, then come straight back here.
      try { window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d)); } catch { /* storage full/blocked */ }
      router.push(`/auth/login?redirectTo=${encodeURIComponent(returnTo)}`);
      return;
    }
    setBusy(true);
    try {
      const details: Record<string, unknown> =
        d.category === "transport" ? { from: d.from.trim() || null, to: d.to.trim() || null, tripType: d.tripType }
        : d.category === "stay" ? { rooms: d.rooms }
        : {};
      const out = await createServiceRequest({
        category: d.category,
        source: prefill.source,
        locationText: d.place.trim(),
        searchQuery: prefill.searchQuery?.trim() || undefined,
        startDate: d.startDate || undefined,
        endDate: d.endDate || undefined,
        flexibleDates: d.flexibleDates,
        guests: d.guests,
        details,
        notes: d.notes.trim() || undefined,
        contactPreference: d.contactPreference,
        consentShareWithVendors: d.consent,
        idempotencyKey: idemKey,
      });
      try { window.sessionStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      setDone({ ref: out?.ref || "" });
    } catch (err) {
      // This endpoint's 400s are written for travelers (daily cap, past date,
      // missing place), so show them as-is; everything else gets the generic text.
      const e = err as { statusCode?: number; message?: string };
      setError(e?.statusCode === 400 && e.message ? e.message : toApiUiError(err, "We could not send your request. Please try again.").message);
    } finally {
      setBusy(false);
    }
  };

  // Portal to <body>: the route wrapper (.page-fade-in) animates with a transform,
  // which traps any z-index inside it under the fixed BottomNavigation.
  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-labelledby="sr-title" data-testid="service-request-sheet">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-slate-900/50" onClick={onClose} />
      <div className="relative w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-slate-100 bg-white px-5 py-4">
          <h2 id="sr-title" className="text-base font-bold text-slate-900">{done ? "Request sent" : "Tell us what you need"}</h2>
          <button type="button" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-slate-100" aria-label="Close">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>

        {done ? (
          <div className="px-5 py-6 space-y-4" data-testid="service-request-done">
            <p className="text-sm text-slate-700">
              Your request <strong data-testid="service-request-ref">{done.ref}</strong> is with the Pahari Yatri team. We will check with local
              providers and update you on its status. We can't promise a match, and we never share your phone number with providers.
            </p>
            <div className="flex gap-2">
              <Link href="/requests" className="flex-1 min-h-[44px] flex items-center justify-center rounded-xl bg-emerald-700 text-white text-sm font-semibold">See my requests</Link>
              <button type="button" onClick={onClose} className="flex-1 min-h-[44px] rounded-xl border border-slate-300 text-sm font-semibold text-slate-700">Keep exploring</button>
            </div>
          </div>
        ) : (
          <form className="px-5 pt-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-5" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
            <p className="text-sm text-slate-600">
              We don't have a verified provider for this yet. Share the details and our team will check with local providers. No payment now.
            </p>

            <fieldset>
              <legend className={label}>What do you need?</legend>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={d.category === c}
                    onClick={() => set("category", c)}
                    className={`min-h-[40px] px-3.5 rounded-xl text-sm font-semibold border ${d.category === c ? "bg-emerald-700 border-emerald-700 text-white" : "bg-white border-slate-300 text-slate-700"}`}
                  >
                    {REQUEST_CATEGORY_LABEL[c]}
                  </button>
                ))}
              </div>
            </fieldset>

            <div>
              <label htmlFor="sr-place" className={label}>Where?</label>
              <input id="sr-place" className={field} value={d.place} maxLength={120} onChange={(e) => set("place", e.target.value)} placeholder="e.g. Tosh, Kalga, Kasol" />
              {!placeOk && d.place.length > 0 && <p className="mt-1 text-xs text-red-600">Please enter a place name.</p>}
            </div>

            {d.category === "transport" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="sr-from" className={label}>From</label>
                  <input id="sr-from" className={field} value={d.from} maxLength={80} onChange={(e) => set("from", e.target.value)} placeholder="e.g. Bhuntar airport" />
                </div>
                <div>
                  <label htmlFor="sr-to" className={label}>To</label>
                  <input id="sr-to" className={field} value={d.to} maxLength={80} onChange={(e) => set("to", e.target.value)} placeholder="e.g. Barshaini" />
                </div>
                <div className="sm:col-span-2 flex gap-2">
                  {(["one_way", "return"] as const).map((t) => (
                    <button key={t} type="button" aria-pressed={d.tripType === t} onClick={() => set("tripType", t)}
                      className={`flex-1 min-h-[40px] rounded-xl text-sm font-semibold border ${d.tripType === t ? "bg-slate-900 border-slate-900 text-white" : "bg-white border-slate-300 text-slate-700"}`}>
                      {t === "one_way" ? "One way" : "Return"}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="sr-start" className={label}>From date</label>
                <input id="sr-start" type="date" min={today()} className={field} value={d.startDate} onChange={(e) => set("startDate", e.target.value)} />
              </div>
              <div>
                <label htmlFor="sr-end" className={label}>To date</label>
                <input id="sr-end" type="date" min={d.startDate || today()} className={field} value={d.endDate} onChange={(e) => set("endDate", e.target.value)} />
              </div>
              {!datesOk && <p className="col-span-2 -mt-1 text-xs text-red-600">Dates can't be in the past, and the end date must come after the start.</p>}
              <label className="col-span-2 flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" className="h-5 w-5 accent-emerald-700" checked={d.flexibleDates} onChange={(e) => set("flexibleDates", e.target.checked)} />
                My dates are flexible
              </label>
            </div>

            <div className="flex flex-wrap items-end gap-6">
              <div>
                <p className={label}>Travelers</p>
                <div className="flex items-center gap-3">
                  <button type="button" aria-label="Fewer travelers" onClick={() => set("guests", Math.max(1, d.guests - 1))} className="h-11 w-11 rounded-xl border border-slate-300 text-lg font-bold">−</button>
                  <span className="w-6 text-center text-base font-bold" data-testid="sr-guests">{d.guests}</span>
                  <button type="button" aria-label="More travelers" onClick={() => set("guests", Math.min(30, d.guests + 1))} className="h-11 w-11 rounded-xl border border-slate-300 text-lg font-bold">+</button>
                </div>
              </div>
              {d.category === "stay" && (
                <div>
                  <p className={label}>Rooms</p>
                  <div className="flex items-center gap-3">
                    <button type="button" aria-label="Fewer rooms" onClick={() => set("rooms", Math.max(1, d.rooms - 1))} className="h-11 w-11 rounded-xl border border-slate-300 text-lg font-bold">−</button>
                    <span className="w-6 text-center text-base font-bold">{d.rooms}</span>
                    <button type="button" aria-label="More rooms" onClick={() => set("rooms", Math.min(10, d.rooms + 1))} className="h-11 w-11 rounded-xl border border-slate-300 text-lg font-bold">+</button>
                  </div>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="sr-notes" className={label}>Anything else? <span className="font-normal text-slate-500">(optional)</span></label>
              <textarea id="sr-notes" rows={3} maxLength={500} className={field} value={d.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Budget, pickup time, room type, language…" />
            </div>

            <fieldset>
              <legend className={label}>How should we reach you?</legend>
              <div className="grid grid-cols-1 gap-2">
                {([
                  ["in_app", "Update me here in the app"],
                  ["call", "A call from the Pahari Yatri team"],
                  ["whatsapp", "WhatsApp from the Pahari Yatri team"],
                ] as const).map(([v, text]) => (
                  <label key={v} className={`flex min-h-[44px] items-center gap-3 rounded-xl border px-3 text-sm ${d.contactPreference === v ? "border-emerald-600 bg-emerald-50" : "border-slate-300"}`}>
                    <input type="radio" name="sr-contact" className="h-4 w-4 accent-emerald-700" checked={d.contactPreference === v} onChange={() => set("contactPreference", v)} />
                    {text}
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-emerald-700" checked={d.consent} onChange={(e) => set("consent", e.target.checked)} data-testid="sr-consent" />
              <span>Pahari Yatri may share this request with local providers <strong>without my phone number</strong>, to check if they can help.</span>
            </label>

            {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}

            <button type="submit" disabled={!canSubmit} data-testid="sr-submit"
              className="w-full min-h-[48px] rounded-xl bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50">
              {busy ? "Sending…" : user ? "Send request" : "Sign in to send request"}
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
}

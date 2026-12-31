"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Loading from "@/app/components/atoms/Loading";
import { useMyVendorId } from "@/hooks/useMyVendorId";
import { REQUEST_CATEGORY_LABEL, REQUEST_STATUS_BADGE, REQUEST_STATUS_LABEL, answerServiceRequest, getVendorOpenRequests, getVendorSentRequests, type RequestStatus } from "@/services/serviceRequestService";
import { REGIONS, getMyPartnerships, type Partnership } from "@/services/partnershipService";
import { useVendorKind } from "@/hooks/useVendorKind";
import { agentHomeCounts } from "@/utils/vendorHome";
import { toApiUiError } from "@/utils/apiErrors";
import { formatDate, formatDateRange } from "@/utils/date";
import { formatInr } from "@/utils/vendorStage";
import { parseOfferPrice, partnerRepliesLine } from "@/utils/requestStatus";

/**
 * Traveler requests in the vendor's own service cities (for a travel agency,
 * also every place in the regions it works in). The vendor sees what
 * is needed, never who asked. "I can serve this" only tells the Pahari Yatri
 * team, which then connects the two through a normal listing and booking.
 */
export default function VendorRequestsPage() {
  const { vendorId, resolving } = useMyVendorId();
  // A travel agent's home (A1): requests, partners and replies.
  const { kind } = useVendorKind(!!vendorId);
  const [partnerships, setPartnerships] = useState<Partnership[] | null>(null);
  useEffect(() => {
    if (kind !== "agency") return;
    let cancelled = false;
    getMyPartnerships().then((p) => { if (!cancelled) setPartnerships(p); }).catch(() => { if (!cancelled) setPartnerships(null); });
    return () => { cancelled = true; };
  }, [kind]);
  // A5: requests this agent sent for clients.
  const [sent, setSent] = useState<any[] | null>(null);
  useEffect(() => {
    if (kind !== "agency") return;
    let cancelled = false;
    getVendorSentRequests().then((x) => { if (!cancelled) setSent(x); }).catch(() => { if (!cancelled) setSent(null); });
    return () => { cancelled = true; };
  }, [kind]);
  const [rows, setRows] = useState<any[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [regions, setRegions] = useState<string[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  // "I can serve this" opens a small form: optional price + one line (A3).
  const [openForm, setOpenForm] = useState<number | null>(null);
  const [priceDraft, setPriceDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState("");

  const load = useCallback(async () => {
    setState("loading");
    try {
      const out = await getVendorOpenRequests();
      setRows(out.data);
      setCities(out.cities);
      setRegions(out.regions);
      setState("ready");
    } catch (err) {
      setError(toApiUiError(err, "Could not load requests.").message);
      setState("error");
    }
  }, []);

  useEffect(() => { if (vendorId) load(); }, [vendorId, load]);

  const startServe = (r: any) => {
    setOpenForm(r.id);
    setPriceDraft(r.myAnswer?.price ? String(r.myAnswer.price) : "");
    setNoteDraft(r.myAnswer?.note ?? "");
    setError(null);
  };

  const answer = async (id: number, canServe: boolean) => {
    const price = canServe ? parseOfferPrice(priceDraft) : null;
    if (canServe && priceDraft.trim() && price === null) {
      setError("Price: enter whole rupees, for example 4500, or leave it empty.");
      return;
    }
    setBusy(id);
    setError(null);
    try {
      const out = await answerServiceRequest(id, canServe, canServe ? noteDraft.trim() || undefined : undefined, price);
      setRows((r) => r.map((x) => (x.id === id ? { ...x, myAnswer: { canServe: out.canServe, note: out.note, price: out.price ?? null } } : x)));
      setOpenForm(null);
    } catch (err) {
      setError(toApiUiError(err, "Could not save your answer.").message);
    } finally {
      setBusy(null);
    }
  };

  const areaLabel = [
    ...regions.map((r) => REGIONS.find((x) => x.id === r)?.label ?? r),
    ...cities.map((c) => c.replace(/\b\w/g, (m) => m.toUpperCase())),
  ].join(", ");
  const hasArea = cities.length > 0 || regions.length > 0;

  if (resolving) return <Loading />;
  if (!vendorId) {
    return (
      <div className="max-w-md mx-auto text-center py-20 px-4">
        <h1 className="text-xl font-bold text-slate-900 mb-2">No vendor profile yet</h1>
        <Link href="/vendor/onboarding" className="text-sm font-semibold text-emerald-700 underline">Start onboarding</Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6" data-testid="vendor-open-requests">
      <header className="mb-6">
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">Requests near you</h1>
        <p className="text-sm text-slate-600 mt-1">
          Travelers asked for these in {areaLabel || "your area"}.
          Tell us if you can help. We never share the traveler&apos;s details here.
        </p>
        {kind === "agency" && (
          <Link href="/request?for=client" data-testid="agent-request-for-client"
            className="mt-4 inline-flex min-h-[44px] items-center px-5 rounded-xl bg-emerald-700 text-white text-sm font-semibold">
            Request for a client
          </Link>
        )}
      </header>

      {kind === "agency" && (() => {
        const c = agentHomeCounts(partnerships ?? [], rows);
        const tile = "flex flex-col justify-between min-h-[72px] p-3 rounded-2xl bg-white border border-slate-200 hover:border-emerald-300";
        return (
          <nav aria-label="Your network" className="grid grid-cols-3 gap-2 mb-6" data-testid="agent-home-strip">
            <Link href="/vendor/partnerships" className={tile} data-testid="agent-strip-partners">
              <span className="text-xl font-bold text-slate-900">{partnerships ? c.partners : "…"}</span>
              <span className="text-xs font-semibold text-slate-600">
                Partners{partnerships && c.invites > 0 ? ` · ${c.invites} invite${c.invites === 1 ? "" : "s"}` : ""}
              </span>
            </Link>
            {/* Requests near you not answered yet: the same cards that show "I can serve this" (NEW-5). */}
            <a href="#requests-list" className={tile} data-testid="agent-strip-waiting">
              <span className="text-xl font-bold text-slate-900">{state === "ready" ? c.waiting : "…"}</span>
              <span className="text-xs font-semibold text-slate-600">Waiting for you</span>
            </a>
            <a href="#requests-list" className={tile} data-testid="agent-strip-replies">
              <span className="text-xl font-bold text-slate-900">{state === "ready" ? c.replies : "…"}</span>
              <span className="text-xs font-semibold text-slate-600">Your replies</span>
            </a>
          </nav>
        );
      })()}

      {error && <p role="alert" className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}
      {state === "loading" && <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-28 rounded-2xl bg-white border border-slate-100 animate-pulse" />)}</div>}

      {state === "ready" && !hasArea && (
        <div data-testid="requests-no-area" className="text-center py-14 px-4 bg-white rounded-3xl border border-dashed border-slate-300">
          <p className="text-base font-bold text-slate-900">Tell us where you work</p>
          <p className="text-sm text-slate-600 mt-1 mb-5">
            We match requests to the towns of your services. Travel agents: choose the regions you sell in your business profile.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/vendor/services" className="inline-flex min-h-[44px] items-center px-5 rounded-xl bg-emerald-700 text-white text-sm font-semibold">My services</Link>
            <Link href="/profile/vendor" className="inline-flex min-h-[44px] items-center px-5 rounded-xl border border-slate-300 text-slate-800 text-sm font-semibold">Business profile</Link>
          </div>
        </div>
      )}

      {state === "ready" && hasArea && rows.length === 0 && (
        <div className="text-center py-14 bg-white rounded-3xl border border-dashed border-slate-300">
          <p className="text-base font-bold text-slate-900">No open requests right now</p>
          <p className="text-sm text-slate-600 mt-1">New ones appear here as travelers ask.</p>
        </div>
      )}

      <ul id="requests-list" className={`space-y-3 ${kind === "agency" ? "pb-8" : "pb-16"}`}>
        {rows.map((r) => {
          const d = r.details || {};
          const ans = r.myAnswer;
          return (
            <li key={r.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm" data-testid="vendor-open-request">
              <p className="text-xs font-semibold text-slate-500">{r.ref} · {formatDate(r.createdAt)}</p>
              <h2 className="text-base font-bold text-slate-900">
                {REQUEST_CATEGORY_LABEL[r.category as keyof typeof REQUEST_CATEGORY_LABEL] || r.category} in {r.place}
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                {r.guests} traveler{r.guests === 1 ? "" : "s"}
                {r.startDate ? ` · ${formatDateRange(r.startDate, r.endDate)}` : " · dates flexible"}
                {d.from || d.to ? ` · ${d.from || "?"} → ${d.to || "?"}${d.tripType === "return" ? " (return)" : ""}` : ""}
                {d.rooms ? ` · ${d.rooms} room${d.rooms === 1 ? "" : "s"}` : ""}
                {d.plan?.destinations?.length ? ` · trip: ${d.plan.destinations.join(" → ")}` : ""}
              </p>
              {ans?.canServe === true && openForm !== r.id && (
                <p className="mt-2 text-xs text-slate-700" data-testid="vendor-reply-summary">
                  Your reply{ans.price ? `: ${formatInr(ans.price)}` : ""}{ans.note ? ` · “${ans.note}”` : ""}. The Pahari Yatri team will contact you.
                </p>
              )}
              {openForm === r.id && (
                <form
                  className="mt-3 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3"
                  data-testid="vendor-serve-form"
                  onSubmit={(e) => { e.preventDefault(); answer(r.id, true); }}
                >
                  <div>
                    <label htmlFor={`price-${r.id}`} className="block text-xs font-semibold text-slate-700 mb-1">Your price in ₹ (optional)</label>
                    <input id={`price-${r.id}`} type="text" inputMode="numeric" autoComplete="off" value={priceDraft} maxLength={9}
                      onChange={(e) => setPriceDraft(e.target.value)} placeholder="e.g. 4500"
                      className="min-h-[44px] w-40 px-3 rounded-xl border border-slate-200 bg-white text-base text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/40" />
                  </div>
                  <div>
                    <label htmlFor={`note-${r.id}`} className="block text-xs font-semibold text-slate-700 mb-1">One line for our team (optional)</label>
                    <input id={`note-${r.id}`} type="text" value={noteDraft} maxLength={140}
                      onChange={(e) => setNoteDraft(e.target.value)} placeholder="e.g. Innova, 7 seats, pickup at Bhuntar"
                      className="min-h-[44px] w-full px-3 rounded-xl border border-slate-200 bg-white text-base text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/40" />
                    <p className="text-[11px] text-slate-500 mt-1">Do not add phone numbers. We share your reply with the traveller only through a verified listing.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" disabled={busy === r.id} data-testid="vendor-serve-send" className="min-h-[44px] px-4 rounded-xl bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50">
                      {busy === r.id ? "Sending…" : "Send reply"}
                    </button>
                    <button type="button" onClick={() => setOpenForm(null)} className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700">Cancel</button>
                  </div>
                </form>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {openForm !== r.id && (
                <button type="button" disabled={busy === r.id} onClick={() => startServe(r)} data-testid="vendor-can-serve"
                  className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold ${ans?.canServe === true ? "bg-emerald-700 text-white" : "border border-emerald-600 text-emerald-800"} disabled:opacity-50`}>
                  {ans?.canServe === true ? "✓ You can serve this · edit" : "I can serve this"}
                </button>
                )}
                <button type="button" disabled={busy === r.id} onClick={() => answer(r.id, false)}
                  className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold ${ans?.canServe === false ? "bg-slate-800 text-white" : "border border-slate-300 text-slate-700"} disabled:opacity-50`}>
                  Not me
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {kind === "agency" && (
        <section id="sent-for-clients" aria-labelledby="sent-h" className="pb-16 scroll-mt-24" data-testid="agent-sent-for-clients">
          <h2 id="sent-h" className="text-lg font-bold text-slate-900">Sent for clients</h2>
          <p className="text-sm text-slate-600 mt-1 mb-3">Requests you sent. Partners see them without your name or your client&apos;s.</p>
          {sent === null && <div className="h-20 rounded-2xl bg-white border border-slate-100 animate-pulse" />}
          {sent !== null && sent.length === 0 && (
            <p className="p-4 rounded-2xl bg-white border border-dashed border-slate-300 text-sm text-slate-600">
              Nothing sent yet. Use &ldquo;Request for a client&rdquo; above.
            </p>
          )}
          <ul className="space-y-3">
            {(sent ?? []).map((r) => (
              <li key={r.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm" data-testid="agent-sent-request">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-500">{r.ref} · {formatDate(r.createdAt)}</p>
                  <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${REQUEST_STATUS_BADGE[r.status as RequestStatus] ?? "bg-slate-100 text-slate-700"}`}>
                    {REQUEST_STATUS_LABEL[r.status as RequestStatus] ?? r.status}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900">
                  {REQUEST_CATEGORY_LABEL[r.category as keyof typeof REQUEST_CATEGORY_LABEL] || r.category} in {r.place}
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  {r.clientLabel ? `For ${r.clientLabel} · ` : ""}{r.guests} traveler{r.guests === 1 ? "" : "s"}
                  {r.startDate ? ` · ${formatDateRange(r.startDate, r.endDate)}` : " · dates flexible"}
                </p>
                <p className="text-sm text-slate-800 mt-2" data-testid="agent-sent-replies">{partnerRepliesLine(r.partnerReplies)}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

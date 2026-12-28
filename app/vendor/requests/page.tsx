"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Loading from "@/app/components/atoms/Loading";
import { useMyVendorId } from "@/hooks/useMyVendorId";
import { REQUEST_CATEGORY_LABEL, answerServiceRequest, getVendorOpenRequests } from "@/services/serviceRequestService";
import { REGIONS } from "@/services/partnershipService";
import { toApiUiError } from "@/utils/apiErrors";
import { formatDate } from "@/utils/vendorStage";

/**
 * Traveler requests in the vendor's own service cities (for a travel agency,
 * also every place in the regions it works in). The vendor sees what
 * is needed, never who asked. "I can serve this" only tells the Pahari Yatri
 * team, which then connects the two through a normal listing and booking.
 */
export default function VendorRequestsPage() {
  const { vendorId, resolving } = useMyVendorId();
  const [rows, setRows] = useState<any[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [regions, setRegions] = useState<string[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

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

  const answer = async (id: number, canServe: boolean) => {
    setBusy(id);
    setError(null);
    try {
      const out = await answerServiceRequest(id, canServe);
      setRows((r) => r.map((x) => (x.id === id ? { ...x, myAnswer: { canServe: out.canServe, note: out.note } } : x)));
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
      </header>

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

      <ul className="space-y-3 pb-16">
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
                {r.startDate ? ` · ${formatDate(r.startDate)}${r.endDate ? ` – ${formatDate(r.endDate)}` : ""}` : " · dates flexible"}
                {d.from || d.to ? ` · ${d.from || "?"} → ${d.to || "?"}${d.tripType === "return" ? " (return)" : ""}` : ""}
                {d.rooms ? ` · ${d.rooms} room${d.rooms === 1 ? "" : "s"}` : ""}
                {d.plan?.destinations?.length ? ` · trip: ${d.plan.destinations.join(" → ")}` : ""}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" disabled={busy === r.id} onClick={() => answer(r.id, true)} data-testid="vendor-can-serve"
                  className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold ${ans?.canServe === true ? "bg-emerald-700 text-white" : "border border-emerald-600 text-emerald-800"} disabled:opacity-50`}>
                  {ans?.canServe === true ? "✓ You can serve this" : "I can serve this"}
                </button>
                <button type="button" disabled={busy === r.id} onClick={() => answer(r.id, false)}
                  className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold ${ans?.canServe === false ? "bg-slate-800 text-white" : "border border-slate-300 text-slate-700"} disabled:opacity-50`}>
                  Not me
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

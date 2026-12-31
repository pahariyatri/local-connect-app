"use client";

import { isAdminVerified, publicInfoNote } from "@/utils/verified";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import Loading from "@/app/components/atoms/Loading";
import { useMyVendorId } from "@/hooks/useMyVendorId";
import { DirectoryRow, REGIONS, TYPE_LABEL, getPartnerDirectory, regionLabel, requestPartnership } from "@/services/partnershipService";
import { toApiUiError } from "@/utils/apiErrors";

const TYPES = ["hotel", "transport", "adventure", "restaurant", "agency"];

/** Find verified businesses by region and type, and send a partner request. */
export default function FindPartnersPage() {
  const { vendorId, resolving } = useMyVendorId();
  const [region, setRegion] = useState("");
  const [type, setType] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<DirectoryRow[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  // M8: region/type chips took ~300px above the first partner at 390px;
  // they now sit behind one "Filters" button next to the search box.
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Only the newest request may update the list: a slow earlier response
  // (e.g. before a filter was tapped) must not overwrite newer results.
  const seq = useRef(0);
  const load = useCallback(async () => {
    const mine = ++seq.current;
    setState("loading");
    try {
      const next = await getPartnerDirectory({ region, type, q: q.trim() });
      if (mine !== seq.current) return;
      setRows(next);
      setState("ready");
    } catch (err) {
      if (mine !== seq.current) return;
      setError(toApiUiError(err, "Could not load partners.").message);
      setState("error");
    }
  }, [region, type, q]);

  useEffect(() => {
    if (!vendorId) return;
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [vendorId, load]);

  const ask = async (id: string) => {
    setBusy(id);
    setError(null);
    try {
      const p = await requestPartnership(id);
      setRows((r) => r.map((x) => (x.vendor.id === id ? { ...x, link: { id: p.id, status: p.status, direction: "sent" } } : x)));
    } catch (err) {
      setError(toApiUiError(err, "Could not send the request.").message);
    } finally {
      setBusy(null);
    }
  };

  if (resolving) return <Loading />;
  if (!vendorId) {
    return (
      <div className="max-w-md mx-auto text-center py-20 px-4">
        <h1 className="text-xl font-bold text-slate-900 mb-2">No business profile yet</h1>
        <Link href="/vendor/onboarding" className="text-sm font-semibold text-emerald-700 underline">Start onboarding</Link>
      </div>
    );
  }

  const chip = (on: boolean) =>
    `min-h-[44px] px-4 rounded-full text-sm font-semibold border ${on ? "bg-emerald-700 text-white border-emerald-700" : "bg-white text-slate-700 border-slate-300"}`;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pb-16" data-testid="find-partners">
      <header className="mb-5">
        <Link href="/vendor/partnerships" className="-my-2 inline-flex min-h-11 items-center text-sm font-semibold text-emerald-700">← My network</Link>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 mt-2">Find partners</h1>
        <p className="text-sm text-slate-600 mt-1">Only businesses verified by Pahari Yatri are listed. Your business must be verified to send a request.</p>
      </header>

      <div className="mb-5">
        <div className="flex gap-2">
          <label htmlFor="partner-search" className="sr-only">Search by name</label>
          <input id="partner-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name"
            className="min-w-0 flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-base" />
          <button type="button" onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen} aria-controls="partner-filters"
            data-testid="partner-filters-toggle"
            className={`shrink-0 min-h-[44px] px-4 rounded-xl text-sm font-semibold border ${region || type ? "bg-emerald-700 text-white border-emerald-700" : "bg-white text-slate-700 border-slate-300"}`}>
            Filters{region || type ? ` (${(region ? 1 : 0) + (type ? 1 : 0)})` : ""}
          </button>
        </div>
        {(region || type) && !filtersOpen && (
          <p className="mt-2 text-xs text-slate-600" data-testid="partner-filters-summary">
            {[region ? regionLabel(region) : null, type ? TYPE_LABEL[type] || type : null].filter(Boolean).join(" · ")}
          </p>
        )}
        {filtersOpen && (
          <div id="partner-filters" className="space-y-3 mt-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Region">
              <button type="button" className={chip(!region)} onClick={() => setRegion("")}>All regions</button>
              {REGIONS.map((r) => <button key={r.id} type="button" className={chip(region === r.id)} onClick={() => setRegion(r.id)}>{r.label}</button>)}
            </div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Type">
              <button type="button" className={chip(!type)} onClick={() => setType("")}>All types</button>
              {TYPES.map((t) => <button key={t} type="button" className={chip(type === t)} onClick={() => setType(t)}>{TYPE_LABEL[t]}</button>)}
            </div>
          </div>
        )}
      </div>

      {error && <p role="alert" className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}
      {state === "loading" && <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-2xl bg-white border border-slate-100 animate-pulse" />)}</div>}

      {state === "ready" && rows.length === 0 && (
        <div className="text-center py-14 bg-white rounded-3xl border border-dashed border-slate-300">
          <p className="text-base font-bold text-slate-900">No verified businesses here yet</p>
          <p className="text-sm text-slate-600 mt-1">We add businesses only after we verify them. Try another region or type.</p>
        </div>
      )}

      <ul className="space-y-3">
        {state === "ready" && rows.map(({ vendor: v, link }) => (
          <li key={v.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm" data-testid="partner-directory-row">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900">{v.businessName}</h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {v.types.map((t) => TYPE_LABEL[t] || t).join(" · ")}
                  {v.regions.length ? ` · ${v.regions.map(regionLabel).join(", ")}` : ""}
                </p>
              </div>
              {/* Only the admin-set verification (R4-VERIFIED), never hardcoded. */}
              {isAdminVerified(v) && (
                <span className="shrink-0 text-[11px] font-semibold rounded-full px-2.5 py-1 bg-emerald-100 text-emerald-800" data-testid="partner-verified">Verified</span>
              )}
            </div>
            <p className="text-sm text-slate-700 mt-2 line-clamp-2">{v.description}</p>
            {/* Pre-built profile: the "listed from public information" note stays visible past the 2-line cut. */}
            {publicInfoNote(v.description) && (
              <p className="text-xs text-slate-500 mt-1" data-testid="partner-public-info-note">{publicInfoNote(v.description)}</p>
            )}
            {/^https?:\/\//i.test(v.agencyProfile?.website || "") && (
              <a href={v.agencyProfile!.website} target="_blank" rel="noopener noreferrer nofollow" className="text-xs font-semibold text-emerald-700 underline mt-1 inline-block">
                Website
              </a>
            )}
            <div className="mt-3">
              {link ? (
                <span className="inline-flex min-h-[44px] items-center px-4 rounded-xl text-sm font-semibold bg-slate-100 text-slate-700">
                  {link.status === "Active" ? "Partner" : link.direction === "sent" ? "Request sent" : "They sent you a request"}
                </span>
              ) : (
                <button type="button" disabled={busy === v.id} onClick={() => ask(v.id)} data-testid="partner-request"
                  className="min-h-[44px] px-4 rounded-xl text-sm font-semibold bg-emerald-700 text-white disabled:opacity-50">
                  Add to network
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

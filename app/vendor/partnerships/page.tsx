"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import Loading from "@/app/components/atoms/Loading";
import { PartnerBooking, PartnerPriceAgreement, RateNotes } from "./PartnerTools";
import { useMyVendorId } from "@/hooks/useMyVendorId";
import {
  Partnership,
  TYPE_LABEL,
  endPartnership,
  getMyPartnerships,
  regionLabel,
  respondPartnership,
} from "@/services/partnershipService";
import { toApiUiError } from "@/utils/apiErrors";
import { formatDate } from "@/utils/date";

/**
 * My network: partner requests received and sent, and active partners.
 * Agents (vendors that sell trips) and suppliers (stays, cabs, guides) use the
 * same screen. Rates are plain notes each side writes for the other; nothing is
 * computed, discounted or shown as a percentage.
 */
export default function PartnershipsPage() {
  const { vendorId, resolving } = useMyVendorId();
  const [rows, setRows] = useState<Partnership[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [confirmEnd, setConfirmEnd] = useState<number | null>(null);

  const load = useCallback(async () => {
    setState("loading");
    try {
      setRows(await getMyPartnerships());
      setState("ready");
    } catch (err) {
      setError(toApiUiError(err, "Could not load your network.").message);
      setState("error");
    }
  }, []);

  useEffect(() => { if (vendorId) load(); }, [vendorId, load]);

  const act = async (id: number, fn: () => Promise<Partnership>) => {
    setBusy(id);
    setError(null);
    try {
      const out = await fn();
      setRows((r) => r.map((x) => (x.id === id ? out : x)));
      setConfirmEnd(null);
    } catch (err) {
      setError(toApiUiError(err, "Could not save that.").message);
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

  const received = rows.filter((r) => r.direction === "received" && r.status === "Pending");
  const active = rows.filter((r) => r.status === "Active");
  const sent = rows.filter((r) => r.direction === "sent" && r.status === "Pending");

  const card = (p: Partnership, actions: React.ReactNode) => (
    <li key={p.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm" data-testid="partnership-row">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-bold text-slate-900 truncate">{p.partner.businessName}</h3>
          <p className="text-xs text-slate-600 mt-0.5">
            {p.partner.types.map((t) => TYPE_LABEL[t] || t).join(" · ")}
            {p.partner.regions.length ? ` · ${p.partner.regions.map(regionLabel).join(", ")}` : ""}
          </p>
        </div>
        <span className={`shrink-0 text-[11px] font-semibold rounded-full px-2.5 py-1 ${p.status === "Active" ? "bg-emerald-100 text-emerald-800" : "bg-amber-50 text-amber-800"}`}>
          {p.status === "Active" ? "Partner" : p.direction === "sent" ? "Waiting" : "New request"}
        </span>
      </div>
      {p.note && <p className="text-sm text-slate-700 mt-2 bg-slate-50 rounded-xl p-2.5">&ldquo;{p.note}&rdquo;</p>}
      {p.status === "Active" && (
        <p className="text-xs text-slate-600 mt-2">
          Partner since {formatDate(p.startDate || p.createdAt)}
        </p>
      )}
      {p.status === "Active" && <PartnerPriceAgreement p={p} onSaved={(next) => setRows((r) => r.map((x) => (x.id === next.id ? next : x)))} />}
      {p.status === "Active" && <RateNotes p={p} onSaved={(next) => setRows((r) => r.map((x) => (x.id === next.id ? next : x)))} />}
      <div className="mt-3 flex flex-wrap items-center gap-2">{actions}</div>
    </li>
  );

  const btn = "min-h-[44px] px-4 rounded-xl text-sm font-semibold disabled:opacity-50";

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pb-16" data-testid="vendor-network">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">My network</h1>
          <p className="text-sm text-slate-600 mt-1">Verified local businesses and travel agents you work with. Keep requests and partners here, in one place.</p>
        </div>
        <Link href="/vendor/partnerships/add" data-testid="find-partners-link"
          className="inline-flex min-h-[44px] items-center px-5 rounded-xl bg-emerald-700 text-white text-sm font-semibold">
          Find partners
        </Link>
      </header>

      {error && <p role="alert" className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}
      {state === "loading" && <div className="space-y-3">{[0, 1].map((i) => <div key={i} className="h-24 rounded-2xl bg-white border border-slate-100 animate-pulse" />)}</div>}

      {state === "ready" && rows.filter((r) => r.status !== "Terminated").length === 0 && (
        <div className="text-center py-14 bg-white rounded-3xl border border-dashed border-slate-300">
          <p className="text-base font-bold text-slate-900">No partners yet</p>
          <p className="text-sm text-slate-600 mt-1 mb-5">Find verified stays, cabs, guides and agents by region and send a request.</p>
          <Link href="/vendor/partnerships/add" className="inline-flex min-h-[44px] items-center px-5 rounded-xl bg-emerald-700 text-white text-sm font-semibold">Find partners</Link>
        </div>
      )}

      {received.length > 0 && (
        <section className="mb-8">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Requests for you ({received.length})</h2>
          <ul className="space-y-3">
            {received.map((p) => card(p, <>
              <button type="button" disabled={busy === p.id} onClick={() => act(p.id, () => respondPartnership(p.id, true))} data-testid="partnership-accept"
                className={`${btn} bg-emerald-700 text-white`}>Accept</button>
              <button type="button" disabled={busy === p.id} onClick={() => act(p.id, () => respondPartnership(p.id, false))}
                className={`${btn} border border-slate-300 text-slate-700`}>Decline</button>
            </>))}
          </ul>
        </section>
      )}

      {active.length > 0 && (
        <section className="mb-8">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Partners ({active.length})</h2>
          <ul className="space-y-3">
            {active.map((p) => card(p, <>
              <PartnerBooking p={p} />
              {confirmEnd === p.id ? (
                <div role="group" aria-label="Confirm ending this partnership" className="flex flex-wrap items-center gap-2" data-testid="partnership-end-confirm">
                  <span className="text-sm text-slate-800">End this partnership? You can send a new request later.</span>
                  <button type="button" disabled={busy === p.id} onClick={() => act(p.id, () => endPartnership(p.id))} data-testid="partnership-end-yes"
                    className={`${btn} bg-red-700 text-white`}>Yes, end</button>
                  <button type="button" disabled={busy === p.id} onClick={() => setConfirmEnd(null)} data-testid="partnership-end-keep"
                    className={`${btn} border border-slate-300 text-slate-700`}>Keep partner</button>
                </div>
              ) : (
                <button type="button" disabled={busy === p.id} onClick={() => setConfirmEnd(p.id)} data-testid="partnership-end"
                  className={`${btn} text-slate-600 underline`}>End</button>
              )}
            </>))}
          </ul>
        </section>
      )}

      {sent.length > 0 && (
        <section className="mb-8">
          <h2 className="text-sm font-bold text-slate-900 mb-3">Sent, waiting for an answer ({sent.length})</h2>
          <ul className="space-y-3">
            {sent.map((p) => card(p, (
              <button type="button" disabled={busy === p.id} onClick={() => act(p.id, () => endPartnership(p.id))}
                className={`${btn} border border-slate-300 text-slate-700`}>Cancel request</button>
            )))}
          </ul>
        </section>
      )}
    </div>
  );
}

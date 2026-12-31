"use client";

import { useCallback, useEffect, useState } from "react";
import { adminCreateClaimLink, adminListPrebuiltVendors } from "@/services/prebuiltVendorService";
import Pagination from "../../components/molecules/Pagination";
import { toApiUiError } from "@/utils/apiErrors";
import { formatDate } from "@/utils/vendorStage";
import { serviceReviewLabel } from "@/lib/status-labels";

/**
 * Pre-built vendor profiles (DECISION_LOG 2026-12-14): researched businesses
 * imported as unverified DRAFTS. They are never public. On the call, create a
 * claim link bound to the vendor's own phone and share it with them. The
 * vendor claims, edits, adds photos and prices, and submits; approve in the
 * Vendor & service queue.
 */
const PAGE_SIZE = 20;

export default function AdminPrebuiltVendors() {
  const [rows, setRows] = useState<any[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [onlyUnclaimed, setOnlyUnclaimed] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [phone, setPhone] = useState<Record<string, string>>({});
  const [links, setLinks] = useState<Record<string, { url: string; expiresInDays: number; phoneLast4: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState("loading");
    try {
      const res = await adminListPrebuiltVendors({ page, limit: PAGE_SIZE, q: term });
      setRows(res.data); setTotal(res.total); setState("ready");
    }
    catch (err) { setError(toApiUiError(err, "Could not load pre-built vendors.").message); setState("error"); }
  }, [page, term]);
  useEffect(() => { load(); }, [load]);

  // Search runs on the server; wait for a pause in typing before asking.
  useEffect(() => {
    const t = setTimeout(() => { setPage(1); setTerm(q); }, 350);
    return () => clearTimeout(t);
  }, [q]);

  const filtered = rows.filter((r) => !onlyUnclaimed || !r.claimedAt);

  const makeLink = async (id: string) => {
    setBusy(id); setError(null);
    try {
      const out = await adminCreateClaimLink(id, phone[id] || "");
      setLinks((m) => ({ ...m, [id]: out }));
      setRows((list) => list.map((r) => (r.id === id ? { ...r, claimLink: { phoneLast4: out.phoneLast4, expiresAt: new Date(Date.now() + out.expiresInDays * 86400000).toISOString(), usedAt: null } } : r)));
    } catch (err) { setError(toApiUiError(err, "Could not create the claim link.").message); }
    finally { setBusy(null); }
  };

  const copy = async (id: string, url: string) => {
    try { await navigator.clipboard.writeText(url); setCopied(id); setTimeout(() => setCopied(null), 2000); } catch { /* clipboard blocked: the link stays visible */ }
  };

  const claimed = rows.filter((r) => r.claimedAt).length;

  return (
    <div className="space-y-5" data-testid="admin-prebuilt-vendors">
      <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6">
        <p className="text-sm text-slate-700">
          <strong>{total}</strong> pre-built profiles{term ? " match" : ""} · <strong>{claimed}</strong> claimed on this page. Drafts are <strong>not public</strong>.
          On the call: confirm details, enter the vendor&apos;s own login number, create the link, and send it to them yourself.
        </p>
        <div className="mt-4 flex flex-col sm:flex-row gap-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, town, route, category…" className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm" data-testid="prebuilt-search" />
          <label className="flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" className="h-4 w-4 accent-emerald-700" checked={onlyUnclaimed} onChange={(e) => setOnlyUnclaimed(e.target.checked)} /> Unclaimed only</label>
        </div>
      </section>

      {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}
      {state === "loading" && <div className="h-24 rounded-2xl bg-slate-100 animate-pulse" />}
      {state === "ready" && filtered.length === 0 && <p className="text-sm text-slate-600">No pre-built vendors match.</p>}

      <ul className="space-y-3">
        {filtered.map((r) => {
          const rs = r.research || {};
          const isOpen = open === r.id;
          const link = links[r.id];
          return (
            <li key={r.id} className="bg-white border border-slate-200 rounded-2xl p-4" data-testid="prebuilt-row">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-500">{r.leadRef} · {rs.route || rs.location || "—"}{rs.tier ? ` · tier ${rs.tier}` : ""}</p>
                  <p className="text-base font-bold text-slate-900 break-words">{r.businessName}</p>
                  <p className="text-xs text-slate-600">{(r.services || []).map((s: any) => `${s.subcategory ?? "—"} · ${s.city ?? "—"} · ${serviceReviewLabel(s.reviewStatus)}`).join(" | ")}</p>
                </div>
                <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${r.claimedAt ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>
                  {r.claimedAt ? `Claimed ${formatDate(r.claimedAt)}` : "Unclaimed draft"}
                </span>
              </div>
              <button type="button" onClick={() => setOpen(isOpen ? null : r.id)} className="mt-2 text-xs font-semibold text-emerald-800 underline">{isOpen ? "Hide details" : "Preview & claim link"}</button>

              {isOpen && (
                <div className="mt-3 space-y-3 border-t border-slate-100 pt-3" data-testid="prebuilt-preview">
                  <p className="text-sm text-slate-700 whitespace-pre-line">{r.description}</p>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs text-slate-700">
                    {rs.rating_summary && <div><dt className="inline text-slate-500">Ratings: </dt><dd className="inline">{rs.rating_summary}</dd></div>}
                    {rs.latest_review_date && <div><dt className="inline text-slate-500">Latest review: </dt><dd className="inline">{rs.latest_review_date}</dd></div>}
                    {rs.intl_guest_signal && <div><dt className="inline text-slate-500">International guests: </dt><dd className="inline">{rs.intl_guest_signal}{rs.intl_evidence ? ` (${rs.intl_evidence})` : ""}</dd></div>}
                    {rs.route_note && <div className="sm:col-span-2"><dt className="inline text-slate-500">Route note: </dt><dd className="inline">{rs.route_note}</dd></div>}
                    {rs.theme_reason && <div className="sm:col-span-2"><dt className="inline text-slate-500">Why it fits: </dt><dd className="inline">{rs.theme_reason}</dd></div>}
                    {[rs.website, rs.instagram_url, rs.facebook_url].filter((u: string) => u && /^https?:\/\//.test(u)).map((u: string) => (
                      <div key={u} className="sm:col-span-2"><a href={u} target="_blank" rel="noopener noreferrer" className="text-emerald-800 underline break-all">{u}</a></div>
                    ))}
                  </dl>

                  {!r.claimedAt && (
                    <div className="rounded-xl bg-slate-50 p-3 space-y-2">
                      <label className="block text-xs font-semibold text-slate-700">Vendor&apos;s login mobile (they will sign in with this number)
                        <input inputMode="tel" value={phone[r.id] || ""} onChange={(e) => setPhone((m) => ({ ...m, [r.id]: e.target.value }))} placeholder="10-digit number" className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm" data-testid="prebuilt-claim-phone" />
                      </label>
                      <button type="button" disabled={busy === r.id || (phone[r.id] || "").replace(/\D/g, "").length < 10} onClick={() => makeLink(r.id)} className="min-h-[44px] px-4 rounded-xl bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50" data-testid="prebuilt-create-link">
                        {busy === r.id ? "Creating…" : r.claimLink && !r.claimLink.usedAt ? "Create a new link (old one stops working)" : "Create claim link"}
                      </button>
                      {r.claimLink && !link && <p className="text-xs text-slate-600">Last link: number ending {r.claimLink.phoneLast4}, expires {formatDate(r.claimLink.expiresAt)}.</p>}
                      {link && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3" data-testid="prebuilt-claim-link">
                          <p className="text-xs text-emerald-900 mb-1">Send this to the vendor (works once, {link.expiresInDays} days, only for the number ending {link.phoneLast4}). Shown only now.</p>
                          <p className="text-xs font-mono break-all text-slate-900">{link.url}</p>
                          <button type="button" onClick={() => copy(r.id, link.url)} className="mt-2 min-h-[40px] px-3 rounded-lg border border-emerald-600 text-xs font-semibold text-emerald-900">{copied === r.id ? "Copied" : "Copy link"}</button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {Math.ceil(total / PAGE_SIZE) > 1 && <Pagination totalItems={total} itemsPerPage={PAGE_SIZE} currentPage={page} onPageChange={setPage} />}
    </div>
  );
}

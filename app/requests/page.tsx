"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  REQUEST_CATEGORY_LABEL,
  REQUEST_STATUS_BADGE,
  REQUEST_STATUS_LABEL,
  cancelServiceRequest,
  getMyServiceRequests,
  type RequestStatus,
} from "@/services/serviceRequestService";
import { toApiUiError } from "@/utils/apiErrors";
import { formatDate } from "@/utils/date";
import { PARTNER_REPLIED_BADGE, PARTNER_REPLIED_LABEL, partnerReplied } from "@/utils/requestStatus";

const OPEN: RequestStatus[] = ["new", "reviewing", "checking_vendors"];

export default function MyRequestsPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => {
    setState("loading");
    try {
      setRows(await getMyServiceRequests());
      setState("ready");
    } catch (err) {
      setError(toApiUiError(err, "We could not load your requests.").message);
      setState("error");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const withdraw = async (id: number) => {
    setBusy(id);
    try {
      const updated = await cancelServiceRequest(id);
      setRows((r) => r.map((x) => (x.id === id ? { ...x, ...updated } : x)));
    } catch (err) {
      setError(toApiUiError(err, "Could not withdraw this request.").message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 pb-24" data-testid="my-requests">
      <p className="text-xs font-semibold text-emerald-700">Requests</p>
      <h1 className="text-2xl sm:text-3xl font-black text-slate-900">My requests</h1>
      <p className="text-sm text-slate-600 mt-1">Services you asked for that we don't list yet. Our team updates the status here.</p>

      {error && <p role="alert" className="mt-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}

      {state === "loading" && <div className="mt-6 space-y-3">{[0, 1].map((i) => <div key={i} className="h-28 rounded-2xl bg-white border border-slate-100 animate-pulse" />)}</div>}

      {state === "ready" && rows.length === 0 && (
        <div className="mt-6 text-center py-14 bg-white rounded-3xl border border-dashed border-slate-300">
          <p className="text-base font-bold text-slate-900">No requests yet</p>
          <p className="text-sm text-slate-600 mt-1 mb-5">If Explore has nothing for a place, you can request it from there.</p>
          <Link href="/explore" className="inline-flex min-h-[44px] items-center px-5 rounded-xl bg-emerald-700 text-white text-sm font-semibold">Go to Explore</Link>
        </div>
      )}

      {state === "ready" && rows.length > 0 && (
        <ul className="mt-6 space-y-3">
          {rows.map((r) => {
            const status = r.status as RequestStatus;
            return (
              <li key={r.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm" data-testid="my-request">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-500">{r.ref} · {formatDate(r.createdAt)}</p>
                    <h2 className="text-base font-bold text-slate-900 break-words">
                      {REQUEST_CATEGORY_LABEL[r.category as keyof typeof REQUEST_CATEGORY_LABEL] || r.category} in {r.place || "—"}
                    </h2>
                    <p className="text-xs text-slate-600 mt-1">
                      {r.guests} traveler{r.guests === 1 ? "" : "s"}
                      {r.startDate ? ` · ${formatDate(r.startDate)}${r.endDate ? ` – ${formatDate(r.endDate)}` : ""}` : ""}
                      {r.flexibleDates ? " · flexible" : ""}
                    </p>
                  </div>
                  <span className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold ${partnerReplied(r) ? PARTNER_REPLIED_BADGE : REQUEST_STATUS_BADGE[status] || "bg-slate-100 text-slate-700"}`} data-testid="my-request-status">
                    {partnerReplied(r) ? PARTNER_REPLIED_LABEL : REQUEST_STATUS_LABEL[status] || status}
                  </span>
                </div>
                {r.matchedService && (
                  <Link href={`/explore?q=${encodeURIComponent(r.matchedService.name)}`} className="mt-3 inline-flex min-h-[40px] items-center rounded-xl bg-emerald-50 px-3 text-sm font-semibold text-emerald-800">
                    Option found: {r.matchedService.name} →
                  </Link>
                )}
                {OPEN.includes(status) && (
                  <button type="button" disabled={busy === r.id} onClick={() => withdraw(r.id)} className="mt-3 min-h-[40px] px-3 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 disabled:opacity-50">
                    {busy === r.id ? "Withdrawing…" : "Withdraw request"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}

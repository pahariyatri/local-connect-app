"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  REQUEST_CATEGORY_LABEL,
  REQUEST_STATUS_BADGE,
  REQUEST_STATUS_LABEL,
  adminDemandSummary,
  adminListServiceRequests,
  adminUpdateServiceRequest,
  type RequestStatus,
} from "@/services/serviceRequestService";
import { toApiUiError } from "@/utils/apiErrors";
import { ApiClientError } from "@/lib/apiClient";
import { formatDate } from "@/utils/date";
import { searchDiscoveryServices } from "@/services/searchService";
import { createManualBooking } from "@/services/adminService";
import Modal from "../../components/atoms/Modal";
import Input from "../../components/atoms/Input";
import Textarea from "../../components/atoms/Textarea";
import Button from "../../components/atoms/Button";
import Typography from "../../components/atoms/Typography";
import { formatINRWithSymbol } from "@/utils/price";

/**
 * Pick the matching service by name from PUBLIC discovery: it only returns
 * approved services of verified vendors, which is exactly what may be offered
 * to a traveler (the API re-checks this).
 */
function ServicePicker({ current, onPick }: { current: { id: number; name: string } | null; onPick: (s: { id: number; name: string } | null) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<{ id: number; name: string; city: string | null }[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults([]); return; }
    let cancelled = false;
    setLoading(true);
    const t = setTimeout(() => {
      searchDiscoveryServices({ q: term, limit: 8, page: 1 } as any)
        .then((r: any) => { if (!cancelled) setResults((r?.services || []).map((x: any) => ({ id: Number(x.id), name: x.name, city: x.location?.city ?? null }))); })
        .catch(() => { if (!cancelled) setResults([]); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q]);
  return (
    <div className="relative">
      {current ? (
        <div className="mt-1 flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 text-sm">
          <span className="font-semibold text-emerald-900">#{current.id} {current.name}</span>
          <button type="button" onClick={() => onPick(null)} className="text-xs font-semibold text-slate-700 underline">Change</button>
        </div>
      ) : (
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search approved services by name…" data-testid="admin-service-picker"
          className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm" />
      )}
      {!current && q.trim().length >= 2 && (
        <ul className="absolute z-20 left-0 right-0 mt-1 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
          {loading && <li className="px-3 py-2 text-xs text-slate-500">Searching…</li>}
          {!loading && results.length === 0 && <li className="px-3 py-2 text-xs text-slate-500">No approved service matches.</li>}
          {results.map((x) => (
            <li key={x.id}>
              <button type="button" onClick={() => { onPick({ id: x.id, name: x.name }); setQ(""); }} className="w-full min-h-[40px] px-3 text-left text-sm hover:bg-slate-50">
                #{x.id} {x.name}{x.city ? <span className="text-slate-500"> · {x.city}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const STATUSES: RequestStatus[] = ["new", "reviewing", "checking_vendors", "matched", "no_supply", "cancelled_by_traveler", "spam"];
const DETAIL_LABEL: Record<string, string> = { from: "Pickup", to: "Drop", tripType: "Trip", rooms: "Rooms" };
const maskPhone = (p?: string | null) => (p && p.length >= 4 ? `+91 ******${p.slice(-4)}` : "—");

/**
 * Admin queue for traveler service requests + a demand table (place × category).
 * Contacting providers stays manual: the founder sends messages; this screen
 * only tracks status. A "matched" request must link an APPROVED service (the
 * API enforces it).
 */
/**
 * Create a booking for the traveller who sent this request. The picker only
 * offers PUBLIC discovery results (approved services of verified vendors) and
 * the API re-checks both. The vendor confirms first; the traveller then pays the reservation fee.
 */
function ManualBookingModal({ request, onClose, onCreated }: { request: any; onClose: () => void; onCreated: (bookingId: number) => void }) {
  const t = request.traveler || {};
  const [service, setService] = useState<{ id: number; name: string } | null>(request.matchedService ? { id: request.matchedService.id, name: request.matchedService.name } : null);
  const [phone, setPhone] = useState<string>(t.phone || "");
  const [name, setName] = useState<string>([t.firstName, t.lastName].filter(Boolean).join(" "));
  const [from, setFrom] = useState<string>(request.startDate || "");
  const [to, setTo] = useState<string>(request.endDate || "");
  const [guests, setGuests] = useState<string>(String(request.guests || 1));
  const [quantity, setQuantity] = useState("1");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // One idempotency key per modal open + double-submit guard.
  const idemKey = useRef<string>(typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const submitting = useRef(false);

  const ready = !!service && phone.trim().length >= 8 && !!from && Number(guests) >= 1 && Number(quantity) >= 1;
  const submit = async () => {
    if (!service || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setErr(null);
    try {
      const out = await createManualBooking({
        idempotencyKey: idemKey.current,
        serviceRequestId: request.id,
        serviceId: service.id,
        travellerPhone: phone.trim(),
        travellerName: name.trim() || undefined,
        travelDate: from,
        endDate: to || undefined,
        guestCount: Number(guests),
        quantity: Number(quantity),
        note: note.trim() || undefined,
      });
      onCreated(out.bookingId);
    } catch (e) {
      // Admin-only surface: the backend's 4xx reason (e.g. "Service is not approved") is what the admin needs.
      if (e instanceof ApiClientError && e.statusCode >= 400 && e.statusCode < 500 && e.statusCode !== 401 && e.statusCode !== 429) {
        setErr(e.details?.length ? e.details.join(" · ") : e.message || "Could not create the booking.");
      } else {
        setErr(toApiUiError(e, "Could not create the booking.").message);
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal isOpen onClose={onClose}>
      <div className="max-h-[80vh] overflow-y-auto space-y-3 pr-1" data-testid="admin-manual-booking">
        <Typography variant="h3" className="text-base font-black text-slate-900 pr-6">Create booking · {request.ref}</Typography>
        <p className="text-xs text-slate-600">Vendor confirms first. Then the traveller pays the reservation fee from their booking page; unpaid bookings expire.</p>
        <div className="text-xs font-semibold text-slate-700">Service (verified vendors, approved services)
          <ServicePicker current={service} onPick={setService} />
        </div>
        <Input label="Traveller phone" name="mb-phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <Input label="Traveller name" name="mb-name" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="From" name="mb-from" type="date" value={from} onChange={(e) => {
            const v = e.target.value;
            setFrom(v);
            if (v && to && to < v) {
              const d = new Date(`${v}T00:00:00Z`);
              d.setUTCDate(d.getUTCDate() + 1);
              setTo(d.toISOString().slice(0, 10));
            }
          }} />
          <Input label="To (optional)" name="mb-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          <Input label="Guests" name="mb-guests" type="number" inputMode="numeric" value={guests} onChange={(e) => setGuests(e.target.value)} />
          <Input label="Units (rooms / vehicles)" name="mb-qty" type="number" inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
        </div>
        <Textarea label="Note for the vendor" name="mb-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        {err && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{err}</p>}
        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
          <Button type="button" onClick={onClose} className="min-h-[44px] bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-4 rounded-xl text-xs">Cancel</Button>
          <Button type="button" disabled={!ready || busy} onClick={submit} className="min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 rounded-xl text-xs disabled:opacity-50" data-testid="admin-manual-booking-submit">
            {busy ? "Creating…" : "Create booking"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export default function AdminServiceRequests() {
  const [filter, setFilter] = useState<"" | RequestStatus>("");
  const [rows, setRows] = useState<any[]>([]);
  const [demand, setDemand] = useState<any[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<number, { status?: RequestStatus; adminNotes?: string; matched?: { id: number; name: string } | null }>>({});
  const [saving, setSaving] = useState<number | null>(null);
  const [revealPhone, setRevealPhone] = useState<Record<number, boolean>>({});
  const [bookingFor, setBookingFor] = useState<any | null>(null);

  const load = useCallback(async () => {
    setState("loading");
    setError(null);
    try {
      const [list, summary] = await Promise.all([adminListServiceRequests({ status: filter || undefined }), adminDemandSummary(30)]);
      setRows(list.data);
      setDemand(summary);
      setState("ready");
    } catch (err) {
      setError(toApiUiError(err, "Could not load service requests.").message);
      setState("error");
    }
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  const save = async (r: any) => {
    const e = edits[r.id] || {};
    setSaving(r.id);
    setError(null);
    try {
      const body: any = {};
      if (e.status && e.status !== r.status) body.status = e.status;
      if (e.adminNotes !== undefined && e.adminNotes !== (r.adminNotes || "")) body.adminNotes = e.adminNotes;
      if (e.matched !== undefined) body.matchedServiceId = e.matched ? e.matched.id : null;
      const updated = await adminUpdateServiceRequest(r.id, body);
      setRows((list) => list.map((x) => (x.id === r.id ? { ...x, ...updated } : x)));
      setEdits((m) => { const n = { ...m }; delete n[r.id]; return n; });
    } catch (err) {
      setError(toApiUiError(err, "Could not save.").message);
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="space-y-6" data-testid="admin-service-requests">
      <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6">
        <h2 className="text-base font-bold text-slate-900">Demand · last 30 days</h2>
        <p className="text-xs text-slate-600 mt-0.5 mb-4">Explicit traveler requests by place and category. Zero-result searches are under "Supply vs demand".</p>
        {demand.length === 0 ? (
          <p className="text-sm text-slate-600">No requests in the last 30 days.</p>
        ) : (
          <>
          {/* M9: on phones the six-column table was cut off at 390px —
              stacked rows there, the table from sm up. */}
          <ul className="sm:hidden divide-y divide-slate-100" data-testid="demand-list-mobile">
            {demand.map((d, i) => (
              <li key={i} className="py-3" data-testid="demand-row-mobile">
                <p className="text-sm font-semibold text-slate-900 [overflow-wrap:anywhere]">
                  {d.place} · <span className="font-normal text-slate-700">{REQUEST_CATEGORY_LABEL[d.category as keyof typeof REQUEST_CATEGORY_LABEL] || d.category}</span>
                </p>
                <dl className="mt-2 grid grid-cols-4 gap-2 text-center">
                  {([["Requests", d.total], ["Open", d.open], ["Matched", d.matched], ["Travelers", d.guests]] as const).map(([k, v]) => (
                    <div key={k} className="rounded-xl bg-slate-50 px-1 py-1.5">
                      <dt className="text-[11px] text-slate-500">{k}</dt>
                      <dd className="text-sm font-semibold text-slate-900">{v}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500"><th className="py-2 pr-3">Place</th><th className="py-2 pr-3">Category</th><th className="py-2 pr-3 text-right">Requests</th><th className="py-2 pr-3 text-right">Open</th><th className="py-2 pr-3 text-right">Matched</th><th className="py-2 text-right">Travelers</th></tr></thead>
              <tbody>
                {demand.map((d, i) => (
                  <tr key={i} className="border-t border-slate-100" data-testid="demand-row">
                    <td className="py-2 pr-3 font-semibold text-slate-900">{d.place}</td>
                    <td className="py-2 pr-3">{REQUEST_CATEGORY_LABEL[d.category as keyof typeof REQUEST_CATEGORY_LABEL] || d.category}</td>
                    <td className="py-2 pr-3 text-right">{d.total}</td>
                    <td className="py-2 pr-3 text-right">{d.open}</td>
                    <td className="py-2 pr-3 text-right">{d.matched}</td>
                    <td className="py-2 text-right">{d.guests}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h2 className="text-base font-bold text-slate-900">Requests</h2>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            Status
            <select value={filter} onChange={(e) => setFilter(e.target.value as any)} className="min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 text-sm">
              <option value="">All</option>
              {STATUSES.map((s) => <option key={s} value={s}>{REQUEST_STATUS_LABEL[s]}</option>)}
            </select>
          </label>
        </div>

        {error && <p role="alert" className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}
        {state === "loading" && <div className="h-24 rounded-2xl bg-slate-50 animate-pulse" />}
        {state === "ready" && rows.length === 0 && <p className="text-sm text-slate-600">No requests{filter ? " with this status" : ""}.</p>}

        <ul className="space-y-4">
          {rows.map((r) => {
            const e = edits[r.id] || {};
            const status = (e.status || r.status) as RequestStatus;
            const traveler = r.traveler || {};
            const dirty = Object.keys(e).length > 0;
            return (
              <li key={r.id} className="rounded-2xl border border-slate-200 p-4" data-testid="admin-request">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">{r.ref} · {formatDate(r.createdAt)} · via {String(r.source).replace(/_/g, " ")}</p>
                    <p className="text-base font-bold text-slate-900">{REQUEST_CATEGORY_LABEL[r.category as keyof typeof REQUEST_CATEGORY_LABEL] || r.category} in {r.place || "—"}</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {r.guests} traveler{r.guests === 1 ? "" : "s"}
                      {r.startDate ? ` · ${formatDate(r.startDate)}${r.endDate ? ` – ${formatDate(r.endDate)}` : ""}` : " · dates not given"}
                      {r.flexibleDates ? " · flexible" : ""}
                    </p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${REQUEST_STATUS_BADGE[r.status as RequestStatus]}`}>{REQUEST_STATUS_LABEL[r.status as RequestStatus] || r.status}</span>
                </div>

                <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
                  {r.requestedBy && (
                    <div className="sm:col-span-2" data-testid="admin-request-agent">
                      <dt className="inline text-slate-500">Sent by travel agent: </dt>
                      <dd className="inline font-semibold">{r.requestedBy.businessName || "Agent"}{r.clientLabel ? ` · for ${r.clientLabel}` : ""}</dd>
                    </div>
                  )}
                  <div><dt className="inline text-slate-500">{r.requestedBy ? "Agent account: " : "Traveler: "}</dt><dd className="inline font-semibold">{[traveler.firstName, traveler.lastName].filter(Boolean).join(" ") || "—"}</dd></div>
                  <div>
                    <dt className="inline text-slate-500">Phone: </dt>
                    <dd className="inline font-semibold">
                      {revealPhone[r.id] ? traveler.phone || "—" : maskPhone(traveler.phone)}{" "}
                      {traveler.phone && !revealPhone[r.id] && <button type="button" className="text-xs text-emerald-700 underline" onClick={() => setRevealPhone((m) => ({ ...m, [r.id]: true }))}>show</button>}
                    </dd>
                  </div>
                  <div><dt className="inline text-slate-500">Prefers: </dt><dd className="inline">{r.contactPreference === "in_app" ? "in-app updates" : r.contactPreference}</dd></div>
                  <div><dt className="inline text-slate-500">Consent to share (no phone): </dt><dd className="inline">{r.consentShareWithVendors ? "yes" : "no"}</dd></div>
                  {r.details && Object.keys(r.details).length > 0 && (
                    <div className="sm:col-span-2"><dt className="inline text-slate-500">Details: </dt><dd className="inline">{Object.entries(r.details).filter(([, v]) => v != null && v !== "").map(([k, v]) => `${DETAIL_LABEL[k] ?? k}: ${v === "one_way" ? "one way" : v === "return" ? "return trip" : v}`).join(" · ")}</dd></div>
                  )}
                  {r.notes && <div className="sm:col-span-2"><dt className="inline text-slate-500">Note: </dt><dd className="inline whitespace-pre-line">{r.notes}</dd></div>}
                  {Array.isArray(r.vendorChecks) && r.vendorChecks.length > 0 && (
                    <div className="sm:col-span-2" data-testid="admin-request-vendor-checks"><dt className="inline text-slate-500">Vendors answered: </dt>
                      <dd className="inline">{r.vendorChecks.map((c: any) => `${c.businessName} — ${c.canServe ? "can serve" : "not me"}${c.price ? `, ${formatINRWithSymbol(c.price)}` : ""}${c.note ? `, “${c.note}”` : ""}`).join(" · ")}</dd></div>
                  )}
                  {r.matchedService && <div className="sm:col-span-2"><dt className="inline text-slate-500">Matched: </dt><dd className="inline font-semibold">#{r.matchedService.id} {r.matchedService.name}</dd></div>}
                </dl>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-[1fr_1fr] gap-3">
                  <label className="text-xs font-semibold text-slate-700">Status
                    <select value={status} onChange={(ev) => setEdits((m) => ({ ...m, [r.id]: { ...e, status: ev.target.value as RequestStatus } }))} className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm" data-testid="admin-request-status">
                      {STATUSES.map((s) => <option key={s} value={s}>{REQUEST_STATUS_LABEL[s]}</option>)}
                    </select>
                  </label>
                  <div className="text-xs font-semibold text-slate-700">Matched service (approved only)
                    <ServicePicker
                      current={e.matched !== undefined ? e.matched : r.matchedService ? { id: r.matchedService.id, name: r.matchedService.name } : null}
                      onPick={(sel) => setEdits((m) => ({ ...m, [r.id]: { ...e, matched: sel } }))}
                    />
                  </div>
                  <label className="sm:col-span-2 text-xs font-semibold text-slate-700">Internal notes (who you contacted, outcome)
                    <textarea rows={2} maxLength={2000} value={e.adminNotes ?? r.adminNotes ?? ""} onChange={(ev) => setEdits((m) => ({ ...m, [r.id]: { ...e, adminNotes: ev.target.value } }))} className="mt-1 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm" />
                  </label>
                </div>
                <div className="mt-3 flex flex-wrap justify-end gap-2">
                  {r.details?.adminBookingId ? (
                    <a href={`/admin/dashboard?tab=payouts&booking=${r.details.adminBookingId}`} className="min-h-[44px] px-5 inline-flex items-center rounded-xl border border-emerald-300 text-emerald-800 text-sm font-semibold" data-testid="admin-request-booking-link">
                      Booking #{r.details.adminBookingId}
                    </a>
                  ) : (
                    !["cancelled_by_traveler", "spam"].includes(r.status) && (
                      <button type="button" onClick={() => setBookingFor(r)} className="min-h-[44px] px-5 rounded-xl border border-emerald-700 text-emerald-800 text-sm font-semibold" data-testid="admin-request-create-booking">
                        Create booking
                      </button>
                    )
                  )}
                  <button type="button" disabled={!dirty || saving === r.id} onClick={() => save(r)} className="min-h-[44px] px-5 rounded-xl bg-emerald-700 text-white text-sm font-semibold disabled:opacity-40" data-testid="admin-request-save">
                    {saving === r.id ? "Saving…" : "Save"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      {bookingFor && (
        <ManualBookingModal
          request={bookingFor}
          onClose={() => setBookingFor(null)}
          onCreated={(bookingId) => {
            void bookingId;
            void load();
            setBookingFor(null);
          }}
        />
      )}
    </div>
  );
}

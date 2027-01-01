"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import Modal from "@/app/components/atoms/Modal";
import Input from "@/app/components/atoms/Input";
import Textarea from "@/app/components/atoms/Textarea";
import {
  Partnership,
  PartnerServiceAvailability,
  getPartnerAvailability,
  sendPartnerBookingRequest,
  setMyRateNote,
  sharePartnerRates,
} from "@/services/partnershipService";
import { toApiUiError } from "@/utils/apiErrors";
import { formatINRWithSymbol, inventoryNoun } from "@/utils/price";
import { partnerPriceLine } from "@/utils/partnerPrice";
import { formatDate } from "@/utils/date";
import { addDaysToDateString, todayInIST } from "@/lib/travelDate";

const btn = "min-h-[44px] px-4 rounded-xl text-sm font-semibold disabled:opacity-50";
// Date-input values (YYYY-MM-DD) in India time, same as the API.
const today = () => todayInIST();
const addDays = (ymd: string, n: number) => addDaysToDateString(ymd, n);

/** Rate notes for one active partner: what I offer them, and what they offer me. Plain text, nothing computed. */
export function RateNotes({ p, onSaved }: { p: Partnership; onSaved: (next: Partnership) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(p.myRateNote ?? "");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setErr(null);
    try {
      onSaved(await setMyRateNote(p.id, text.trim()));
      setOpen(false);
    } catch (e) {
      setErr(toApiUiError(e, "Could not save your rate.").message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-3 grid gap-2" data-testid="partner-rates">
      <div className="bg-slate-50 rounded-xl p-2.5">
        <p className="text-[11px] font-semibold text-slate-600">Your rate for them</p>
        <p className="text-sm text-slate-800 break-words">{p.myRateNote || "Not set yet"}</p>
        <button type="button" onClick={() => { setText(p.myRateNote ?? ""); setErr(null); setOpen(true); }} data-testid="rate-edit"
          className="min-h-[44px] text-sm font-semibold text-emerald-700 underline">{p.myRateNote ? "Edit" : "Add your rate"}</button>
      </div>
      <div className="bg-slate-50 rounded-xl p-2.5">
        <p className="text-[11px] font-semibold text-slate-600">Their rate for you</p>
        <p className="text-sm text-slate-800 break-words">{p.theirRateNote || "They have not added a rate yet"}</p>
      </div>
      <Modal isOpen={open} onClose={() => setOpen(false)}>
        <div className="max-h-[80vh] overflow-y-auto">
          <h2 id="modal-title" className="text-lg font-bold text-slate-900 mb-1">Your rate for {p.partner.businessName}</h2>
          <p className="text-xs text-slate-600 mb-3">Only you and this partner see it. Write it in your own words.</p>
          <Textarea name="rate-note" label="Rate note" rows={4} value={text} onChange={(e) => setText(e.target.value.slice(0, 300))}
            hint={`${text.length}/300`} error={err ?? undefined} placeholder="For example: your own price list for their guests" />
          <div className="mt-4 flex gap-2 justify-end">
            <button type="button" onClick={() => setOpen(false)} className={`${btn} border border-slate-300 text-slate-700`}>Cancel</button>
            <button type="button" disabled={saving} onClick={save} data-testid="rate-save" className={`${btn} bg-emerald-700 text-white`}>{saving ? "Saving..." : "Save"}</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/**
 * "Sign": each side can give the other its partner (B2B) price on their bookings.
 * The agreement line is shown before the switch is turned on; turning it off keeps
 * bookings already made at their price (the API prices a booking when it is sent).
 */
export function PartnerPriceAgreement({ p, onSaved }: { p: Partnership; onSaved: (next: Partnership) => void }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const name = p.partner.businessName;

  const set = async (share: boolean) => {
    setBusy(true);
    setErr(null);
    try {
      onSaved(await sharePartnerRates(p.id, share, share));
      setAsking(false);
    } catch (e) {
      setErr(toApiUiError(e, "Could not save that.").message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 bg-slate-50 rounded-xl p-2.5" data-testid="partner-price-agreement">
      <p className="text-[11px] font-semibold text-slate-600">Partner price (B2B)</p>
      {p.theyShareRates && <p className="text-sm text-slate-800 mt-1" data-testid="they-give-price">{name} gives you their partner price when you book them.</p>}
      {p.iShareRates ? (
        <>
          <p className="text-sm text-slate-800 mt-1" data-testid="i-give-price">
            You give {name} your partner price{p.iAgreedAt ? ` (agreed ${formatDate(p.iAgreedAt)})` : ""}. Set it on each service.
          </p>
          <button type="button" disabled={busy} onClick={() => set(false)} data-testid="price-switch-off" className="min-h-[44px] text-sm font-semibold text-slate-700 underline disabled:opacity-50">Turn off</button>
        </>
      ) : asking ? (
        <div role="group" aria-label="Agree to give your partner price">
          <p className="text-sm text-slate-800 mt-1" data-testid="price-agreement-line">
            I agree to give {name} my partner price on their bookings. I can turn this off any time; bookings already made keep their price.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => set(true)} data-testid="price-agree" className={`${btn} bg-emerald-700 text-white`}>{busy ? "Saving..." : "I agree"}</button>
            <button type="button" disabled={busy} onClick={() => setAsking(false)} className={`${btn} border border-slate-300 text-slate-700`}>Not now</button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-sm text-slate-800 mt-1">You are not giving {name} your partner price.</p>
          <button type="button" onClick={() => setAsking(true)} data-testid="price-switch-on" className="min-h-[44px] text-sm font-semibold text-emerald-700 underline">Give this partner my B2B price</button>
        </>
      )}
      {err && <p role="alert" className="text-sm text-red-700 mt-1">{err}</p>}
    </div>
  );
}

/** Partner's availability for a date and guests, plus "Send booking request". */
export function PartnerBooking({ p }: { p: Partnership }) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today());
  const [nights, setNights] = useState("1");
  const [guests, setGuests] = useState("2");
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<PartnerServiceAvailability[] | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // One idempotency key per selection (regenerated when the request payload changes) + double-tap guard.
  const idemRef = useRef<{ sig: string; key: string } | null>(null);
  const sendingRef = useRef(false);

  const guestN = Math.max(1, parseInt(guests, 10) || 1);
  const nightN = Math.max(1, parseInt(nights, 10) || 1);
  const endDate = nightN > 1 ? addDays(date, nightN) : undefined;
  const lastNight = addDays(date, nightN - 1);

  const check = async () => {
    setBusy(true);
    setErr(null);
    setPick(null);
    try {
      setRows(await getPartnerAvailability(p.id, date, lastNight));
    } catch (e) {
      setErr(toApiUiError(e, "Could not load their availability.").message);
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    if (pick == null || sendingRef.current) return;
    sendingRef.current = true;
    setBusy(true);
    setErr(null);
    try {
      const body = { serviceId: pick, travelDate: date, endDate, guestCount: guestN, note: note.trim() || undefined };
      const sig = JSON.stringify(body);
      if (!idemRef.current || idemRef.current.sig !== sig) {
        const key = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        idemRef.current = { sig, key };
      }
      await sendPartnerBookingRequest(p.id, { ...body, idempotencyKey: idemRef.current.key });
      setDone(true);
    } catch (e) {
      setErr(toApiUiError(e, "Could not send the request.").message);
    } finally {
      sendingRef.current = false;
      setBusy(false);
    }
  };

  const left = (s: PartnerServiceAvailability) => {
    const days = s.days;
    if (!days.length || days.some((d) => !d.isOpen)) return 0;
    return Math.min(...days.map((d) => d.remaining));
  };

  return (
    <>
      <button type="button" onClick={() => { setOpen(true); setDone(false); setRows(null); setErr(null); }} data-testid="partner-book-open"
        className={`${btn} bg-emerald-700 text-white`}>Check availability</button>
      <Modal isOpen={open} onClose={() => setOpen(false)}>
        <div className="max-h-[80vh] overflow-y-auto" data-testid="partner-book">
          <h2 id="modal-title" className="text-lg font-bold text-slate-900 mb-3 pr-6">Book with {p.partner.businessName}</h2>
          {done ? (
            <div role="status">
              <p className="text-sm text-slate-800">Request sent. {p.partner.businessName} will accept or decline it. Payment is settled directly between you and your partner.</p>
              <button type="button" onClick={() => setOpen(false)} className={`${btn} mt-4 bg-emerald-700 text-white`}>Done</button>
            </div>
          ) : (
            <div className="grid gap-3">
              <Input name="pb-date" label="Date" type="date" value={date} min={today()} onChange={(e) => { setDate(e.target.value); setRows(null); }} />
              <div className="grid grid-cols-2 gap-3">
                <Input name="pb-nights" label="Nights (1 for a day trip)" type="number" inputMode="numeric" value={nights} min={1} onChange={(e) => { setNights(e.target.value); setRows(null); }} />
                <Input name="pb-guests" label="Guests" type="number" inputMode="numeric" value={guests} min={1} onChange={(e) => setGuests(e.target.value)} />
              </div>
              <button type="button" disabled={busy || !date} onClick={check} data-testid="partner-check" className={`${btn} border border-emerald-700 text-emerald-800`}>
                {busy && rows === null ? "Checking..." : "Show what they have"}
              </button>
              {rows && rows.length === 0 && (
                // Not a dead end (A4). There is no message-a-partner path in the app yet, so offer the
                // next real step: another partner.
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3" data-testid="partner-no-services">
                  <p className="text-sm font-semibold text-slate-900">They have no services open for booking right now.</p>
                  <p className="text-xs text-slate-600 mt-1">Ask them to add or reopen a service, or find another partner who serves this place.</p>
                  <Link href="/vendor/partnerships/add" className="mt-2 inline-flex min-h-[44px] items-center px-4 rounded-xl bg-emerald-700 text-white text-sm font-semibold" data-testid="partner-find-another">
                    Find another partner
                  </Link>
                </div>
              )}
              {rows && rows.length > 0 && (
                <ul className="grid gap-2" aria-label="Their services">
                  {rows.map((s) => {
                    const n = left(s);
                    const ok = n >= 1;
                    return (
                      <li key={s.serviceId}>
                        <label className={`flex items-start gap-3 rounded-xl border p-3 min-h-[44px] ${pick === s.serviceId ? "border-emerald-600 bg-emerald-50" : "border-slate-200"} ${ok ? "" : "opacity-60"}`}>
                          <input type="radio" name="pb-service" disabled={!ok} checked={pick === s.serviceId} onChange={() => setPick(s.serviceId)} className="mt-1" />
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold text-slate-900 break-words">{s.name}</span>
                            {partnerPriceLine(s, formatINRWithSymbol) && (
                              <span className="block text-xs font-semibold text-emerald-800" data-testid="partner-price-line">
                                {partnerPriceLine(s, formatINRWithSymbol)}{s.partnerPrice != null ? " · same price every day" : ""}
                              </span>
                            )}
                            <span className="block text-xs text-slate-600">{ok ? `${n} ${inventoryNoun(s.pricingUnit, s.inventory.label, n)} free for these dates` : "Full or closed on these dates"}</span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
              {pick != null && (
                <>
                  <Textarea name="pb-note" label="Note for them (optional)" rows={2} value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} />
                  <button type="button" disabled={busy} onClick={send} data-testid="partner-send" className={`${btn} bg-emerald-700 text-white`}>
                    {busy ? "Sending..." : "Send booking request"}
                  </button>
                </>
              )}
              {err && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{err}</p>}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}

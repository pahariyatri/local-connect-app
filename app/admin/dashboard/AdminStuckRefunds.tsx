"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Button from "../../components/atoms/Button";
import InlineConfirm from "./InlineConfirm";
import { getStuckRefunds, postStuckRefundAction } from "@/services/adminService";
import { toApiUiError } from "@/utils/apiErrors";
import { formatINRWithSymbol } from "@/utils/price";
import { bookingStateLabel, stuckRefundKindLabel } from "@/lib/status-labels";
import { ageLabel, confirmCopy, refundsNeedAttention, STUCK_PREVIEW, stuckRefundAction, visibleStuckRows, type StuckRefundRow } from "@/lib/stuckRefunds";

const rupees = (v: unknown) => formatINRWithSymbol(v == null || v === "" ? null : (v as number | string));

/**
 * Top of admin Overview (UX audit P2): refunds that need a person, from
 * GET /admin/payments/stuck-refunds. Renders nothing when the dashboard count
 * is 0. Any action that can send money asks for an inline confirmation first;
 * "Check refund status" only re-reads Razorpay and runs straight away.
 */
export default function AdminStuckRefunds({ count, onChanged }: { count: number; onChanged?: () => void }) {
    const [rows, setRows] = useState<StuckRefundRow[]>([]);
    const [state, setState] = useState<"loading" | "ready" | "error">("loading");
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [confirming, setConfirming] = useState<number | null>(null);
    const [acting, setActing] = useState<number | null>(null);
    // Top 3 only by default so KPIs and the review queue stay near the top at 390 px.
    const [expanded, setExpanded] = useState(false);

    const load = useCallback(async () => {
        try {
            const res = await getStuckRefunds(24);
            setRows(Array.isArray(res?.items) ? res.items : []);
            setState("ready");
        } catch (err) {
            setError(toApiUiError(err, "Could not load the stuck refunds.").message);
            setState("error");
        }
    }, []);
    useEffect(() => { if (count > 0) void load(); }, [count, load]);

    if (count <= 0) return null;

    const act = async (row: StuckRefundRow) => {
        const a = stuckRefundAction(row);
        if (a.kind === "manual") return;
        setActing(row.paymentId);
        setError(null);
        setNotice(null);
        try {
            // Follow the row's own action path (allow-listed in actionPath).
            const res: any = await postStuckRefundAction(a.path, a.kind === "refund" ? { reason: "Fee paid on a closed booking" } : {});
            setNotice(`Booking #${row.bookingId}: ${res?.alreadyRequested ? "A refund was already requested." : a.done}`);
            setConfirming(null);
            await load();
            onChanged?.();
        } catch (err) {
            setError(toApiUiError(err, "That action did not go through.").message);
        } finally {
            setActing(null);
        }
    };

    const shown = state === "ready" ? rows.length : count;

    return (
        <section className="bg-white border border-amber-300 rounded-3xl p-5 sm:p-6" data-testid="admin-stuck-refunds" aria-labelledby="stuck-refunds-title">
            <div className="flex items-start gap-3 mb-4">
                <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800" aria-hidden="true">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round"><path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></svg>
                </span>
                <div className="min-w-0">
                    <h2 id="stuck-refunds-title" className="text-base font-black text-slate-900">{refundsNeedAttention(shown)}</h2>
                    <p className="text-xs text-slate-600 mt-0.5">Failed refunds, refunds pending over 24 h, and fees paid on closed bookings. Oldest first.</p>
                </div>
            </div>

            {notice && <p role="status" className="mb-3 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-3">{notice}</p>}
            {error && <p role="alert" className="mb-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}
            {state === "loading" && <div className="h-20 rounded-2xl bg-slate-50 animate-pulse" />}
            {state === "ready" && rows.length === 0 && <p className="text-sm text-slate-600">Nothing left to fix — the list is empty now.</p>}

            <ul className="space-y-3">
                {visibleStuckRows(rows, expanded).map((row) => {
                    const a = stuckRefundAction(row);
                    const busy = acting === row.paymentId;
                    return (
                        <li key={row.paymentId} className="rounded-2xl border border-slate-200 p-4 space-y-2" data-testid="stuck-refund-row">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="font-bold text-slate-900">
                                        Booking #{row.bookingId ?? "?"} <span className="font-normal text-slate-600">· {rupees(row.amount)} · {ageLabel(row.ageHours)}</span>
                                    </p>
                                    <div className="mt-1 flex flex-wrap gap-1.5">
                                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200" title={row.kind}>{stuckRefundKindLabel(row.kind)}</span>
                                        {row.bookingStatus && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600" title={row.bookingStatus} data-testid="stuck-refund-booking-state">Booking: {bookingStateLabel({ status: row.bookingStatus, source: row.bookingSource, reservationFeeAmount: row.amount, itemStatuses: row.itemStatuses })}</span>}
                                        {(row.refundAttempts ?? 0) > 0 && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600">{row.refundAttempts} attempt{row.refundAttempts === 1 ? "" : "s"}</span>}
                                    </div>
                                    {/* A paid (SUCCESS) payment can carry a stale reason from an earlier attempt. */}
                                    {row.failureReason && row.kind !== "PAID_ON_CLOSED_BOOKING" && <p className="mt-1 text-xs text-slate-600 break-words">Reason: {row.failureReason}</p>}
                                    {a.kind === "manual" && a.note && <p className="mt-1 text-xs text-slate-600">{a.note}</p>}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {a.kind !== "manual" && confirming !== row.paymentId && (
                                        <Button
                                            type="button"
                                            disabled={acting !== null}
                                            onClick={() => (a.refunds ? setConfirming(row.paymentId) : void act(row))}
                                            className="min-h-[44px] px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold disabled:opacity-50"
                                            data-testid="stuck-refund-action"
                                        >
                                            {busy && a.kind === "check" ? a.busyLabel : a.label}
                                        </Button>
                                    )}
                                    {row.bookingId != null && (
                                        <Link
                                            href={`/admin/dashboard?tab=payouts&booking=${row.bookingId}`}
                                            className="min-h-[44px] inline-flex items-center px-4 rounded-xl border border-slate-300 bg-white text-xs font-bold text-emerald-800 hover:bg-slate-50"
                                        >
                                            Open booking
                                        </Link>
                                    )}
                                </div>
                            </div>
                            {a.refunds && confirming === row.paymentId && (
                                <InlineConfirm
                                    testId="stuck-refund-confirm"
                                    message={confirmCopy(a.kind, rupees(row.amount), row.bookingId).message}
                                    confirmLabel={confirmCopy(a.kind, rupees(row.amount), row.bookingId).confirmLabel}
                                    busy={busy}
                                    busyLabel={a.busyLabel}
                                    onConfirm={() => void act(row)}
                                    onCancel={() => setConfirming(null)}
                                />
                            )}
                        </li>
                    );
                })}
            </ul>
            {rows.length > STUCK_PREVIEW && (
                <button
                    type="button"
                    onClick={() => setExpanded((v) => !v)}
                    aria-expanded={expanded}
                    className="mt-3 min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-emerald-800 hover:bg-slate-50"
                    data-testid="stuck-refunds-toggle"
                >
                    {expanded ? "Show fewer" : `Show all (${rows.length})`}
                </button>
            )}
        </section>
    );
}

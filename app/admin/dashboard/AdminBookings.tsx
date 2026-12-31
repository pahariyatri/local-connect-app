"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Modal from "../../components/atoms/Modal";
import Button from "../../components/atoms/Button";
import Typography from "../../components/atoms/Typography";
import Pagination from "../../components/molecules/Pagination";
import InlineConfirm from "./InlineConfirm";
import { confirmCopy } from "@/lib/stuckRefunds";
import {
    cancelAdminBooking,
    confirmAdminBooking,
    getAdminBookingDetail,
    getAdminBookings,
    retryAdminRefund,
} from "@/services/adminService";
import { toApiUiError } from "@/utils/apiErrors";
import { formatINRWithSymbol } from "@/utils/price";
import { bookingItemStatusLabel, bookingStateLabel, bookingStatusLabel, closeReasonOf, closeReasonShort, externalDeliveryLabel, humanizeCode, paymentStateLabel } from "@/lib/status-labels";
import { bookingMoneyLine } from "@/lib/adminMoney";
import { formatDate, formatDateTime } from "@/utils/date";

const PAGE_SIZE = 20;
const CLOSED = ["CANCELLED", "COMPLETED", "EXPIRED", "REFUNDED", "VENDOR_REJECTED"];
const STATUS_FILTER = ["", "CREATED", "VENDOR_ACCEPTED", "CONFIRMED", "REPLACEMENT_REQUIRED", "CANCELLED", "COMPLETED"];

const rupees = (v: unknown) => formatINRWithSymbol(v == null || v === "" ? null : (v as number | string));
const maskPhone = (p?: string | null) => {
    const d = (p || "").replace(/\D/g, "");
    return d.length >= 4 ? `+91 ******${d.slice(-4)}` : "—";
};
const fmt = (d?: string | null) => formatDate(d);

/**
 * Bookings tab: every booking with payment status, a detail panel (items,
 * payments, notifications) and the admin actions — confirm on the vendor's
 * behalf after a phone call, cancel (refunds a captured fee) and retry a
 * failed refund. There is no reminder endpoint, so there is no "remind".
 */
export default function AdminBookings() {
    const router = useRouter();
    const params = useSearchParams();
    const openId = Number(params?.get("booking")) || null;

    const [status, setStatus] = useState("");
    const [page, setPage] = useState(1);
    const [rows, setRows] = useState<any[]>([]);
    const [total, setTotal] = useState(0);
    const [state, setState] = useState<"loading" | "ready" | "error">("loading");
    const [error, setError] = useState<string | null>(null);

    const [detail, setDetail] = useState<any | null>(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [acting, setActing] = useState<string | null>(null);
    const [showPhone, setShowPhone] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    // Which money-moving action is waiting for its inline "are you sure".
    const [confirm, setConfirm] = useState<string | null>(null);

    const load = useCallback(async () => {
        setState("loading");
        setError(null);
        try {
            const raw: any = await getAdminBookings(status || undefined, page, PAGE_SIZE);
            const body = raw?.data ?? raw;
            setRows(Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : []);
            setTotal(Number(body?.total ?? 0));
            setState("ready");
        } catch (err) {
            setError(toApiUiError(err, "Could not load bookings.").message);
            setState("error");
        }
    }, [status, page]);
    useEffect(() => { load(); }, [load]);

    const openDetail = useCallback(async (id: number) => {
        setDetailLoading(true);
        setNotice(null);
        setConfirm(null);
        setShowPhone(false);
        try {
            setDetail(await getAdminBookingDetail(id));
        } catch (err) {
            setDetail(null);
            setError(toApiUiError(err, "Could not load this booking.").message);
        } finally {
            setDetailLoading(false);
        }
    }, []);

    // Deep link from a service request: ?tab=payouts&booking=ID
    useEffect(() => { if (openId) void openDetail(openId); }, [openId, openDetail]);

    const closeDetail = () => {
        setDetail(null);
        if (openId) router.replace("/admin/dashboard?tab=payouts", { scroll: false });
    };

    const run = async (key: string, fn: () => Promise<any>, done: string) => {
        if (!detail) return;
        setActing(key);
        setConfirm(null);
        setError(null);
        try {
            await fn();
            setNotice(done);
            await Promise.all([openDetail(detail.id), load()]);
            setNotice(done);
        } catch (err) {
            setError(toApiUiError(err, "That action did not go through.").message);
        } finally {
            setActing(null);
        }
    };

    const pendingItems: any[] = (detail?.items ?? []).filter((i: any) => i.status === "PENDING");
    const isClosed = detail ? CLOSED.includes(detail.status) : true;
    const pages = Math.ceil(total / PAGE_SIZE);

    return (
        <div className="space-y-6" data-testid="admin-bookings">
            <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <div>
                        <Typography variant="h3" className="text-base font-black text-emerald-700 uppercase tracking-widest">Bookings</Typography>
                        <p className="text-xs text-slate-600 mt-0.5">Totals, reservation fees, payment and refund status</p>
                    </div>
                    <label className="flex items-center gap-2 text-sm text-slate-700">
                        Status
                        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm">
                            {STATUS_FILTER.map((s) => <option key={s} value={s}>{s ? bookingStatusLabel(s) : "All"}</option>)}
                        </select>
                    </label>
                </div>

                {error && <p role="alert" className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}
                {state === "loading" && <div className="h-24 rounded-2xl bg-slate-50 animate-pulse" />}
                {state === "ready" && rows.length === 0 && (
                    <div className="text-center py-12 border border-dashed border-slate-200 rounded-2xl">
                        <p className="text-sm text-slate-500 font-medium">No bookings recorded{status ? " with this status" : " yet"}.</p>
                    </div>
                )}

                <ul className="space-y-3">
                    {rows.map((b) => {
                        const payments: any[] = Array.isArray(b.payments) ? [...b.payments] : [];
                        payments.sort((x, y) => new Date(y.updatedAt || y.createdAt).getTime() - new Date(x.updatedAt || x.createdAt).getTime());
                        const payStatus = payments[0]?.status || "NONE";
                        const who = [b.user?.firstName, b.user?.lastName].filter(Boolean).join(" ") || (b.user?.phone ? maskPhone(b.user.phone) : "") || "Traveler";
                        return (
                            <li key={b.id} className="rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3" data-testid="admin-booking-row">
                                <div className="min-w-0">
                                    <p className="font-bold text-slate-900">#{b.id} <span className="font-normal text-slate-600">· {fmt(b.createdAt)} · {who}</span></p>
                                    <p className="text-xs text-slate-600 mt-0.5" data-testid="admin-booking-money">{bookingMoneyLine(b.totalAmount, b.reservationFeeAmount, formatINRWithSymbol)}</p>
                                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700" data-testid="admin-payment-status" title={payStatus}>{paymentStateLabel(payments[0]?.status ?? null, b)}</span>
                                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${bookingStateLabel(b) === "Confirmed" ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : "bg-slate-100 text-slate-600"}`} data-testid="admin-booking-status" title={b.status}>{bookingStateLabel(b)}</span>
                                    </div>
                                </div>
                                <Button type="button" onClick={() => openDetail(b.id)} className="min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold">Details</Button>
                            </li>
                        );
                    })}
                </ul>
                {pages > 1 && <Pagination totalItems={total} itemsPerPage={PAGE_SIZE} currentPage={page} onPageChange={setPage} />}
            </section>

            {(detail || detailLoading) && (
                <Modal isOpen onClose={closeDetail}>
                    <div className="max-h-[80vh] overflow-y-auto space-y-4 pr-1" data-testid="admin-booking-detail">
                        {!detail ? (
                            <div className="h-24 rounded-2xl bg-slate-100 animate-pulse" />
                        ) : (
                            <>
                                <div>
                                    <Typography variant="h3" className="text-base font-black text-slate-900 pr-6">Booking #{detail.id}</Typography>
                                    <p className="text-xs text-slate-600" data-testid="admin-detail-status">{bookingStateLabel(detail)}{closeReasonShort(closeReasonOf(detail)) ? ` (${closeReasonShort(closeReasonOf(detail))})` : ""} · {detail.source === "ADMIN_MANUAL" ? "created by admin" : String(detail.source || "").replace(/_/g, " ").toLowerCase()}</p>
                                </div>
                                {notice && <p role="status" className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-3">{notice}</p>}
                                {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}

                                <p className="text-sm text-slate-700">
                                    {detail.traveller?.name || "Traveller"} · {detail.traveller?.phone ? (showPhone ? detail.traveller.phone : maskPhone(detail.traveller.phone)) : "no phone"}{" "}
                                    {!showPhone && detail.traveller?.phone && <button type="button" className="text-xs text-emerald-700 underline" onClick={() => setShowPhone(true)}>show</button>}
                                </p>
                                <p className="text-xs text-slate-600">
                                    {fmt(detail.travelDate)}{detail.endDate ? ` – ${fmt(detail.endDate)}` : ""} · {detail.guestCount} guest{detail.guestCount === 1 ? "" : "s"} · {bookingMoneyLine(detail.totalAmount, detail.reservationFeeAmount, formatINRWithSymbol)}
                                </p>
                                {detail.notes && <p className="text-xs text-slate-600">Note: {detail.notes}</p>}

                                <section>
                                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Items</p>
                                    <ul className="space-y-1.5">
                                        {detail.items.map((i: any) => (
                                            <li key={i.id} className="text-sm text-slate-800">
                                                {i.service?.name ?? i.category} · {i.vendor?.businessName ?? "vendor"} · <span className="font-semibold">{bookingItemStatusLabel(i.status)}</span>
                                                {i.vendor?.contacts?.[0] ? <span className="text-slate-500"> · {i.vendor.contacts[0].name} {i.vendor.contacts[0].phoneMasked ?? ""}</span> : null}
                                                {i.rejectionReason ? <span className="text-slate-500"> · {i.rejectionReason}</span> : null}
                                            </li>
                                        ))}
                                    </ul>
                                </section>

                                <section>
                                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Payments</p>
                                    {detail.payments.length === 0 ? (
                                        <p className="text-sm text-slate-600">No payment started.</p>
                                    ) : (
                                        <ul className="space-y-2">
                                            {detail.payments.map((p: any) => (
                                                <li key={p.id} className="text-sm text-slate-800 flex flex-wrap items-center justify-between gap-2" data-testid="admin-payment-row">
                                                    <span>{rupees(p.amount)} · <span className="font-semibold">{paymentStateLabel(p.status, detail, p.id === detail.payments[0]?.id)}</span>{p.failureReason && !["SUCCESS", "REFUNDED"].includes(p.status) ? ` · ${p.failureReason}` : ""}</span>
                                                    {p.canRetryRefund && confirm !== `refund-${p.id}` && (
                                                        <Button
                                                            type="button"
                                                            disabled={acting !== null}
                                                            onClick={() => setConfirm(`refund-${p.id}`)}
                                                            className="min-h-[44px] px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold disabled:opacity-50"
                                                        >
                                                            Retry refund
                                                        </Button>
                                                    )}
                                                    {p.canCheckRefundStatus && (
                                                        // Refund already exists at Razorpay: this only re-reads its status, no second refund.
                                                        <Button
                                                            type="button"
                                                            disabled={acting !== null}
                                                            onClick={() => run(`check-${p.id}`, () => retryAdminRefund(p.id), "Refund status checked with Razorpay. See the payment status below.")}
                                                            className="min-h-[44px] px-4 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-emerald-800 text-xs font-bold disabled:opacity-50"
                                                            data-testid="admin-check-refund-status"
                                                        >
                                                            {acting === `check-${p.id}` ? "Checking…" : "Check refund status"}
                                                        </Button>
                                                    )}
                                                    {p.canRetryRefund && confirm === `refund-${p.id}` && (
                                                        <InlineConfirm
                                                            testId="admin-retry-refund-confirm"
                                                            message={confirmCopy("retry", rupees(p.amount), detail.id).message}
                                                            confirmLabel="Yes, retry refund"
                                                            busy={acting === `refund-${p.id}`}
                                                            busyLabel="Retrying…"
                                                            onConfirm={() => void run(`refund-${p.id}`, () => retryAdminRefund(p.id), "Refund retried. Check the payment status below.")}
                                                            onCancel={() => setConfirm(null)}
                                                        />
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </section>

                                <section>
                                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Notifications</p>
                                    {detail.notifications.length === 0 ? (
                                        <p className="text-xs text-slate-500">No notifications recorded for this booking.</p>
                                    ) : (
                                        <ul className="space-y-1.5" data-testid="admin-notifications-panel">
                                            {detail.notifications.map((n: any) => (
                                                <li key={n.id} className="text-xs text-slate-700">
                                                    <span className="font-bold text-slate-900">{humanizeCode(n.kind)}</span> · {formatDateTime(n.createdAt)} · {n.readAt ? "read" : "unread"} · <span data-testid="admin-notification-external" title={n.externalStatus}>{externalDeliveryLabel(n.externalStatus)}</span>
                                                    <div className="text-slate-500">{n.title}</div>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </section>

                                {!isClosed && confirm === "cancel" && (
                                    <InlineConfirm
                                        testId="admin-cancel-confirm"
                                        message={`Cancel booking #${detail.id}? Held dates are released and any paid reservation fee is refunded.`}
                                        confirmLabel="Yes, cancel booking"
                                        busy={acting === "cancel"}
                                        busyLabel="Cancelling…"
                                        onConfirm={() => void run("cancel", () => cancelAdminBooking(detail.id), "Booking cancelled.")}
                                        onCancel={() => setConfirm(null)}
                                    />
                                )}
                                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                                    <Button type="button" onClick={closeDetail} className="min-h-[44px] bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-4 rounded-xl text-xs">Close</Button>
                                    {!isClosed && confirm !== "cancel" && (
                                        <Button
                                            type="button"
                                            disabled={acting !== null}
                                            onClick={() => setConfirm("cancel")}
                                            className="min-h-[44px] bg-slate-100 hover:bg-rose-50 text-rose-700 border border-slate-300 font-bold px-4 rounded-xl text-xs disabled:opacity-50"
                                        >
                                            {acting === "cancel" ? "Cancelling…" : "Cancel booking"}
                                        </Button>
                                    )}
                                    {!isClosed && pendingItems.length > 0 && (
                                        <Button
                                            type="button"
                                            disabled={acting !== null}
                                            onClick={() => { if (window.confirm("Only confirm if the vendor told you on the phone that they accept this booking.")) void run("confirm", () => confirmAdminBooking(detail.id, { note: "Confirmed by phone" }), "Marked as accepted by the vendor."); }}
                                            className="min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 rounded-xl text-xs disabled:opacity-50"
                                        >
                                            {acting === "confirm" ? "Confirming…" : "Vendor said yes (confirm)"}
                                        </Button>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                </Modal>
            )}
        </div>
    );
}

"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Typography from "../../../components/atoms/Typography";
import TopNavigation from "../../../components/organisms/TopNavigation";
import Button from "../../../components/atoms/Button";
import { getBooking } from "@/services/bookingService";

interface StatusItem {
    id: number;
    status: string;
    service?: { name?: string } | null;
}
interface StatusBooking {
    status: string;
    travelDate?: string;
    items?: StatusItem[];
}

const ITEM_LABEL: Record<string, string> = {
    PENDING: "Waiting for host",
    ACCEPTED: "Host accepted",
    REJECTED: "Declined by host",
};

function headline(b: StatusBooking): string {
    const items = (b.items || []).filter((i) => i.status !== "REPLACED" && i.status !== "REMOVED");
    if (b.status === "CONFIRMED" && items.some((i) => i.status === "PENDING")) return "Paid – waiting for host";
    const labels: Record<string, string> = {
        CREATED: "Complete your payment",
        PAYMENT_PENDING: "Payment in progress",
        PAYMENT_FAILED: "Payment failed",
        CONFIRMED: "Confirmed",
        TRAVEL_IN_PROGRESS: "Trip in progress",
        COMPLETED: "Completed",
        CANCELLED: "Cancelled",
        REFUNDED: "Refunded",
        VENDOR_REJECTED: "Request declined",
        EXPIRED: "Expired",
        ABANDONED: "Expired",
    };
    return labels[b.status] || b.status;
}

/** Honest booking state straight from the API — no live tracking exists, so none is shown. */
export default function BookingStatusPage() {
    const { id } = useParams();
    const router = useRouter();
    const [booking, setBooking] = useState<StatusBooking | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);

    useEffect(() => {
        if (!id) return;
        getBooking(id as string)
            .then((b) => setBooking(b as StatusBooking))
            .catch(() => setError(true))
            .finally(() => setLoading(false));
    }, [id]);

    const items = (booking?.items || []).filter((i) => i.status !== "REPLACED" && i.status !== "REMOVED");

    return (
        <div className="min-h-screen bg-slate-900 pb-32">
            <TopNavigation title="Booking status" transparent />

            <main className="max-w-md mx-auto px-6 pt-24">
                {loading && <div className="h-40 rounded-3xl bg-white/5 animate-pulse" />}

                {!loading && (error || !booking) && (
                    <p className="text-center text-slate-300 text-sm font-medium">Could not load this booking. Please try again.</p>
                )}

                {!loading && booking && (
                    <>
                        <div className="text-center mb-10">
                            <p className="text-xs font-medium text-slate-400">Booking YATRI-{id}</p>
                            <Typography variant="h1" className="text-3xl font-black text-white leading-tight mt-2">
                                {headline(booking)}
                            </Typography>
                        </div>

                        {items.length > 0 && (
                            <div className="bg-white/5 rounded-3xl p-6 border border-white/10 mb-8 space-y-4">
                                {items.map((it) => (
                                    <div key={it.id} className="flex justify-between items-center gap-3">
                                        <p className="text-sm font-bold text-white truncate">{it.service?.name || "Service"}</p>
                                        <span className="text-xs font-semibold text-slate-300 shrink-0">{ITEM_LABEL[it.status] || it.status}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </>
                )}

                <Button
                    onClick={() => router.push(`/bookings/${id}`)}
                    className="w-full h-14 rounded-2xl bg-emerald-500 text-white font-black text-xs uppercase tracking-widest"
                >
                    View booking details
                </Button>
            </main>
        </div>
    );
}

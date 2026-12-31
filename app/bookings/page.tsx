"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import PinOffer from "../components/molecules/PinOffer";
import Typography from "../components/atoms/Typography";
import Button from "../components/atoms/Button";
import Card from "../components/molecules/Card";
import { getUserBookings } from "@/services/bookingService";
import { useLocalizationContext } from "@/contexts/LocalizationContext";
import { formatDate } from "@/utils/date";

type BookingStatus = "CREATED" | "PAYMENT_PENDING" | "CONFIRMED" | "VENDOR_ACCEPTED" | "COMPLETED" | "CANCELLED" | "REFUNDED" | "ABANDONED";
import CoverArt from "../components/atoms/CoverArt";
import { tripPhoto, tripStatusLabel, tripStatusTone, tripTab, type TripTab } from "@/utils/travelerTrips";
import { formatINRWithSymbol } from "@/utils/price";

interface Booking {
    id: number;
    status: string;
    totalAmount: number;
    currency: string;
    travelDate: string;
    guestCount: number;
    createdAt: string;
    source?: string;
    metadata?: { endDate?: string | null } | null;
    package?: { name?: string; destinations?: string[]; origin?: string };
    trip?: { name?: string };
    items?: { status?: string; category?: string; service?: { name?: string; thumbnail?: string | null; images?: string[] | null } | null }[];
}

/** Pill colours per tone — existing theme colours only. */
const TONE_STYLE: Record<ReturnType<typeof tripStatusTone>, string> = {
    due: "bg-amber-500 text-white",
    good: "bg-emerald-600 text-white",
    bad: "bg-red-400 text-white",
    muted: "bg-slate-400 text-white",
};

/** Local calendar date YYYY-MM-DD, so "today" matches the traveler's own day. */
function todayLocal(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getTitle(booking: Booking): string {
    const names = (booking.items || [])
        .filter((i) => i.status !== "REPLACED")
        .map((i) => i.service?.name)
        .filter((n): n is string => !!n);
    if (names.length) return names.length > 1 ? `${names[0]} + ${names.length - 1} more` : names[0];
    if (booking.package?.destinations?.length) return booking.package.destinations.join(" → ");
    if (booking.package?.name) return booking.package.name;
    if (booking.trip?.name) return booking.trip.name;
    return `Booking #YATRI-${booking.id}`;
}

export default function BookingsListPage() {
    const { dict } = useLocalizationContext();
    const router = useRouter();

    const [bookings, setBookings] = useState<Booking[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<TripTab>("upcoming");

    useEffect(() => {
        getUserBookings({ limit: 50 })
            .then((result) => setBookings(result.bookings))
            .catch(() => setError("Could not load bookings."))
            .finally(() => setLoading(false));
    }, []);

    const tabCounts = useMemo(() => {
        const today = todayLocal();
        const counts: Record<TripTab, number> = { upcoming: 0, past: 0, closed: 0 };
        bookings.forEach((b) => { counts[tripTab(b, today)] += 1; });
        return counts;
    }, [bookings]);
    const visibleBookings = useMemo(() => {
        const today = todayLocal();
        return bookings.filter((b) => tripTab(b, today) === activeTab);
    }, [bookings, activeTab]);

    if (!dict) return <div className="min-h-screen bg-slate-50" />;
    const res = dict.page.bookings;
    // T6: "Closed" = cancelled, expired, declined, or unpaid with the date gone.
    const tabLabels: Record<TripTab, string> = { upcoming: "Upcoming", past: "Past", closed: "Closed" };
    const today = todayLocal();

    return (
        <div className="min-h-screen bg-white pb-20 sm:pb-28">
            <main className="max-w-md mx-auto px-4 sm:px-6 pt-6 sm:pt-10">
                <header className="mb-6 animate-in fade-in slide-in-from-bottom-5 duration-700">
                    <Typography variant="h1" className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight">
                        {res.title}
                    </Typography>
                    {!loading && !error && (
                        <p className="text-slate-500 text-sm mt-1 font-medium">
                            {res.subtitle.replace("{count}", String(bookings.length))}
                        </p>
                    )}
                    {/* T14: trip requests ("we'll find it for you") live in /requests — reachable from here. */}
                    <Link href="/requests" data-testid="trips-my-requests" className="mt-2 -ml-1 inline-flex min-h-11 items-center px-1 text-sm font-semibold text-emerald-700 underline underline-offset-2">
                        My trip requests →
                    </Link>
                </header>

                <PinOffer returnTo="/bookings" className="mb-6" />

                {/* Status tabs */}
                <div className="flex items-center gap-1.5 mb-6 bg-slate-100 rounded-full p-1">
                    {(Object.keys(tabLabels) as TripTab[]).map((tab) => (
                        <button
                            key={tab}
                            type="button"
                            onClick={() => setActiveTab(tab)}
                            className={`flex-1 py-2 rounded-full text-xs font-semibold transition-colors ${
                                activeTab === tab ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
                            }`}
                        >
                            {tabLabels[tab]}{!loading && !error ? ` (${tabCounts[tab]})` : ""}
                        </button>
                    ))}
                </div>

                {loading && (
                    <div className="space-y-6">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="h-48 rounded-3xl bg-slate-100 animate-pulse" />
                        ))}
                    </div>
                )}

                {error && (
                    <div className="p-6 rounded-3xl bg-rose-50 border border-rose-100 text-center">
                        <p className="text-rose-600 font-semibold text-sm">{error}</p>
                        <button
                            onClick={() => window.location.reload()}
                            className="mt-4 text-xs font-semibold text-rose-500 underline"
                        >
                            Try Again
                        </button>
                    </div>
                )}

                {!loading && !error && visibleBookings.length === 0 && (
                    <div className="py-16 text-center">
                        <div className="w-16 h-16 rounded-2xl bg-slate-50 flex items-center justify-center text-3xl mx-auto mb-5 border border-slate-100">
                            🏔️
                        </div>
                        <Typography variant="h3" className="text-lg font-bold text-slate-900 mb-1">
                            {bookings.length === 0 ? "No journeys yet" : `No ${tabLabels[activeTab].toLowerCase()} bookings`}
                        </Typography>
                        <p className="text-slate-400 text-sm font-medium mb-8">Your booked adventures will appear here.</p>
                        {bookings.length === 0 && (
                            <Button
                                onClick={() => router.push(`/builder`)}
                                className="h-12 px-8 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-lg active:scale-95 transition-all"
                            >
                                Plan First Trip
                            </Button>
                        )}
                    </div>
                )}

                {!loading && !error && visibleBookings.length > 0 && (
                    <div className="space-y-5">
                        {visibleBookings.map((booking) => (
                            <Card
                                key={booking.id}
                                onClick={() => router.push(`/bookings/${booking.id}`)}
                                imageSrc={tripPhoto(booking) ?? undefined}
                                media={<CoverArt variant="compact" name={getTitle(booking)} category={booking.items?.[0]?.category} className="absolute inset-0" />}
                                imageAlt={getTitle(booking)}
                                title={getTitle(booking)}
                                subtitle={
                                    (booking.travelDate
                                        ? `${formatDate(booking.travelDate)}${booking.guestCount > 1 ? ` · ${booking.guestCount} guests` : ""}`
                                        : "Date TBD") + (booking.source === "PARTNER" ? " · Settled directly with your partner" : "")
                                }
                                cornerBadge={(() => {
                                    const label = tripStatusLabel(booking, today);
                                    return (
                                        <span data-testid="trip-status" className={`px-2.5 py-1 rounded-full text-[10px] font-semibold ${TONE_STYLE[tripStatusTone(label)]}`}>
                                            {label}
                                        </span>
                                    );
                                })()}
                                priceLabel={formatINRWithSymbol(booking.totalAmount)}
                                className="hover:shadow-lg transition-all"
                            />
                        ))}
                    </div>
                )}

                <div className="mt-10 p-8 rounded-3xl bg-slate-900 text-center relative overflow-hidden shadow-xl">
                    <div className="relative z-10">
                        <Typography variant="h3" className="text-white font-bold text-lg mb-1">
                            {res.cta_title}
                        </Typography>
                        <p className="text-slate-400 text-xs font-medium mb-6">
                            {res.cta_subtitle}
                        </p>
                        <Button
                            onClick={() => router.push(`/builder`)}
                            className="w-full h-12 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-lg active:scale-[0.98] transition-all"
                        >
                            {res.cta_button}
                        </Button>
                    </div>
                    <div className="absolute -bottom-10 -right-10 w-40 h-40 bg-emerald-500/20 rounded-full blur-3xl pointer-events-none" />
                </div>
            </main>
        </div>
    );
}

"use client";

import { useRouter } from "next/navigation";
import PinOffer from "../components/molecules/PinOffer";
import { useEffect, useState, type ReactNode } from "react";
import Typography from "@/app/components/atoms/Typography";
import LocalImage from "@/app/components/atoms/Image";
import UserAvatar from "@/app/components/molecules/UserAvatar";
import Button from "@/app/components/atoms/Button";
import Link from "next/link";
import { fetchCurrentUser } from "@/services/userService";
import { getUserBookings } from "@/services/bookingService";
import { getMyVendor } from "@/services/vendorService";
import { useAuth } from "@/contexts/AuthContext";
import { User } from "@/types/userTypes";
import { toNationalDigits } from "@/utils/validation";
import { formatDate } from "@/utils/date";
import CoverArt from "@/app/components/atoms/CoverArt";
import { formatINRWithSymbol } from "@/utils/price";
import { profileStats, tripPhoto, tripStatusLabel, tripStatusTone } from "@/utils/travelerTrips";

// ─── Icon system — same inline-stroke-SVG convention used across the app ───

type IconName = "edit" | "help" | "briefcase" | "compass" | "mountain" | "home";

const ICON_PATHS: Record<IconName, ReactNode> = {
    edit: <><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /></>,
    help: <><path d="M7.9 7.9a4 4 0 1 1 4.51 4.6c-1.13.32-2.41 1.3-2.41 2.5" /><circle cx="12" cy="17" r=".5" fill="currentColor" /><circle cx="12" cy="12" r="10" /></>,
    briefcase: <><rect width="20" height="14" x="2" y="7" rx="2" ry="2" /><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" /></>,
    compass: <><circle cx="12" cy="12" r="10" /><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" /></>,
    mountain: <path d="m8 3 4 8 5-5 5 15H2L8 3z" />,
    home: <><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M9 22V12h6v10" /></>,
};

function Icon({ name, className = "" }: { name: IconName; className?: string }) {
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true" focusable="false">
            {ICON_PATHS[name]}
        </svg>
    );
}

interface Booking {
    id: number;
    status: string;
    totalAmount: number;
    reservationFeeAmount?: number | null;
    travelDate: string;
    metadata?: { endDate?: string | null } | null;
    source?: string;
    package?: { name?: string; destinations?: string[] };
    trip?: { name?: string };
    items?: { status?: string; category?: string; service?: { name?: string; thumbnail?: string | null; images?: string[] | null } | null }[];
}

const TONE_STYLE: Record<ReturnType<typeof tripStatusTone>, string> = {
    due: "bg-amber-50 text-amber-600",
    good: "bg-emerald-50 text-emerald-600",
    bad: "bg-red-50 text-red-500",
    muted: "bg-slate-100 text-slate-500",
};

function getTripTitle(booking: Booking): string {
    const names = (booking.items || []).filter((i) => i.status !== "REPLACED").map((i) => i.service?.name).filter((n): n is string => !!n);
    if (names.length) return names.length > 1 ? `${names[0]} + ${names.length - 1} more` : names[0];
    if (booking.package?.destinations?.length) return booking.package.destinations.join(" → ");
    if (booking.package?.name) return booking.package.name;
    if (booking.trip?.name) return booking.trip.name;
    return `Journey #YATRI-${booking.id}`;
}

/** "₹12.8k" for the stat tile; exact rupees below 1,000. */
function compactRupees(n: number): string {
    return n >= 1000 ? `₹${(Math.round(n / 100) / 10).toLocaleString("en-IN")}k` : formatINRWithSymbol(n);
}

export default function ProfilePage() {
    const router = useRouter();
    const { logout: authLogout } = useAuth();

    const [user, setUser] = useState<User | null>(null);
    const [bookings, setBookings] = useState<Booking[]>([]);
    const [loading, setLoading] = useState(true);
    const [vendorId, setVendorId] = useState<string | null>(null);

    useEffect(() => {
        getMyVendor().then((vendor) => { if (vendor?.id) setVendorId(vendor.id); }).catch(() => { /* no vendor for this account */ });
    }, []);

    useEffect(() => {
        Promise.all([
            fetchCurrentUser().catch(() => null),
            // T9: the stats need every booking, not just the 3 shown below.
            getUserBookings({ limit: 50 }).catch(() => null),
        ]).then(([userData, bookingsResult]) => {
            if (userData) setUser(userData);
            else router.push(`/auth/login`);

            setBookings(bookingsResult?.bookings ?? []);
        }).finally(() => setLoading(false));
    }, [router]);

    const handleLogout = () => {
        // Go through AuthContext so the in-memory user + localStorage `user_meta`
        // are cleared too — calling authService.logout() directly only revoked
        // the server session, leaving the app-wide header still showing an
        // authenticated account.
        authLogout();
        router.push(`/auth/login`);
    };

    if (loading) return <div className="min-h-screen animate-pulse bg-slate-50" />;

    // T9: paid bookings only — an unpaid or expired request is not a trip and cost nothing.
    const stats = profileStats(bookings);
    const recent = bookings.slice(0, 3);
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    return (
        <div className="min-h-screen bg-white pb-20 sm:pb-28">
            <main className="max-w-md mx-auto px-4 sm:px-6 pt-6 sm:pt-10 space-y-8 sm:space-y-10">

                {/* Profile Header */}
                <section className="relative pt-10 pb-6 text-center animate-in fade-in slide-in-from-bottom-5 duration-700">
                    <div className="relative inline-block">
                        <div className="w-28 h-28 rounded-[3rem] border-8 border-slate-50 shadow-2xl overflow-hidden mb-6 mx-auto group ring-1 ring-slate-100">
                            {(user as any)?.profilePic ? (
                                <LocalImage
                                    src={(user as any).profilePic}
                                    alt="Profile"
                                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                                />
                            ) : (
                                // Same initials rule as the header and bottom nav
                                // (UX audit M10); the old dicebear seed fell back to
                                // "Yatri" and showed "YA".
                                <UserAvatar
                                    name={user?.name || `${(user as any)?.firstName || ''} ${(user as any)?.lastName || ''}`.trim()}
                                    className="w-full h-full bg-emerald-600 text-white text-3xl font-black"
                                    iconClassName="w-10 h-10"
                                />
                            )}
                        </div>
                        {/* No verified badge or "Verified Explorer" label here: nothing
                            about this account has actually been verified. Phone ownership
                            isn't checked at signup yet (PY-011 — no OTP provider is
                            configured), and the API doesn't expose a verification state to
                            render against, so both were unconditional decoration that
                            asserted a trust signal the platform hasn't earned. Reinstate
                            them driven by real verification state once OTP is live. */}
                    </div>

                    <div className="mt-4">
                        <Typography variant="h1" className="text-2xl sm:text-3xl font-bold text-slate-900">
                            {user?.name || `${(user as any)?.firstName || ''} ${(user as any)?.lastName || ''}`.trim() || "Yatri"}
                        </Typography>
                        {user?.phone && (
                            <p className="text-slate-400 font-medium text-sm mt-1">+91 {toNationalDigits(user.phone)}</p>
                        )}
                    </div>
                </section>

                {/* Stats Bar */}
                <div className="grid grid-cols-3 gap-3 animate-in fade-in slide-in-from-bottom-3 duration-700 delay-100">
                    {[
                        { label: "Paid trips", value: String(stats.trips) },
                        { label: "Completed", value: String(stats.completed) },
                        { label: "Spent", value: stats.spent > 0 ? compactRupees(stats.spent) : "—" },
                    ].map((stat) => (
                        <div key={stat.label} className="bg-slate-50 rounded-2xl p-4 text-center border border-slate-100">
                            <p className="text-xl font-bold text-slate-900">{stat.value}</p>
                            <p className="text-[11px] font-medium text-slate-400 mt-1">{stat.label}</p>
                        </div>
                    ))}
                </div>

                <PinOffer returnTo="/profile" />

                {/* Recent Bookings */}
                <section className="animate-in fade-in slide-in-from-bottom-3 duration-700 delay-200">
                    <div className="flex justify-between items-end mb-4 px-1">
                        <Typography variant="h2" className="text-base font-bold text-slate-900">
                            Recent Bookings
                        </Typography>
                        <Link href={`/bookings`} className="-my-3 -mr-2 inline-flex min-h-11 items-center px-2 text-xs font-semibold text-emerald-600 hover:text-emerald-700">
                            All Trips
                        </Link>
                    </div>

                    {recent.length === 0 ? (
                        <div className="py-10 text-center rounded-3xl bg-slate-50 border border-slate-100">
                            <Icon name="mountain" className="w-9 h-9 mx-auto mb-4 text-slate-300" />
                            <p className="text-slate-400 font-medium text-sm">No journeys yet.</p>
                            <button
                                onClick={() => router.push(`/builder`)}
                                className="mt-4 text-xs font-semibold text-emerald-600 underline"
                            >
                                Plan your first trip
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {recent.map((booking) => (
                                <div
                                    key={booking.id}
                                    onClick={() => router.push(`/bookings/${booking.id}`)}
                                    className="premium-card p-4 flex items-center gap-4 group cursor-pointer active:scale-[0.98] transition-all"
                                >
                                    <div className="relative w-16 h-16 rounded-2xl overflow-hidden shrink-0 shadow-sm">
                                        {tripPhoto(booking) ? (
                                            <LocalImage
                                                src={tripPhoto(booking)!}
                                                alt={getTripTitle(booking)}
                                                className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                                            />
                                        ) : (
                                            <CoverArt variant="compact" name={getTripTitle(booking)} category={booking.items?.[0]?.category} className="absolute inset-0" />
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <h4 className="font-semibold text-slate-900 leading-tight truncate text-sm">
                                            {getTripTitle(booking)}
                                        </h4>
                                        <p className="text-xs text-slate-400 font-medium mt-1">
                                            {booking.travelDate
                                                ? formatDate(booking.travelDate)
                                                : "Date TBD"}
                                        </p>
                                        <div className="mt-1.5">
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${TONE_STYLE[tripStatusTone(tripStatusLabel(booking, today))]}`}>
                                                {tripStatusLabel(booking, today)}
                                            </span>
                                        </div>
                                    </div>
                                    <p className="text-sm font-bold text-slate-900 shrink-0">
                                        {formatINRWithSymbol(booking.totalAmount)}
                                    </p>
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                {/* Menu list — only real, working destinations; no placeholder links
                    to pages that don't exist yet (Saved Places / Reviews / Payment
                    Methods aren't built). */}
                <section className="animate-in fade-in slide-in-from-bottom-3 duration-700 delay-300 rounded-3xl border border-slate-100 divide-y divide-slate-100 overflow-hidden">
                    {vendorId && (
                        <button
                            onClick={() => router.push(`/profile/vendor`)}
                            className="w-full flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors group"
                        >
                            <span className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 shrink-0">
                                <Icon name="briefcase" className="w-4 h-4" />
                            </span>
                            <span className="flex-1 text-left text-sm font-medium text-slate-900">Switch to vendor profile</span>
                            <Icon name="compass" className="w-4 h-4 text-slate-300 group-hover:text-slate-500 transition-colors" />
                        </button>
                    )}
                    <button
                        onClick={() => router.push(`/bookings`)}
                        className="w-full flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors group"
                    >
                        <span className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 shrink-0">
                            <Icon name="mountain" className="w-4 h-4" />
                        </span>
                        <span className="flex-1 text-left text-sm font-medium text-slate-900">My Bookings</span>
                        <Icon name="compass" className="w-4 h-4 text-slate-300 group-hover:text-slate-500 transition-colors" />
                    </button>
                    <button
                        onClick={() => router.push(`/profile/edit`)}
                        className="w-full flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors group"
                    >
                        <span className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 shrink-0">
                            <Icon name="edit" className="w-4 h-4" />
                        </span>
                        <span className="flex-1 text-left text-sm font-medium text-slate-900">Edit Profile</span>
                        <Icon name="compass" className="w-4 h-4 text-slate-300 group-hover:text-slate-500 transition-colors" />
                    </button>
                    <button
                        onClick={() => router.push(`/requests`)}
                        className="w-full flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors group"
                    >
                        <span className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 shrink-0">
                            <Icon name="compass" className="w-4 h-4" />
                        </span>
                        <span className="flex-1 text-left text-sm font-medium text-slate-900">My trip requests</span>
                        <Icon name="compass" className="w-4 h-4 text-slate-300 group-hover:text-slate-500 transition-colors" />
                    </button>
                    {/* T16: moved here from the traveller bottom bar. */}
                    {!vendorId && (
                        <button
                            onClick={() => router.push(`/vendor/onboarding`)}
                            data-testid="profile-become-host"
                            className="w-full flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors group"
                        >
                            <span className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 shrink-0">
                                <Icon name="home" className="w-4 h-4" />
                            </span>
                            <span className="flex-1 text-left">
                                <span className="block text-sm font-medium text-slate-900">List your stay, ride or activity</span>
                                <span className="block text-xs text-slate-500">Become a host on Pahari Yatri</span>
                            </span>
                            <Icon name="compass" className="w-4 h-4 text-slate-300 group-hover:text-slate-500 transition-colors" />
                        </button>
                    )}
                    <button
                        onClick={() => router.push(`/about`)}
                        className="w-full flex items-center gap-4 px-5 py-4 hover:bg-slate-50 transition-colors group"
                    >
                        <span className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-500 shrink-0">
                            <Icon name="help" className="w-4 h-4" />
                        </span>
                        <span className="flex-1 text-left text-sm font-medium text-slate-900">Help &amp; Support</span>
                        <Icon name="compass" className="w-4 h-4 text-slate-300 group-hover:text-slate-500 transition-colors" />
                    </button>
                </section>

                <Button
                    className="w-full h-12 rounded-2xl bg-slate-50 text-slate-500 font-semibold text-sm border border-slate-100 hover:bg-red-50 hover:text-red-500 hover:border-red-100 transition-all"
                    onClick={handleLogout}
                >
                    Sign Out
                </Button>
            </main>
        </div>
    );
}

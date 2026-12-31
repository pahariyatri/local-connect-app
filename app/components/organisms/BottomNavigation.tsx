"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { useLocalizationContext } from "@/contexts/LocalizationContext";
import UserAvatar from "../molecules/UserAvatar";
import { useVendorKind } from "@/hooks/useVendorKind";
import { activeVendorTab, vendorNav, type VendorTab } from "@/utils/vendorHome";

const VENDOR_TAB_ICON: Record<VendorTab, React.ReactNode> = {
  today: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" /></>,
  bookings: <><path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></>,
  calendar: <><rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></>,
  services: <><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" /><polyline points="3.27 6.96 12 12.01 20.73 6.96" /><line x1="12" y1="22.08" x2="12" y2="12" /></>,
  requests: <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />,
  partners: <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>,
  find: <><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></>,
};

/**
 * Mobile Bottom Navigation Bar
 * Standardized 5-tab mobile UX, authenticated users only (see the `!user`
 * early return below) — logged-out visitors get no bottom nav at all:
 * 1. Logged-in Travelers (Explore | My Trips | Plan Trip | Partner | Account)
 * 2. Logged-in hosts (Today | Bookings | Calendar | Services) and travel
 *    agents (Requests | Partners | Find partners); account is the header avatar.
 */
export default function BottomNavigation({
}: {
}) {
  const pathname = usePathname() || "";
  const { user } = useAuth();
  const { dict } = useLocalizationContext();

  const isVendor = !!user && /vendor|host|broker/i.test(user.role || "");
  const { kind: vendorKind } = useVendorKind(isVendor);
  // ?view=calendar lights the Calendar tab on /vendor/bookings (read after navigation, no Suspense needed).
  const [search, setSearch] = useState("");
  useEffect(() => { setSearch(typeof window !== "undefined" ? window.location.search : ""); }, [pathname]);

  // Hide bottom navigation bar on transactional flows where a dedicated sticky footer action bar exists
  const isTransactionalFlow =
    pathname.startsWith(`/builder`) ||
    pathname.startsWith(`/results`) ||
    pathname.startsWith(`/journey`);

  if (isTransactionalFlow) {
    return null;
  }

  // Admin has its own in-page tab navigation (Command Overview / Vendor Queue
  // / etc.) — the traveler tabs here (Explore/My Trips/Plan/Partner/Profile)
  // are irrelevant to a Super Admin and, being `fixed bottom-0`, previously
  // overlapped real dashboard content on mobile (confirmed live, AUDIT-056).
  if (pathname.startsWith(`/admin`)) {
    return null;
  }

  // Logged-out visitors get no bottom nav — the guest-facing Explore/Plan/
  // Sign-in tabs this bar used to show for `!user` are gone; those actions
  // live in the top Header for anonymous visitors instead.
  if (!user) {
    return null;
  }

  const navDict = dict?.nav || {};
  const commonDict = dict?.page?.common?.actions || {};


  // Check route active statuses
  const isExploreActive =
    pathname === `/` ||
    pathname.startsWith(`/explore`) ||
    pathname.startsWith(`/search`) ||
    (pathname.startsWith(`/vendor/`) &&
      !pathname.includes("/vendor/dashboard") &&
      !pathname.includes("/vendor/services") &&
      !pathname.includes("/vendor/onboarding") &&
      !pathname.includes("/vendor/bookings") &&
      !pathname.includes("/vendor/community"));

  const isPlanActive =
    pathname.startsWith(`/builder`) ||
    pathname.startsWith(`/journey`);

  const isPartnerActive = pathname.startsWith(`/vendor/onboarding`);
  const isBookingsActive = pathname.startsWith(`/bookings`);
  const isProfileActive = pathname.startsWith(`/profile`);

  // Vendor tabs (utils/vendorHome.ts, UX audit H5 / A1)
  const activeTab = activeVendorTab(pathname, search);

  return (
    <nav
      id="mobile-bottom-navigation"
      aria-label="Mobile Bottom Navigation"
      className="fixed bottom-0 left-0 right-0 z-50 md:hidden bg-white/95 backdrop-blur-xl border-t border-slate-200/90 shadow-[0_-6px_25px_rgba(0,0,0,0.06)] px-2 py-1.5 transition-all"
      style={{ paddingBottom: "max(0.375rem, env(safe-area-inset-bottom))" }}
    >
      <div className={`max-w-md mx-auto grid ${isVendor ? (vendorNav(vendorKind).length === 3 ? "grid-cols-3" : "grid-cols-4") : "grid-cols-5"} items-center justify-items-center h-14`}>
        
        {/* ─── CASE 1: VENDOR LOGGED IN (host: Today, Bookings, Calendar, Services; agent: Requests, Partners, Find partners) ─── */}
        {isVendor ? (
          <>
            {vendorNav(vendorKind).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <Link
                  key={tab.id}
                  href={tab.href}
                  data-testid={`vendor-tab-${tab.id}`}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center justify-center w-full min-h-[44px] py-1 rounded-xl transition-all active:scale-90 ${
                    active ? "text-emerald-600 font-bold" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <div className="relative">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={active ? "2.5" : "2"} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5" aria-hidden="true">
                      {VENDOR_TAB_ICON[tab.id]}
                    </svg>
                    {active && <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-emerald-600" />}
                  </div>
                  <span className="text-[10px] tracking-tight mt-0.5 leading-none font-medium">{tab.label}</span>
                </Link>
              );
            })}
          </>
        ) : (
          /* ─── CASE 2: LOGGED-IN TRAVELER (guests never reach this component) ─── */
          <>
            {/* Tab 1: Explore */}
            <Link
              href={`/explore`}
              className={`flex flex-col items-center justify-center w-full py-1 rounded-xl transition-all active:scale-90 ${
                isExploreActive ? "text-emerald-600 font-bold" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <div className="relative">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={isExploreActive ? "2.5" : "2"} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                  <circle cx="12" cy="12" r="10" />
                  <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" fill={isExploreActive ? "currentColor" : "none"} fillOpacity="0.2" />
                </svg>
                {isExploreActive && <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-emerald-600" />}
              </div>
              <span className="text-[10px] tracking-tight mt-0.5 leading-none font-medium">
                {navDict.explore || commonDict.explore || "Explore"}
              </span>
            </Link>

            {/* Tab 2: My Trips / Bookings */}
            <Link
              href={`/bookings`}
              className={`flex flex-col items-center justify-center w-full py-1 rounded-xl transition-all active:scale-90 ${
                isBookingsActive ? "text-emerald-600 font-bold" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <div className="relative">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={isBookingsActive ? "2.5" : "2"} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                {isBookingsActive && <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-emerald-600" />}
              </div>
              <span className="text-[10px] tracking-tight mt-0.5 leading-none font-medium">
                {commonDict.my_bookings || "My Trips"}
              </span>
            </Link>

            {/* Tab 3: Plan Trip (Center Hero Button) */}
            <Link
              href={`/builder`}
              className="flex flex-col items-center justify-center -mt-4 group active:scale-95 transition-transform"
              aria-label="Plan a Trip"
            >
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg transition-all ${
                  isPlanActive
                    ? "bg-slate-900 text-white shadow-emerald-500/25 ring-2 ring-emerald-500 ring-offset-2"
                    : "bg-emerald-600 text-white shadow-emerald-600/30 group-hover:scale-105"
                }`}
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-5 h-5"
                >
                  <path d="m8 3 4 8 5-5 5 15H2L8 3z" />
                </svg>
              </div>
              <span
                className={`text-[10px] font-black tracking-wider uppercase mt-1 leading-none ${
                  isPlanActive ? "text-slate-900" : "text-emerald-700"
                }`}
              >
                {navDict.plan || "Plan"}
              </span>
            </Link>

            {/* Tab 4: Partner */}
            <Link
              href={`/vendor/onboarding`}
              className={`flex flex-col items-center justify-center w-full py-1 rounded-xl transition-all active:scale-90 ${
                isPartnerActive ? "text-emerald-600 font-bold" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <div className="relative">
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={isPartnerActive ? "2.5" : "2"} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
                  <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                  <polyline points="9 22 9 12 15 12 15 22" />
                </svg>
                {isPartnerActive && <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-emerald-600" />}
              </div>
              <span className="text-[10px] tracking-tight mt-0.5 leading-none font-medium">
                {navDict.partner || "Partner"}
              </span>
            </Link>

            {/* Tab 5: Account */}
            <Link
              href={`/profile`}
              className={`flex flex-col items-center justify-center w-full py-1 rounded-xl transition-all active:scale-90 ${
                isProfileActive ? "text-emerald-600 font-bold" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <div className="relative">
                {/* Same avatar as the header (UserAvatar, UX audit M10). */}
                <UserAvatar
                  name={user.name}
                  className={`w-5 h-5 rounded-full text-[9px] font-black ${isProfileActive ? "bg-emerald-600 text-white" : "bg-slate-200 text-slate-700"}`}
                  iconClassName="w-3 h-3"
                />
                {isProfileActive && <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-emerald-600" />}
              </div>
              <span className="text-[10px] tracking-tight mt-0.5 leading-none font-medium">
                {commonDict.profile || "Account"}
              </span>
            </Link>
          </>
        )}

      </div>
    </nav>
  );
}

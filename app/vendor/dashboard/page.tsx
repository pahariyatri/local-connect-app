"use client";

import React, { useState } from "react";
import Link from "next/link";
import Typography from "../../components/atoms/Typography";
import PayoutBanner from "../components/PayoutBanner";
import VendorDashboardOverview from "./components/VendorDashboardOverview";
import { useLocalizationContext } from "@/contexts/LocalizationContext";
import { useAuth } from "@/contexts/AuthContext";

import { Icon } from '../../components/atoms/Icon';

type DashIconName = 'calendar' | 'home' | 'calendar-days' | 'wallet' | 'file' | 'users' | 'chat';
// Map legacy local names to shared icon names
const ICON_MAP: Record<DashIconName, Parameters<typeof Icon>[0]['name']> = {
  calendar: 'calendar',
  home: 'home',
  'calendar-days': 'calendar-days',
  wallet: 'wallet',
  file: 'file',
  users: 'users',
  chat: 'chat',
};
function DashIcon({ name, className = '' }: { name: DashIconName; className?: string }) {
  return <Icon name={ICON_MAP[name]} className={className} />;
}

export default function VendorDashboardPage() {
  const { dict } = useLocalizationContext();
  const { user } = useAuth();
  // "Welcome back" only once this vendor actually has services or bookings.
  const [hasActivity, setHasActivity] = useState<boolean | null>(null);

  if (!dict) return <div className="min-h-screen bg-slate-50" />;
  const res = dict.page.vendor_dashboard;
  const firstName = user?.name?.split(" ")[0] || "there";
  const greeting = (hasActivity ? (res.welcome_back ?? "Welcome back, {name}! 👋") : (res.welcome ?? "Welcome, {name}! 👋")).replace("{name}", firstName);

  const managementLinks: { name: string; icon: DashIconName; route: string; desc: string }[] = [
    { name: res.tabs.bookings, icon: "calendar", route: `/vendor/bookings`, desc: "Manage guest bookings" },
    { name: res.tabs.services, icon: "home", route: `/vendor/services`, desc: "Inventory & pricing" },
    { name: "Today", icon: "calendar-days", route: `/vendor/today`, desc: "Requests and availability" },
  ];

  return (
    <div className="max-w-5xl mx-auto px-4">
        {/* Hub Header */}
        <header className="mb-6 sm:mb-8 animate-in fade-in slide-in-from-bottom-5 duration-700">
            <Typography variant="h1" className="text-2xl sm:text-3xl font-bold text-slate-900 leading-tight">
                {hasActivity === null ? <span className="invisible">Welcome</span> : greeting}
            </Typography>
            <p className="text-slate-500 text-sm mt-1">Here&apos;s your business summary</p>
        </header>

        <div className="mb-6"><PayoutBanner /></div>

        {/* Real-time Insights */}
        <section className="animate-in fade-in slide-in-from-bottom-5 duration-1000 delay-200">
            <VendorDashboardOverview dict={dict} onLoaded={setHasActivity} />
        </section>
        
    </div>
  );
}
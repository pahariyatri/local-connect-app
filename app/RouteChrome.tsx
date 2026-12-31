"use client";

import { usePathname } from "next/navigation";
import Header from "./components/organisms/Header";
import BottomNavigation from "./components/organisms/BottomNavigation";
import { isAuthRoute as isAuthPath, showBottomNav as showBottomNavFor } from "@/utils/routeChrome";

export default function RouteChrome({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const isAuthRoute = isAuthPath(pathname);
  const hasOwnTopNav =
    /^\/(bookings|results)(\/|$)/.test(pathname) ||
    /^\/vendor\/(?!dashboard|bookings|calendar|today|onboarding|partnerships|payouts|requests|services)[^/]+(\/|$)/.test(
      pathname,
    );
  const showBottomNav = showBottomNavFor(pathname);

  return (
    <>
      {!isAuthRoute && !hasOwnTopNav && <Header />}
      <div className={`page-fade-in ${showBottomNav ? "pb-24 md:pb-0" : ""}`}>
        {children}
      </div>
      {showBottomNav && <BottomNavigation />}
    </>
  );
}
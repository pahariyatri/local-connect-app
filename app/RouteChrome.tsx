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
  const showBottomNav = showBottomNavFor(pathname);

  return (
    <>
      {/* One header everywhere (UX audit M7): the slanted "SERVICE DETAILS /
          REQUEST TO BOOK" and "← BOOKINGS" bars (TopNavigation) are gone. */}
      {!isAuthRoute && <Header />}
      {/* flex-1: the root wrapper is a min-h-screen flex column with
          justify-between, which pushed short pages (My requests,
          Notifications) to the bottom and left a big blank area under the
          header (UX audit M5). Growing this block keeps content at the top. */}
      <div className={`page-fade-in flex-1 ${showBottomNav ? "pb-24 md:pb-0" : ""}`}>
        {children}
      </div>
      {showBottomNav && <BottomNavigation />}
    </>
  );
}
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Loading from "@/app/components/atoms/Loading";
import { useVendorKind } from "@/hooks/useVendorKind";
import { vendorHome } from "@/utils/vendorHome";

/**
 * The old Overview repeated what Today and Bookings already show (UX audit
 * H5), and gave travel agents the homestay dashboard (A1). It is now only a
 * hub: login and old links land here and are sent on to the right home —
 * Today for a host, Requests for a travel agent (utils/vendorHome.ts).
 */
export default function VendorDashboardHub() {
  const router = useRouter();
  const { kind, hasVendor, resolving } = useVendorKind();

  useEffect(() => {
    if (resolving) return;
    if (hasVendor === false) { router.replace("/vendor/onboarding"); return; }
    router.replace(vendorHome(kind));
  }, [resolving, hasVendor, kind, router]);

  return <Loading />;
}

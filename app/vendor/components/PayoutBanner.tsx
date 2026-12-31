"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getMyVendor } from "@/services/vendorService";

/**
 * Shown to a vendor who has not added payout details yet. Payout is not asked
 * during onboarding. Renders nothing until the vendor record has loaded, so it
 * never flashes for vendors who already have payout details.
 */
/**
 * UX audit H3: the banner's "Add" opened Earnings, which has nowhere to add
 * payout details, so a host hit a dead end. It stays hidden until a real
 * payout-details form exists; then point the link at that form and set this
 * to true.
 */
export const PAYOUT_FORM_EXISTS = false;

export default function PayoutBanner() {
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!PAYOUT_FORM_EXISTS) return;
    let cancelled = false;
    getMyVendor()
      .then((vendor: any) => {
        if (cancelled || !vendor?.id) return;
        const p = vendor.payoutDetails;
        const has = p && typeof p === "object" && Object.keys(p).length > 0;
        setMissing(!has);
      })
      .catch(() => { /* no banner if we cannot tell */ });
    return () => { cancelled = true; };
  }, []);

  if (!PAYOUT_FORM_EXISTS || !missing) return null;
  return (
    <div role="status" data-testid="payout-banner" className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200">
      <p className="text-sm font-semibold text-amber-900 min-w-0">Add payout details to receive payments</p>
      <Link href="/vendor/payouts" className="shrink-0 inline-flex items-center min-h-[44px] px-4 rounded-xl bg-amber-700 text-white text-sm font-semibold">
        Add
      </Link>
    </div>
  );
}

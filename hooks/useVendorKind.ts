"use client";

import { useEffect, useState } from "react";
import { getMyVendor } from "@/services/vendorService";
import { vendorKindOf, type VendorKind } from "@/utils/vendorHome";

const KEY = "vendorKind";

/**
 * Host or travel agent, from the signed-in vendor's own record (types).
 * The last answer is kept in localStorage only as a first-paint hint so the
 * tabs do not flicker; GET /vendors/mine (cached by the API client) always
 * decides. Cleared on logout together with "vendorId".
 */
export function useVendorKind(enabled = true): { kind: VendorKind | null; hasVendor: boolean | null; resolving: boolean } {
  const [kind, setKind] = useState<VendorKind | null>(() => {
    if (typeof window === "undefined" || !enabled) return null;
    try {
      const v = window.localStorage.getItem(KEY);
      return v === "agency" || v === "host" ? v : null;
    } catch { return null; }
  });
  const [hasVendor, setHasVendor] = useState<boolean | null>(null);
  const [resolving, setResolving] = useState(enabled);

  useEffect(() => {
    if (!enabled) { setResolving(false); return; }
    let cancelled = false;
    getMyVendor()
      .then((vendor: any) => {
        if (cancelled) return;
        if (!vendor?.id) { setHasVendor(false); return; }
        const k = vendorKindOf(vendor.types);
        setKind(k);
        setHasVendor(true);
        try { window.localStorage.setItem(KEY, k); } catch { /* non-fatal */ }
      })
      .catch(() => { if (!cancelled) setHasVendor(null); })
      .finally(() => { if (!cancelled) setResolving(false); });
    return () => { cancelled = true; };
  }, [enabled]);

  return { kind, hasVendor, resolving };
}

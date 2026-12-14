"use client";

import { useEffect, useState } from "react";
import { getMyVendor } from "@/services/vendorService";

/**
 * The signed-in user's vendor id, always confirmed against GET /vendors/mine.
 *
 * localStorage("vendorId") used to be trusted on its own. If another vendor had
 * signed in earlier in the same browser, a stale id survived, and every
 * /booking/vendor/:id call then returned 403. The cached id now only names
 * the vendor until the server answers.
 */
export function useMyVendorId(): { vendorId: string | null; resolving: boolean } {
  const [vendorId, setVendorId] = useState<string | null>(null);
  const [resolving, setResolving] = useState(true);

  useEffect(() => {
    let cancelled = false;
    getMyVendor()
      .then((vendor: any) => {
        if (cancelled) return;
        const id = vendor?.id ?? null;
        setVendorId(id);
        try {
          if (id) window.localStorage.setItem("vendorId", id);
          else window.localStorage.removeItem("vendorId");
        } catch { /* storage unavailable: non-fatal */ }
      })
      .catch(() => { if (!cancelled) setVendorId(null); })
      .finally(() => { if (!cancelled) setResolving(false); });
    return () => { cancelled = true; };
  }, []);

  return { vendorId, resolving };
}

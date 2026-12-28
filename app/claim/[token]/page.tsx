"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/apiClient";
import { claimVendorProfile, getClaimInfo } from "@/services/prebuiltVendorService";
import { toApiUiError } from "@/utils/apiErrors";

/**
 * A vendor opens the claim link Pahari Yatri sent after the call. They sign
 * in with the number the link is bound to (OTP-verified), claim the
 * prepared profile, then edit it, add photos and prices, and submit each
 * service for review. Nothing is public until admin approves.
 */
export default function ClaimPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { user, authStatus, refreshUser } = useAuth();
  const [info, setInfo] = useState<{ businessName: string; services: string[]; phoneLast4: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [needsRelogin, setNeedsRelogin] = useState(false);

  useEffect(() => {
    if (!token) return;
    getClaimInfo(token).then(setInfo).catch((err) => setError(toApiUiError(err, "This link is not valid.").message));
  }, [token]);

  const claim = async () => {
    setBusy(true); setError(null);
    try {
      await claimVendorProfile(token);
      // Pick up the new Vendor role exactly once (single-use refresh tokens),
      // the same way vendor onboarding's confirmation page does.
      let ok = false;
      try { await api.post("/auth/token/refresh"); ok = true; } catch { ok = false; }
      if (ok) { await refreshUser(); router.replace("/vendor/services?claimed=1"); }
      else setNeedsRelogin(true);
    } catch (err) {
      const e = err as { statusCode?: number; message?: string };
      setError(e?.statusCode && [400, 403, 410].includes(e.statusCode) && e.message ? e.message : toApiUiError(err, "Could not claim this profile.").message);
    } finally { setBusy(false); }
  };

  const loginHref = `/auth/login?redirectTo=${encodeURIComponent(`/claim/${token}`)}`;

  return (
    <main className="max-w-lg mx-auto px-4 pt-10 pb-24" data-testid="claim-page">
      <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 sm:p-8">
        <p className="text-xs font-semibold text-emerald-700">Pahari Yatri for partners</p>
        {error && !info && <><h1 className="text-2xl font-black text-slate-900 mt-1">Link not available</h1><p className="text-sm text-slate-600 mt-2" role="alert">{error}</p></>}
        {!error && !info && <div className="h-24 rounded-2xl bg-slate-100 animate-pulse mt-3" />}
        {info && (
          <>
            <h1 className="text-2xl font-black text-slate-900 mt-1 break-words">{info.businessName}</h1>
            <p className="text-sm text-slate-700 mt-2">
              We prepared a draft profile for your business from public information. Claim it to check the details, add your own
              photos and prices, and send it for review. <strong>Nothing is public until we approve it.</strong>
            </p>
            {info.services.length > 0 && (
              <ul className="mt-4 space-y-1 text-sm text-slate-800">
                {info.services.map((s) => <li key={s} className="flex gap-2"><span aria-hidden="true">•</span>{s}</li>)}
              </ul>
            )}
            <p className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">This link works once, only with the mobile number ending <strong>{info.phoneLast4}</strong>.</p>
            {error && <p className="mt-3 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3" role="alert">{error}</p>}
            {needsRelogin ? (
              <div className="mt-5 space-y-2">
                <p className="text-sm text-slate-700">Profile claimed. Please sign in again to open your dashboard.</p>
                <Link href="/auth/login?redirectTo=/vendor/services" className="flex min-h-[48px] items-center justify-center rounded-2xl bg-emerald-700 text-white text-sm font-semibold">Sign in</Link>
              </div>
            ) : authStatus === "hydrating" ? null : user ? (
              <button type="button" onClick={claim} disabled={busy} data-testid="claim-submit" className="mt-5 w-full min-h-[48px] rounded-2xl bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50">
                {busy ? "Claiming…" : "Claim this profile"}
              </button>
            ) : (
              <Link href={loginHref} data-testid="claim-login" className="mt-5 flex min-h-[48px] items-center justify-center rounded-2xl bg-emerald-700 text-white text-sm font-semibold">
                Sign in with the number ending {info.phoneLast4}
              </Link>
            )}
          </>
        )}
      </div>
    </main>
  );
}

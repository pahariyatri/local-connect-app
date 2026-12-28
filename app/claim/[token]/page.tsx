"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/apiClient";
import { claimVendorProfile, getClaimInfo, setupPinFromClaimLink } from "@/services/prebuiltVendorService";
import { isWeakPin } from "@/utils/validation";
import { toApiUiError } from "@/utils/apiErrors";

/**
 * A vendor opens the claim link Pahari Yatri sent in their WhatsApp chat.
 * First time: they set a 4-digit PIN right here (no OTP; the link is bound to
 * their number and works once) and are signed in with the profile claimed.
 * Already have a PIN: they sign in with it and claim. Then they edit the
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
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);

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

  const setupPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null); setError(null);
    if (!/^\d{4}$/.test(pin)) return setPinError("Enter a 4-digit PIN.");
    if (pin !== confirmPin) return setPinError("The two PINs do not match.");
    if (isWeakPin(pin)) return setPinError("This PIN is too easy to guess. Avoid 1234, 0000 or repeated digits.");
    setBusy(true);
    try {
      await setupPinFromClaimLink(token, pin, confirmPin);
      await refreshUser();
      router.replace("/vendor/services?claimed=1");
    } catch (err) {
      const ex = err as { statusCode?: number; message?: string };
      if (ex?.statusCode === 409) setPinError("This number already has a PIN. Use “Sign in” below, then claim.");
      else setError(ex?.statusCode && [400, 403, 410].includes(ex.statusCode) && ex.message ? ex.message : toApiUiError(err, "Could not set your PIN.").message);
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
              <>
                <form onSubmit={setupPin} className="mt-5 space-y-3" data-testid="claim-pin-setup">
                  <p className="text-sm font-semibold text-slate-900">First time here? Set a 4-digit PIN</p>
                  <p className="text-xs text-slate-600">You will sign in with the number ending {info.phoneLast4} and this PIN from now on.</p>
                  <label className="block text-xs font-medium text-slate-700">
                    PIN
                    <input type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} data-testid="claim-pin"
                      className="mt-1 w-full min-h-[48px] rounded-xl border border-slate-300 px-3 text-lg tracking-[0.5em]" />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    Confirm PIN
                    <input type="password" inputMode="numeric" autoComplete="new-password" maxLength={4} value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 4))} data-testid="claim-pin-confirm"
                      className="mt-1 w-full min-h-[48px] rounded-xl border border-slate-300 px-3 text-lg tracking-[0.5em]" />
                  </label>
                  {pinError && <p className="text-sm text-red-700" role="alert">{pinError}</p>}
                  <button type="submit" disabled={busy} data-testid="claim-pin-submit" className="w-full min-h-[48px] rounded-2xl bg-emerald-700 text-white text-sm font-semibold disabled:opacity-50">
                    {busy ? "Setting up…" : "Set PIN and claim"}
                  </button>
                </form>
                <Link href={loginHref} data-testid="claim-login" className="mt-3 flex min-h-[44px] items-center justify-center rounded-2xl border border-slate-300 text-sm font-semibold text-slate-800">
                  Already have a PIN? Sign in
                </Link>
              </>
            )}
          </>
        )}
      </div>
    </main>
  );
}

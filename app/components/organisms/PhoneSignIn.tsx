"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { requestOtp, verifyOtp } from "@/services/authService";
import { fetchCurrentUser, updateUser } from "@/services/userService";
import { sessionTracker } from "@/services/sessionService";
import { useAuth } from "@/contexts/AuthContext";
import { toAuthUiError } from "@/utils/authErrors";
import { isValidPhone, sanitizePhone, PHONE_LENGTH } from "@/utils/validation";
import { rememberAuthName, rememberAuthPhone, recallAuthName, recallAuthPhone, rememberPinTicket } from "@/lib/authPhone";

/**
 * T3 (UX audit 2026-12-31): sign in from the booking page itself.
 * Phone + name on the booking page → one "Continue" → the code appears in
 * place (auto-submits) → signed in → the page sends the request. A PIN is
 * offered afterwards, never in the way.
 *
 * The app never asks whether a number has an account: every number gets the
 * same OTP request (existing per-phone and per-IP limits). Only AFTER the
 * code is verified does the server say what is next:
 *   signed_in — new (or PIN-less) traveller: session set, ticket for a PIN later
 *   pin_login — this number already has a PIN: go to the PIN screen
 *   pin_setup — any other PIN-less account (e.g. a host): PIN setup as before
 */

const OTP_LENGTH = 6;
const DEFAULT_RESEND = 45;

/** findOrCreateVerifiedUser's placeholder name. */
const isPlaceholderName = (first?: string, last?: string) => first === "User" && !last;

export type PhoneSignInOutcome =
  | { kind: "signed_in" }
  | { kind: "pin_login" }
  | { kind: "pin_setup"; ticket: string };

export function usePhoneSignIn(onOutcome: (o: PhoneSignInOutcome) => void) {
  const { login } = useAuth();
  // Latest callback without re-creating verify() on every render.
  const outcomeRef = useRef(onOutcome);
  outcomeRef.current = onOutcome;
  const [phone, setPhoneRaw] = useState(() => recallAuthPhone(null));
  const [name, setName] = useState(() => recallAuthName());
  const [step, setStep] = useState<"details" | "code">("details");
  const [touched, setTouched] = useState(false);
  const [challengeId, setChallengeId] = useState("");
  const [otp, setOtp] = useState<string[]>(Array(OTP_LENGTH).fill(""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState(0);
  const verifyingRef = useRef(false);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown]);

  const setPhone = (v: string) => setPhoneRaw(sanitizePhone(v));
  const phoneValid = isValidPhone(phone);
  const nameValid = name.trim().length >= 2;
  const detailsError = !phoneValid ? "Enter your 10-digit mobile number." : !nameValid ? "Enter your name for the host." : null;

  /** Step 1: send the code. Same request for every number — nothing reveals who has an account. */
  const start = useCallback(async (): Promise<boolean> => {
    setTouched(true);
    if (detailsError || busy) return false;
    setBusy(true);
    setError(null);
    try {
      const challenge = await requestOtp(phone);
      rememberAuthPhone(phone);
      rememberAuthName(name);
      setChallengeId(challenge.challengeId);
      setCountdown(challenge.resendAfterSeconds || DEFAULT_RESEND);
      setOtp(Array(OTP_LENGTH).fill(""));
      setStep("code");
      return true;
    } catch (err) {
      const ui = toAuthUiError(err);
      setError(ui.retryAfterSeconds ? `${ui.message} (wait ~${ui.retryAfterSeconds}s)` : ui.message);
      return false;
    } finally {
      setBusy(false);
    }
  }, [busy, detailsError, name, phone]);

  /** Step 2: verify. Auto-runs when the 6th digit lands. */
  const verify = useCallback(async (digits?: string[]) => {
    const code = (digits ?? otp).join("");
    if (code.length < OTP_LENGTH || verifyingRef.current) return;
    verifyingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await verifyOtp(challengeId, code, { startSession: true });
      if (result.nextStep === "signed_in") {
        const profile: any = await fetchCurrentUser();
        let displayName = profile?.name || `${profile?.firstName || ""} ${profile?.lastName || ""}`.trim();
        // Save the name typed on the booking page instead of a separate name screen.
        if (profile?.id && isPlaceholderName(profile.firstName, profile.lastName) && name.trim()) {
          const [first, ...rest] = name.trim().split(/\s+/);
          await updateUser(profile.id, { firstName: first.slice(0, 50), lastName: rest.join(" ").slice(0, 50) }).catch(() => undefined);
          displayName = name.trim();
        }
        if (profile?.id) sessionTracker.linkUser(profile.id);
        login({ id: profile?.id, name: displayName || "User", email: profile?.email || "", phone: profile?.phone || "", role: profile?.role || "User", hasPin: Boolean(profile?.pinSetAt) } as any);
        // After login() (which clears any older offer): keep this one for this user only.
        rememberPinTicket(result.addPinTicket, profile?.id);
        outcomeRef.current({ kind: "signed_in" });
        return;
      }
      if (result.nextStep === "pin_setup" && result.setupTicket) {
        outcomeRef.current({ kind: "pin_setup", ticket: result.setupTicket });
        return;
      }
      outcomeRef.current({ kind: "pin_login" });
    } catch (err) {
      setError(toAuthUiError(err).message);
      setOtp(Array(OTP_LENGTH).fill(""));
    } finally {
      verifyingRef.current = false;
      setBusy(false);
    }
  }, [challengeId, login, name, otp]);

  const resend = useCallback(async () => {
    if (countdown > 0 || busy) return;
    await start();
  }, [busy, countdown, start]);

  const changeNumber = () => {
    setStep("details");
    setError(null);
    setOtp(Array(OTP_LENGTH).fill(""));
  };

  return { phone, setPhone, name, setName, step, touched, setTouched, otp, setOtp, busy, error, countdown, phoneValid, nameValid, detailsError, start, verify, resend, changeNumber };
}

export type PhoneSignInState = ReturnType<typeof usePhoneSignIn>;

/** The fields, shown in the booking page above the price. The page's bottom bar drives start()/verify(). */
export default function PhoneSignInFields({ s, onPinSignIn }: { s: PhoneSignInState; onPinSignIn: () => void }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (s.step === "code") refs.current[0]?.focus();
  }, [s.step]);
  // After a wrong code the boxes are cleared: put the cursor back in the first one.
  useEffect(() => {
    if (s.step === "code" && s.error && s.otp.every((d) => !d)) refs.current[0]?.focus();
  }, [s.error, s.otp, s.step]);

  const setDigits = (next: string[]) => {
    s.setOtp(next);
    if (next.every((d) => d)) s.verify(next);
  };

  if (s.step === "code") {
    return (
      <section className="p-4 rounded-2xl border border-emerald-200 bg-white space-y-3" aria-labelledby="otp-heading" data-testid="inline-otp">
        <div>
          <p id="otp-heading" className="text-sm font-black text-slate-900">Enter the 6-digit code</p>
          <p className="text-xs text-slate-500 mt-0.5">
            Sent by SMS to +91 {"•".repeat(Math.max(0, s.phone.length - 4))}{s.phone.slice(-4)}{" "}
            <button type="button" onClick={s.changeNumber} className="min-h-11 px-1 font-bold text-emerald-700 underline underline-offset-2">Change</button>
          </p>
        </div>
        <div
          className="flex justify-between gap-2"
          onPaste={(e) => {
            const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
            if (!pasted) return;
            e.preventDefault();
            const next = Array(OTP_LENGTH).fill("");
            pasted.split("").forEach((d, i) => { next[i] = d; });
            setDigits(next);
            refs.current[Math.min(pasted.length, OTP_LENGTH - 1)]?.focus();
          }}
        >
          {s.otp.map((digit, i) => (
            <input
              key={i}
              ref={(el) => { refs.current[i] = el; }}
              type="text"
              inputMode="numeric"
              autoComplete={i === 0 ? "one-time-code" : "off"}
              aria-label={`Digit ${i + 1} of ${OTP_LENGTH}`}
              maxLength={OTP_LENGTH}
              value={digit}
              disabled={s.busy}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "");
                if (!v) { const next = [...s.otp]; next[i] = ""; s.setOtp(next); return; }
                // SMS autofill drops the whole code into one box.
                const next = [...s.otp];
                v.slice(0, OTP_LENGTH - i).split("").forEach((d, k) => { next[i + k] = d; });
                setDigits(next);
                refs.current[Math.min(i + v.length, OTP_LENGTH - 1)]?.focus();
              }}
              onKeyDown={(e) => { if (e.key === "Backspace" && !s.otp[i] && i > 0) refs.current[i - 1]?.focus(); }}
              className={`min-w-0 flex-1 h-12 text-center text-lg font-black rounded-xl border-2 outline-none ${digit ? "border-emerald-500 bg-emerald-50/30" : "border-slate-200 bg-slate-50 focus:border-slate-900 focus:bg-white"}`}
            />
          ))}
        </div>
        {s.error && <p role="alert" className="text-xs font-semibold text-red-600">{s.error}</p>}
        <p className="text-xs text-slate-500">
          {s.countdown > 0 ? (
            <>Didn&apos;t get it? Resend in <span className="tabular-nums">{s.countdown}s</span></>
          ) : (
            <button type="button" onClick={s.resend} disabled={s.busy} className="min-h-11 font-bold text-emerald-700 underline underline-offset-2">Resend code</button>
          )}
        </p>
      </section>
    );
  }

  const showPhoneErr = s.touched && !s.phoneValid;
  const showNameErr = s.touched && s.phoneValid && !s.nameValid;
  return (
    <section className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3" aria-labelledby="details-heading" data-testid="inline-details">
      <div>
        <p id="details-heading" className="text-sm font-black text-slate-900">Your details</p>
        <p className="text-xs text-slate-500 mt-0.5">We text you a code to confirm your number. No password needed.</p>
      </div>
      <div className="space-y-1">
        <label htmlFor="booking-phone" className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">Mobile number</label>
        <div className={`flex items-center h-12 rounded-xl border bg-white ${showPhoneErr ? "border-red-400" : "border-slate-200 focus-within:ring-2 focus-within:ring-emerald-500/40"}`}>
          <span className="pl-3 pr-2 text-base font-bold text-slate-700 border-r border-slate-200">+91</span>
          <input
            id="booking-phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            maxLength={PHONE_LENGTH}
            value={s.phone}
            onChange={(e) => s.setPhone(e.target.value)}
            onBlur={() => s.phone && s.setTouched(true)}
            placeholder="98765 43210"
            aria-invalid={showPhoneErr}
            className="flex-1 min-w-0 h-full px-3 text-base font-semibold text-slate-900 bg-transparent outline-none"
          />
        </div>
        {showPhoneErr && <p className="text-xs font-semibold text-red-600">Enter your 10-digit mobile number.</p>}
      </div>
      <div className="space-y-1">
        <label htmlFor="booking-name" className="text-[10px] font-black uppercase tracking-wider text-slate-500 block">Your name</label>
        <input
          id="booking-name"
          type="text"
          autoComplete="name"
          maxLength={100}
          value={s.name}
          onChange={(e) => s.setName(e.target.value)}
          placeholder="So the host knows who is coming"
          aria-invalid={showNameErr}
          className={`w-full h-12 px-3 rounded-xl border text-base font-medium text-slate-900 bg-white outline-none focus:ring-2 focus:ring-emerald-500/40 ${showNameErr ? "border-red-400" : "border-slate-200"}`}
        />
        {showNameErr && <p className="text-xs font-semibold text-red-600">Enter your name for the host.</p>}
      </div>
      {s.error && <p role="alert" className="text-xs font-semibold text-red-600">{s.error}</p>}
      <p className="text-[11px] text-slate-500 leading-relaxed">
        By continuing you agree to our{" "}
        {/* R3-TAP: py-3.5 on an inline link = 44 px tap box, same line layout. */}
        <Link href="/terms-conditions" className="whitespace-nowrap py-3.5 font-semibold text-slate-700 underline underline-offset-2">Terms</Link> and{" "}
        <Link href="/privacy-policy" className="whitespace-nowrap py-3.5 font-semibold text-slate-700 underline underline-offset-2">Privacy Policy</Link>.
      </p>
      <p className="-mt-2 flex items-center gap-1 text-[11px] text-slate-500">
        Have a PIN?
        <button type="button" onClick={onPinSignIn} className="inline-flex min-h-11 items-center px-1 font-semibold text-emerald-700 underline underline-offset-2" data-testid="booking-pin-signin">Sign in with PIN</button>
      </p>
    </section>
  );
}

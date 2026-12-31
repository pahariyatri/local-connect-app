'use client';

import { rememberAuthPhone, recallAuthPhone, recallAuthName, recallPinTicket, forgetPinTicket } from '@/lib/authPhone';
import { updateUser } from '@/services/userService';
import { useState, useRef, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams, useParams } from 'next/navigation';
import { loginWithPin, setupPin, addPin, signupWithPin, resetPin, forgotPinRequest, checkPhoneExists, requestOtp } from '@/services/authService';
import { AUTH_MODE } from '@/utils/constants';
import { ApiClientError } from '@/lib/apiClient';
import { toAuthUiError } from '@/utils/authErrors';
import { fetchCurrentUser } from '@/services/userService';
import { sessionTracker } from '@/services/sessionService';
import { useAuth } from '@/contexts/AuthContext';
import { PIN_LENGTH, isWeakPin } from '@/utils/validation';
import Button from '../../components/atoms/Button';
import AuthShell from '../components/AuthShell';
import AddPinReverify from '../components/AddPinReverify';
import { getTravelerDictionary, format } from '@/lib/travelerDictionary';
import { postLoginDestination, safeRedirect } from '@/utils/vendorHome';

/**
 * Explicit state machine — the backend's phone/check result (or an OTP-
 * issued ticket, which already proves phone ownership) is the ONLY thing
 * that decides login vs. signup. The URL's `mode` param is a hint for the
 * initial render only; it is corrected via router.replace() once resolved,
 * never trusted for the actual submit behavior.
 *
 * AUTH_MODE='otp' (production default): /auth/phone/check is disabled on the
 * backend (AUTH_DIRECT_PIN_SIGNUP=false), so it is never called. A phone
 * without a ticket can only mean PIN login; new accounts arrive here with an
 * OTP-issued setup ticket (mode=signup&ticket=…).
 */
type FlowState =
  | 'CHECKING_PHONE'
  | 'EXISTING_USER_PIN'
  | 'NEW_USER_PIN'
  | 'RESET_PIN'
  | 'SUBMITTING'
  | 'ERROR';

function PinBoxes({
  value,
  onChange,
  autoFocus,
  autoComplete,
  label,
  focusKey,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  autoFocus?: boolean;
  /** Changes whenever the boxes were cleared after an error: focus goes back to the first box (T5). */
  focusKey?: number;
  autoComplete: 'current-password' | 'new-password';
  label: string;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (autoFocus) refs.current[0]?.focus();
  }, [autoFocus]);
  useEffect(() => {
    if (focusKey) refs.current[0]?.focus();
  }, [focusKey]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>, i: number) => {
    const digit = e.target.value.replace(/\D/g, '').slice(-1);
    const next = [...value];
    next[i] = digit;
    onChange(next);
    if (digit && i < PIN_LENGTH - 1) refs.current[i + 1]?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, i: number) => {
    if (e.key === 'Backspace' && !value[i] && i > 0) refs.current[i - 1]?.focus();
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, PIN_LENGTH);
    if (!pasted) return;
    const next = Array(PIN_LENGTH).fill('');
    pasted.split('').forEach((d, i) => { next[i] = d; });
    onChange(next);
    refs.current[Math.min(pasted.length, PIN_LENGTH - 1)]?.focus();
  };

  return (
    <div className="flex justify-center gap-3 sm:gap-4 my-2" onPaste={handlePaste}>
      {Array.from({ length: PIN_LENGTH }).map((_, i) => (
        <input
          key={i}
          ref={(el) => { refs.current[i] = el; }}
          type="password"
          inputMode="numeric"
          autoComplete={autoComplete}
          aria-label={`${label} digit ${i + 1} of ${PIN_LENGTH}`}
          maxLength={1}
          value={value[i] || ''}
          onChange={(e) => handleChange(e, i)}
          onKeyDown={(e) => handleKeyDown(e, i)}
          // Typing over a filled box replaces its digit (maxLength would otherwise block it).
          onFocus={(e) => e.currentTarget.select()}
          className={`w-[52px] h-[58px] sm:w-16 sm:h-16 text-center text-xl font-black rounded-2xl transition-all outline-none border-2 ${
            value[i]
              ? 'border-emerald-500 bg-emerald-50/30 text-slate-900 shadow-sm'
              : 'border-slate-200 bg-slate-50/70 text-slate-400 focus:bg-white focus:border-slate-900 focus:shadow-sm'
          }`}
          placeholder="•"
        />
      ))}
    </div>
  );
}

const empty = () => Array(PIN_LENGTH).fill('');

/** Mask all but the last 4 digits for display. */
const maskPhone = (p: string) => (p.length > 4 ? '•'.repeat(p.length - 4) + p.slice(-4) : p);

function PinPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, user, authStatus, refreshUser } = useAuth();
  const t = getTravelerDictionary().auth;

  const rawMode = searchParams.get('mode');
  const [phoneNumber] = useState(() => recallAuthPhone(searchParams.get('phone')));
  const ticket = searchParams.get('ticket') || '';
  const redirectTo = searchParams.get('redirectTo');
  const redirectSuffix = redirectTo ? `&redirectTo=${encodeURIComponent(redirectTo)}` : '';
  const isTicketReset = rawMode === 'reset';
  const isTicketSignup = rawMode === 'signup' && !!ticket;
  // SEC-M1/L2: mode=add — a signed-in traveller adds a PIN after an OTP
  // sign-in. The ticket never travels in the URL: it is read from this tab's
  // sessionStorage and only when it was stored for the signed-in user.
  const isLaterPin = rawMode === 'add';
  const [addTicket, setAddTicket] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!isLaterPin || authStatus === 'hydrating') return;
    setAddTicket(user?.id ? recallPinTicket(user.id) : null);
  }, [isLaterPin, authStatus, user?.id]);

  const [flow, setFlow] = useState<FlowState>(() => {
    if (isTicketReset) return 'RESET_PIN';
    if (isTicketSignup || isLaterPin) return 'NEW_USER_PIN';
    if (AUTH_MODE === 'otp') return 'EXISTING_USER_PIN';
    return 'CHECKING_PHONE'; // pin mode: phone/check decides login vs. signup
  });
  const [newPinStep, setNewPinStep] = useState<1 | 2>(1);
  const [pin, setPinDigits] = useState<string[]>(empty());
  const [confirm, setConfirm] = useState<string[]>(empty());
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const submitLockRef = useRef(false);
  // T5: which screen a SUBMITTING state belongs to, so a new account never
  // flashes the returning-user "Welcome back / Enter your PIN" title.
  const [submitFrom, setSubmitFrom] = useState<FlowState | null>(null);
  const [focusKey, setFocusKey] = useState(0);
  /** Clear the boxes and put the cursor in the first one (T5). */
  const resetBoxes = (which: 'pin' | 'confirm' | 'both') => {
    if (which !== 'confirm') setPinDigits(empty());
    if (which !== 'pin') setConfirm(empty());
    setFocusKey((k) => k + 1);
  };

  const clearPinState = () => {
    setPinDigits(empty());
    setConfirm(empty());
    setNewPinStep(1);
  };

  // With no explicit destination: Admin → dashboard, host → Today, travel
  // agent → Requests (utils/vendorHome.ts, UX audit H1). An explicit
  // redirectTo (booking in progress, middleware) wins.
  const destinationFor = (role?: string) => postLoginDestination(role, redirectTo);

  /** findOrCreateVerifiedUser's placeholder sentinel — never a real traveler's actual name. */
  const needsName = (firstName?: string, lastName?: string) => firstName === 'User' && !lastName;

  const completeAuth = async (welcome: string) => {
    const profile = await fetchCurrentUser();
    if (!profile?.id) {
      throw new Error(t.genericError.profileLoadFailed);
    }
    // Merges this browser's anonymous session (and its guest exploration
    // history) into the account — previously only loginAsGuest() did this;
    // the real login/signup/pin-setup paths never did, so guest activity
    // was silently orphaned for the vast majority of real users.
    sessionTracker.linkUser(profile.id);
    login({
      id: profile.id,
      name: profile.name || `${profile.firstName || ''} ${profile.lastName || ''}`.trim() || 'User',
      email: profile.email || '',
      phone: profile.phone || '',
      role: profile.role || 'User',
    });
    clearPinState();
    setSuccess(welcome);
    // New account (or a legacy one that never went through this) still carries
    // the placeholder name — collect a real one before this session ever sees
    // the app, instead of letting "User" reach any screen or notification.
    const destination = destinationFor(profile.role);
    // T3: the name typed on the booking page saves here instead of a separate name screen.
    let missingName = needsName(profile.firstName, profile.lastName);
    const typedName = recallAuthName();
    if (missingName && typedName) {
      const [first, ...rest] = typedName.split(/\s+/);
      try {
        await updateUser(profile.id, { firstName: first.slice(0, 50), lastName: rest.join(' ').slice(0, 50) });
        missingName = false;
      } catch { /* fall back to the name screen */ }
    }
    const goNext = missingName
      ? () => router.replace(`/auth/name?redirectTo=${encodeURIComponent(destination)}`)
      : () => router.replace(destination);
    setTimeout(goNext, 700);
  };

  const failWith = (err: unknown, fallbackFlow: FlowState) => {
    const ui = toAuthUiError(err, t.errors);
    setError(ui.retryAfterSeconds ? `${ui.message} (wait ~${ui.retryAfterSeconds}s)` : ui.message);
    setFlow(fallbackFlow);
    submitLockRef.current = false;
  };

  // ── Phone-check: the single source of truth for login vs. signup ────────
  useEffect(() => {
    if (isTicketReset || isTicketSignup || isLaterPin) return;
    if (AUTH_MODE === 'otp') {
      // Never trust a stale mode=signup hint without a ticket: in OTP mode it is login.
      if (rawMode !== 'login' && phoneNumber) {
        { rememberAuthPhone(phoneNumber); router.replace(`/auth/pin?mode=login${redirectSuffix}`); }
      }
      return;
    }
    if (!phoneNumber) return;
    let cancelled = false;
    (async () => {
      try {
        const exists = await checkPhoneExists(phoneNumber);
        if (cancelled) return;
        const resolvedMode = exists ? 'login' : 'signup';
        setFlow(exists ? 'EXISTING_USER_PIN' : 'NEW_USER_PIN');
        if (rawMode !== resolvedMode) {
          { rememberAuthPhone(phoneNumber); router.replace(`/auth/pin?mode=${resolvedMode}${redirectSuffix}`); }
        }
      } catch (err) {
        if (!cancelled) failWith(err, 'ERROR');
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phoneNumber]);

  const handleLogin = async () => {
    if (submitLockRef.current) return;
    const pinStr = pin.join('');
    if (pinStr.length < PIN_LENGTH) { setError(format(t.pinLogin.errorIncomplete, { length: PIN_LENGTH })); return; }
    submitLockRef.current = true;
    setSubmitFrom('EXISTING_USER_PIN');
    setFlow('SUBMITTING');
    setError(null);
    try {
      await loginWithPin(phoneNumber, pinStr);
      await completeAuth(t.pinLogin.successWelcomeBack);
    } catch (err) {
      resetBoxes('pin');
      failWith(err, 'EXISTING_USER_PIN');
    }
  };

  const handleStep1Continue = () => {
    const pinStr = pin.join('');
    if (pinStr.length < PIN_LENGTH) {
      setError(format(t.pinSetup.errorIncomplete, { length: PIN_LENGTH }));
      return;
    }
    if (isWeakPin(pinStr)) {
      setError(t.pinSetup.errorTooSimple);
      // T5: clear the rejected digits and start again from the first box.
      resetBoxes('pin');
      return;
    }
    setError(null);
    setNewPinStep(2);
    setConfirm(empty());
  };

  const validateNewPin = (): string | null => {
    const pinStr = pin.join('');
    const confirmStr = confirm.join('');
    if (pinStr.length < PIN_LENGTH || confirmStr.length < PIN_LENGTH) return format(t.pinSetup.errorIncompleteConfirm, { length: PIN_LENGTH });
    if (pinStr !== confirmStr) return t.pinSetup.errorMismatch;
    if (isWeakPin(pinStr)) return t.pinSetup.errorTooSimple;
    return null;
  };

  const handleSignup = async () => {
    if (submitLockRef.current) return;
    const validationError = validateNewPin();
    if (validationError) {
      setError(validationError);
      if (pin.join('') !== confirm.join('')) {
        resetBoxes('confirm');
      }
      return;
    }
    submitLockRef.current = true;
    setSubmitFrom('NEW_USER_PIN');
    setFlow('SUBMITTING');
    setError(null);
    const pinStr = pin.join('');
    const confirmStr = confirm.join('');
    try {
      if (isLaterPin) {
        if (!addTicket) throw new Error('This offer has expired. Open it again to get a new code.');
        await addPin(addTicket, pinStr, confirmStr);
        forgetPinTicket();
        void refreshUser(); // R4-PIN: hasPin → true, the offer disappears
        clearPinState();
        setSuccess('PIN saved. Use it to sign in next time.');
        setTimeout(() => router.replace(safeRedirect(redirectTo)), 700);
        return;
      } else if (ticket) {
        await setupPin(ticket, pinStr, confirmStr);
      } else {
        await signupWithPin(phoneNumber, pinStr, confirmStr);
      }
      await completeAuth(/\/book\//.test(safeRedirect(redirectTo)) ? 'Account created. Returning to your booking…' : t.pinSetup.successAccountCreated);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'AUTH_USER_EXISTS') {
        clearPinState();
        setFlow('EXISTING_USER_PIN');
        setError(t.errors.AUTH_USER_EXISTS);
        submitLockRef.current = false;
        if (rawMode !== 'login') {
          { rememberAuthPhone(phoneNumber); router.replace(`/auth/pin?mode=login${redirectSuffix}`); }
        }
        return;
      }
      clearPinState();
      setFocusKey((k) => k + 1);
      failWith(err, 'NEW_USER_PIN');
    }
  };

  const handleResetPin = async () => {
    if (submitLockRef.current) return;
    const validationError = validateNewPin();
    if (validationError) { setError(validationError); resetBoxes(pin.join('') !== confirm.join('') ? 'confirm' : 'both'); return; }
    submitLockRef.current = true;
    setSubmitFrom('RESET_PIN');
    setFlow('SUBMITTING');
    setError(null);
    try {
      await resetPin(ticket, pin.join(''), confirm.join(''));
      clearPinState();
      setSuccess(t.pinSetup.successPinReset);
      setTimeout(() => router.replace(`/auth/login`), 900);
    } catch (err) {
      failWith(err, 'RESET_PIN');
    }
  };

  const handleForgotPin = async () => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setError(null);
    try {
      const challenge = await forgotPinRequest(phoneNumber);
      { rememberAuthPhone(phoneNumber); router.push(`/auth/verify-otp?purpose=forgot&challengeId=${encodeURIComponent(challenge.challengeId)}&resendAfter=${challenge.resendAfterSeconds}${redirectSuffix}`); }
    } catch (err) {
      const ui = toAuthUiError(err, t.errors);
      setError(ui.message);
      submitLockRef.current = false;
    }
  };

  /** OTP mode: no account for this number yet → verify the phone, then set a PIN. */
  const handleStartSignup = async () => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setError(null);
    try {
      const challenge = await requestOtp(phoneNumber);
      { rememberAuthPhone(phoneNumber); router.push(`/auth/verify-otp?purpose=registration&challengeId=${encodeURIComponent(challenge.challengeId)}&resendAfter=${challenge.resendAfterSeconds}${redirectSuffix}`); }
    } catch (err) {
      const ui = toAuthUiError(err, t.errors);
      setError(ui.message);
      submitLockRef.current = false;
    }
  };

  const changeNumber = () => router.push(`/auth/login`);

  const submit = useCallback(() => {
    if (flow === 'EXISTING_USER_PIN') return handleLogin();
    if (flow === 'NEW_USER_PIN') {
      if (newPinStep === 1) return handleStep1Continue();
      return handleSignup();
    }
    if (flow === 'RESET_PIN') {
      if (newPinStep === 1) return handleStep1Continue();
      return handleResetPin();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flow, newPinStep, pin, confirm, phoneNumber, ticket, addTicket]);

  // R4-PIN: after the 30-min window a signed-in, PIN-less traveller confirms
  // with a fresh SMS code first, then sets the PIN as usual.
  if (isLaterPin && addTicket === null && user?.id && user.hasPin !== true) {
    return (
      <AddPinReverify
        userId={user.id}
        phone={user.phone}
        onTicket={(t) => setAddTicket(t)}
        onCancel={() => router.replace(safeRedirect(redirectTo))}
      />
    );
  }

  // Signed out (or the account already has a PIN): nothing to add here.
  if (isLaterPin && addTicket === null) {
    return (
      <AuthShell title="This offer has expired" subtitle="You can set a PIN the next time you sign in with a code.">
        <Button onClick={() => router.replace(safeRedirect(redirectTo))} className="w-full h-12 rounded-xl bg-slate-900 hover:bg-black text-white text-sm font-semibold transition-colors">
          Back
        </Button>
      </AuthShell>
    );
  }

  // Guard: login/signup need a phone; reset needs a ticket; signup needs a
  // ticket (OTP-verified) OR a phone (direct phone-check path).
  if (
    (isTicketReset && !ticket) ||
    (!isTicketReset && !isTicketSignup && !isLaterPin && !phoneNumber) ||
    (isTicketSignup && !ticket)
  ) {
    return (
      <AuthShell title={t.sessionExpired.title} subtitle={t.sessionExpired.subtitle}>
        <Button onClick={() => router.push(`/auth/login`)} className="w-full h-12 rounded-xl bg-slate-900 hover:bg-black text-white text-sm font-semibold transition-colors">
          {t.sessionExpired.backButton}
        </Button>
      </AuthShell>
    );
  }

  // Loading state while phone/check resolves
  if (flow === 'CHECKING_PHONE') {
    return (
      <AuthShell title={t.checkingPhone.title} subtitle={t.checkingPhone.subtitle}>
        <div className="flex justify-center py-6">
          <div className="w-8 h-8 border-2 border-slate-200 border-t-slate-900 rounded-full animate-spin" />
        </div>
      </AuthShell>
    );
  }

  if (flow === 'ERROR') {
    return (
      <AuthShell title={t.genericError.title} subtitle={error || t.genericError.subtitle}>
        <Button onClick={() => router.push(`/auth/login`)} className="w-full h-12 rounded-xl bg-slate-900 hover:bg-black text-white text-sm font-semibold transition-colors">
          {t.genericError.backButton}
        </Button>
      </AuthShell>
    );
  }

  const busy = flow === 'SUBMITTING';
  const shownFlow = busy && submitFrom ? submitFrom : flow;
  const isNewPinFlow = shownFlow === 'NEW_USER_PIN' || shownFlow === 'RESET_PIN';

  // Dynamic titles and subtitles based on step
  let pageEyebrow = t.pinLogin.eyebrow;
  let pageTitle: React.ReactNode = <>{t.pinLogin.titlePrefix} <span className="text-emerald-500">{t.pinLogin.titleHighlight}</span></>;
  let pageSubtitle = phoneNumber ? format(t.pinLogin.subtitle, { maskedPhone: maskPhone(phoneNumber) }) : '';

  if (isNewPinFlow) {
    if (newPinStep === 1) {
      pageEyebrow = shownFlow === 'RESET_PIN' ? t.pinSetup.resetLabel : isLaterPin ? 'Optional' : format(t.pinSetup.stepOfLabel, { current: 1, total: 2 });
      pageTitle = <>{t.pinSetup.titlePrefix} <span className="text-emerald-500">{t.pinSetup.titleHighlight}</span></>;
      pageSubtitle = isLaterPin ? 'Sign in faster next time with a 4-digit PIN instead of a code.' : t.pinSetup.subtitle;
    } else {
      pageEyebrow = shownFlow === 'RESET_PIN' ? t.pinSetup.resetLabel : isLaterPin ? 'Optional' : format(t.pinSetup.stepOfLabel, { current: 2, total: 2 });
      pageTitle = <>{t.pinSetup.confirmTitlePrefix} <span className="text-emerald-500">{t.pinSetup.confirmTitleHighlight}</span></>;
      pageSubtitle = t.pinSetup.confirmSubtitle;
    }
  }

  // T5: once done, the screen says only that — no PIN boxes, no "Enter your PIN" title.
  if (success) {
    pageEyebrow = '';
    pageTitle = success;
    pageSubtitle = '';
  }

  const handleBack = () => {
    if (isNewPinFlow && newPinStep === 2) {
      setNewPinStep(1);
      setError(null);
    } else if (isLaterPin) {
      router.replace(safeRedirect(redirectTo));
    } else {
      router.push(`/auth/login`);
    }
  };

  const isStep1Filled = pin.join('').length === PIN_LENGTH;
  const isStep2Filled = confirm.join('').length === PIN_LENGTH;
  const canProceed = isNewPinFlow
    ? newPinStep === 1
      ? isStep1Filled
      : isStep2Filled
    : isStep1Filled;

  return (
    <AuthShell
      eyebrow={pageEyebrow}
      title={pageTitle}
      subtitle={pageSubtitle}
      onBack={handleBack}
    >
      <div className="space-y-6">
        {error && (
          <p role="alert" className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-xl py-2.5 px-3 text-center font-semibold">
            {error}
          </p>
        )}

        {success ? null : isNewPinFlow ? (
          <div>
            {newPinStep === 1 ? (
              <PinBoxes
                key="step1-pin"
                value={pin}
                onChange={setPinDigits}
                focusKey={focusKey}
                autoFocus
                autoComplete="new-password"
                label="Set PIN"
              />
            ) : (
              <PinBoxes
                key="step2-confirm"
                value={confirm}
                onChange={setConfirm}
                focusKey={focusKey}
                autoFocus
                autoComplete="new-password"
                label="Confirm PIN"
              />
            )}
          </div>
        ) : (
          <PinBoxes
            key="login-pin"
            value={pin}
            onChange={setPinDigits}
            focusKey={focusKey}
            autoFocus
            autoComplete="current-password"
            label="PIN"
          />
        )}

        {!success && (
        <div className="space-y-4">
          <Button
            onClick={submit}
            disabled={!canProceed || busy}
            isLoading={busy}
            className="w-full h-13 sm:h-14 rounded-2xl bg-slate-900 hover:bg-black text-white text-xs sm:text-sm font-black uppercase tracking-[0.15em] shadow-xl transition-all flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.98]"
          >
            {isNewPinFlow
              ? newPinStep === 1
                ? t.pinSetup.continueButton
                : shownFlow === 'RESET_PIN'
                ? t.pinSetup.saveNewPinButton
                : isLaterPin
                ? 'Save PIN'
                : t.pinSetup.createAccountButton
              : t.pinLogin.signInButton}
          </Button>

          {flow === 'EXISTING_USER_PIN' && (
            <div className="text-center pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={handleForgotPin}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors disabled:opacity-50"
              >
                {t.pinLogin.forgotPinPrefix} <span className="text-emerald-700 underline underline-offset-2">{t.pinLogin.forgotPinLink}</span>
              </button>
            </div>
          )}

          {flow === 'EXISTING_USER_PIN' && AUTH_MODE === 'otp' && (
            <div className="text-center">
              <button
                type="button"
                disabled={busy}
                onClick={handleStartSignup}
                data-testid="pin-create-account"
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors disabled:opacity-50"
              >
                {t.pinLogin.noAccountPrefix} <span className="text-emerald-700 underline underline-offset-2">{t.pinLogin.noAccountLink}</span>
              </button>
            </div>
          )}

          {(!isNewPinFlow || newPinStep === 1) && !isLaterPin && (
            <div className="text-center">
              <button
                type="button"
                disabled={busy}
                onClick={changeNumber}
                className="text-xs text-slate-400 hover:text-slate-700 transition-colors disabled:opacity-50 font-medium"
              >
                {t.pinSetup.changeNumberPrefix} <span className="underline underline-offset-2">{t.pinSetup.changeNumberLink}</span>
              </button>
            </div>
          )}
        </div>
        )}
      </div>
    </AuthShell>
  );
}

// useSearchParams() needs a Suspense boundary so the rest of the page can be
// statically prerendered (faster first paint on slow mobile connections).
export default function PinPage() {
  return (
    <Suspense fallback={null}>
      <PinPageContent />
    </Suspense>
  );
}

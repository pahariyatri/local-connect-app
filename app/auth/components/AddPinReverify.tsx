"use client";

import { useState } from "react";
import Button from "../../components/atoms/Button";
import AuthShell from "./AuthShell";
import { requestAddPinCode, verifyAddPinCode } from "@/services/authService";
import { maskedPhone, rememberPinTicket } from "@/lib/authPhone";
import { toAuthUiError } from "@/utils/authErrors";

/**
 * R4-PIN: the 30-minute add-PIN window has passed. Setting a PIN is a
 * credential change, so we first confirm it's still you with a fresh SMS code
 * (sent to the account's own phone), then continue to the PIN boxes.
 */
export default function AddPinReverify({
  userId,
  phone,
  onTicket,
  onCancel,
}: {
  userId: string;
  phone?: string | null;
  onTicket: (ticket: string) => void;
  onCancel: () => void;
}) {
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await requestAddPinCode();
      setChallengeId(r.challengeId);
    } catch (e) {
      setError(toAuthUiError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (!challengeId || !/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { addPinTicket } = await verifyAddPinCode(challengeId, code);
      rememberPinTicket(addPinTicket, userId);
      onTicket(addPinTicket);
    } catch (e) {
      setError(toAuthUiError(e).message);
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="First, confirm it's you"
      subtitle={challengeId ? `Enter the code we sent to ${maskedPhone(phone)}.` : `To set a PIN we text a code to ${maskedPhone(phone)}. Optional.`}
    >
      <div className="space-y-3" data-testid="pin-reverify">
        {challengeId && (
          <input
            id="pin-reverify-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            aria-label="6-digit code"
            className="w-full h-12 rounded-xl border border-slate-300 bg-white px-4 text-center text-lg tracking-[0.4em] text-slate-900"
          />
        )}
        {error && <p role="alert" className="text-xs font-semibold text-red-600">{error}</p>}
        <Button
          onClick={challengeId ? verify : send}
          disabled={busy}
          className="w-full h-12 rounded-xl bg-slate-900 hover:bg-black text-white text-sm font-semibold transition-colors"
        >
          {busy ? "Please wait…" : challengeId ? "Continue" : "Send code"}
        </Button>
        <button type="button" onClick={onCancel} className="w-full min-h-11 text-sm font-semibold text-slate-600 underline underline-offset-2">
          Not now
        </button>
      </div>
    </AuthShell>
  );
}

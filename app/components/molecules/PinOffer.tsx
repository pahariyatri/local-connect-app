"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { dismissPinOffer, shouldOfferPin } from "@/lib/authPhone";

/**
 * T3 / R4-PIN: optional "Set a 4-digit PIN" for a traveller signed in by code
 * without a PIN. Within 30 min of that sign-in the PIN page uses the stored
 * ticket; later it first asks for a fresh SMS code. Never in the URL.
 */
export default function PinOffer({ returnTo, className = "" }: { returnTo: string; className?: string }) {
  const { user } = useAuth();
  const [show, setShow] = useState(false);
  useEffect(() => {
    setShow(shouldOfferPin(user));
  }, [user]);
  if (!show) return null;
  return (
    <div data-testid="offer-pin-card" className={`flex items-start gap-2 p-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 text-sm ${className}`}>
      <Link href={`/auth/pin?mode=add&redirectTo=${encodeURIComponent(returnTo)}`} data-testid="offer-pin" className="min-w-0 flex-1 min-h-11">
        <span className="font-semibold text-slate-900 block">Sign in faster next time</span>
        <span className="text-slate-600">Set a 4-digit PIN instead of waiting for a code. Optional. →</span>
      </Link>
      <button
        type="button"
        onClick={() => { dismissPinOffer(user?.id); setShow(false); }}
        className="shrink-0 min-h-11 px-2 text-xs font-semibold text-slate-500 underline underline-offset-2"
        data-testid="offer-pin-dismiss"
      >
        Not now
      </button>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/contexts/AuthContext";
import { recallPinTicket } from "@/lib/authPhone";

/**
 * T3 / R2-T3: "Set a 4-digit PIN" after a sign-in by code. Shown only while
 * the add-a-PIN ticket stored for THIS signed-in user is still valid (the
 * server also checks the user and the session). The ticket never goes in the URL.
 */
export default function PinOffer({ returnTo, className = "" }: { returnTo: string; className?: string }) {
  const { user } = useAuth();
  const [show, setShow] = useState(false);
  useEffect(() => {
    setShow(!!(user?.id && recallPinTicket(user.id)));
  }, [user?.id]);
  if (!show) return null;
  return (
    <Link
      href={`/auth/pin?mode=add&redirectTo=${encodeURIComponent(returnTo)}`}
      data-testid="offer-pin"
      className={`block p-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 text-sm ${className}`}
    >
      <span className="font-semibold text-slate-900 block">Sign in faster next time</span>
      <span className="text-slate-600">Set a 4-digit PIN instead of waiting for a code. Optional. →</span>
    </Link>
  );
}

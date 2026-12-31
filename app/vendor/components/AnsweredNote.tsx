"use client";

import React from "react";
import Link from "next/link";

/**
 * Stays on screen after a host answers a request (UX audit H6), so the next
 * step ("waiting for the traveller to pay the fee") is not a 4-second toast.
 */
export default function AnsweredNote({ bookingId, text }: { bookingId: number | null; text: string }) {
  return (
    <div role="status" data-testid="answered-note" className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
      <p className="text-sm font-semibold text-emerald-900">{text}</p>
      {bookingId != null && (
        <Link href={`/vendor/bookings/${bookingId}`} className="-ml-2 mt-1 inline-flex min-h-11 items-center px-2 text-xs font-semibold text-emerald-800 underline underline-offset-2">
          View booking #{bookingId}
        </Link>
      )}
    </div>
  );
}

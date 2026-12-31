"use client";

import React from "react";
import Link from "next/link";
import { HOST_STATUS_BADGE, HOST_STATUS_LABEL, feePaid, formatInr, hostItemStatus, itemHeading } from "@/utils/vendorStage";
import { guestCountLabel } from "@/utils/price";
import { partnerSourceLabel } from "@/utils/partnerBooking";
import { formatDateRange } from "@/utils/date";

/**
 * One booking-item request waiting for this vendor's answer. Shared by
 * /vendor/bookings (Requests tab) and /vendor/today so both stay identical.
 */
export default function PendingRequestCard({
  item,
  busy,
  onRespond,
}: {
  item: any;
  busy: boolean;
  onRespond: (itemId: number, decision: "accept" | "reject") => void;
}) {
  const guestName = [item.booking?.user?.firstName, item.booking?.user?.lastName].filter(Boolean).join(" ") || "Guest";
  const count = Number(item.booking?.guestCount ?? 0);
  // One host-side status (NEW-6): the same words as the booking's card and detail.
  const status = hostItemStatus(item);
  const isPartner = item.booking?.source === "PARTNER";
  return (
    <div className="premium-card p-5 bg-white" data-testid="vendor-request" data-booking-id={item.booking?.id}>
      <div className="flex items-center justify-between gap-2 mb-1">
        <p className="text-xs font-semibold text-emerald-600" data-testid="vendor-request-heading">{itemHeading(item.booking?.id, item.booking?.source, item.day)}</p>
        <span data-testid="vendor-request-status" className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${HOST_STATUS_BADGE[status]}`}>
          {HOST_STATUS_LABEL[status]}
        </span>
      </div>
      <h3 className="text-base font-bold text-slate-900">{item.service?.name || "Service"}</h3>
      <p className="text-xs text-slate-400 font-medium mt-1">
        {partnerSourceLabel(item.booking) ?? guestName} · {guestCountLabel(item.service, count, item.quantity)} · <span data-testid="vendor-request-dates">{formatDateRange(item.booking?.travelDate, item.booking?.metadata?.endDate)}</span>
      </p>
      {/* Payment-first: say plainly whether the reservation fee is in. A partner request has no fee. */}
      <p className="text-xs text-slate-500 mt-1" data-testid="vendor-request-fee">
        {isPartner ? "Partner request · no reservation fee" : feePaid(item.booking?.status) ? "Reservation fee paid" : "Reservation fee not paid yet"}
      </p>
      <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-50">
        <div className="flex flex-col">
          <span className="text-lg font-bold text-emerald-600">{formatInr(item.subtotal ?? item.vendorPrice)}</span>
          <Link href={`/vendor/bookings/${item.booking?.id}`} className="-ml-2 inline-flex min-h-11 items-center px-2 text-xs font-semibold text-slate-600 underline underline-offset-2">View details</Link>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => onRespond(item.id, "reject")}
            disabled={busy}
            className="min-h-[44px] px-4 rounded-xl bg-slate-50 text-slate-600 text-xs font-semibold disabled:opacity-50"
          >
            Decline
          </button>
          <button
            onClick={() => onRespond(item.id, "accept")}
            disabled={busy}
            className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            {busy ? "..." : "Accept"}
          </button>
        </div>
      </div>
    </div>
  );
}

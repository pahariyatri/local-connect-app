import React from "react";
import { formatINRWithSymbol, priceSplit } from "@/utils/price";

/**
 * T2: the one way a booking's money is shown to a traveller — a single
 * Total, then what is paid now (the reservation fee, online) and what is
 * paid to the host. Used on the booking page, checkout and booking detail
 * so the three screens can never disagree. Never shows a fee rate.
 */
export default function PriceSplit({
  serviceTotal,
  fee,
  breakdown,
  hostLabel = "Pay the host",
  nowLabel = "Pay now (reservation fee)",
  feePaid = false,
  note,
  className = "",
  testId = "price-split",
}: {
  /** Amount for the service itself (paid to the host). */
  serviceTotal: number | string | null | undefined;
  /** Reservation fee from the server (quote or booking). null = not known yet. */
  fee: number | string | null | undefined;
  /** "₹1,501 × 2 guests × 2 nights" — how the service amount was made. */
  breakdown?: string;
  hostLabel?: string;
  nowLabel?: string;
  /** Fee already paid: the "now" row reads as paid. */
  feePaid?: boolean;
  note?: React.ReactNode;
  className?: string;
  testId?: string;
}) {
  const split = priceSplit(serviceTotal, fee);
  return (
    <section
      aria-label="Price"
      data-testid={testId}
      className={`rounded-2xl border border-slate-200 bg-white p-4 text-sm ${className}`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-black text-slate-900">Total</span>
        <span className="text-lg font-black text-slate-900" data-testid={`${testId}-total`}>
          {formatINRWithSymbol(split ? split.total : serviceTotal)}
        </span>
      </div>
      {breakdown && <p className="mt-0.5 text-xs text-slate-500" data-testid={`${testId}-breakdown`}>{breakdown}</p>}
      {split && (
        <dl className="mt-3 space-y-1.5 border-t border-slate-100 pt-3">
          <div className="flex justify-between gap-3">
            <dt className={feePaid ? "text-slate-600" : "font-semibold text-slate-800"}>{feePaid ? "Paid online (reservation fee)" : nowLabel}</dt>
            <dd className={feePaid ? "text-emerald-700 font-semibold" : "font-semibold text-slate-900"} data-testid={`${testId}-now`}>
              {formatINRWithSymbol(split.payNow)}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-slate-600">{hostLabel}</dt>
            <dd className="text-slate-700" data-testid={`${testId}-host`}>{formatINRWithSymbol(split.payHost)}</dd>
          </div>
        </dl>
      )}
      {note && <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{note}</p>}
    </section>
  );
}

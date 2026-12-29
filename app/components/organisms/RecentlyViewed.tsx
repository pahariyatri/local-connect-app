"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import LocalImage from "../atoms/Image";
import { getRecentViews, type RecentView } from "@/lib/recentlyViewed";

const TYPE_LABEL: Record<RecentView["type"], string> = {
  service: "Listing",
  vendor: "Local partner",
  destination: "Place",
  package: "Trip",
};

/**
 * "Pick up where you left off": the last few stays, partners and places this
 * browser opened. Reads the client-only recent-views list (lib/recentlyViewed),
 * so it works signed in or not and never calls the API. Renders nothing until
 * there is history, so first-time visitors see no empty box.
 */
export default function RecentlyViewed({ limit = 8, className = "" }: { limit?: number; className?: string }) {
  const [items, setItems] = useState<RecentView[]>([]);

  useEffect(() => {
    setItems(getRecentViews().slice(0, limit));
  }, [limit]);

  if (items.length === 0) return null;

  return (
    <section aria-labelledby="recently-viewed-title" className={className} data-testid="recently-viewed">
      <div className="flex items-baseline justify-between gap-4 mb-3">
        <h2 id="recently-viewed-title" className="!text-lg sm:!text-xl font-bold text-slate-900">
          Recently viewed
        </h2>
        <span className="text-xs text-slate-500">On this device</span>
      </div>
      <ul className="flex gap-3 overflow-x-auto snap-x snap-mandatory pb-1 -mx-1 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:grid sm:grid-cols-3 sm:overflow-visible sm:mx-0 sm:px-0 lg:grid-cols-4">
        {items.map((v) => (
          <li key={`${v.type}-${v.id}`} className="snap-start shrink-0 w-[44%] min-w-[150px] sm:w-auto sm:min-w-0">
            <Link
              href={v.href}
              className="group block rounded-2xl border border-slate-200 bg-white overflow-hidden hover:border-emerald-300 hover:shadow-sm transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              <div className="aspect-[16/10] bg-emerald-50 overflow-hidden">
                <LocalImage src={v.image || ""} alt="" className="h-full w-full object-cover group-hover:scale-[1.03] transition-transform" />
              </div>
              <div className="p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-700">{TYPE_LABEL[v.type] ?? "Viewed"}</p>
                <p className="text-sm font-semibold text-slate-900 leading-snug line-clamp-2">{v.title}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

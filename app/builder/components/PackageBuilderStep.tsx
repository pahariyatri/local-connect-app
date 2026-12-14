"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import Typography from "../../components/atoms/Typography";
import DayItinerary from "../../results/components/DayItinerary";
import DiscoveryDrawer from "../../components/molecules/DiscoveryDrawer";
import { TripStop } from "@/types/tripBuilder";
import { Vendor } from "../../results/components/VendorSelectionCard";
import { discoverServices, buildDiscoveryParams, mapServicesToVendors, EMPTY_VENDORS } from "@/services/vendorService";
import { createPackage } from "@/services/packageService";
import { toTitleCase } from "@/utils/text";
import { sessionTracker } from "@/services/sessionService";
import { trackTravellerRequestSubmit } from "@/lib/analytics";
import { addRecentView } from "@/lib/recentlyViewed";
import { tripShape, dayNeedsStay } from "@/lib/tripDates";
import { PLAN_KEY } from "@/services/serviceRequestService";

interface PackageBuilderStepProps {
  origin: string;
  destinations: string[];
  startDate: string | null;
  endDate: string | null;
  guestCount: number;
  servicePreferences: string[];
  dict: any;
  routeStops?: string[];
  tripStops?: TripStop[];
  stopServicesByDay?: Record<number, string[]>;
  onCreatingChange?: (creating: boolean) => void;
  onStep5Footer?: (data: { totalPrice: number; onCreatePackage: () => Promise<void> }) => void;
  // Lifted to the parent (like every other step's state) so vendor picks
  // survive navigating back to an earlier step and forward again — this
  // component used to own `selections` locally and lost it on remount.
  selections: Record<number, Record<string, string | null>>;
  onSelectionsChange: (next: Record<number, Record<string, string | null>>) => void;
}

export default function PackageBuilderStep({
  origin,
  destinations,
  startDate,
  endDate,
  guestCount,
  servicePreferences,
  dict,
  routeStops,
  tripStops,
  stopServicesByDay,
  onCreatingChange,
  onStep5Footer,
  selections,
  onSelectionsChange,
}: PackageBuilderStepProps) {
  const router = useRouter();
  const [liveVendors, setLiveVendors] = useState<Record<string, Vendor[]>>(EMPTY_VENDORS);
  const [discoveryState, setDiscoveryState] = useState<{ isOpen: boolean; category: string; day: number }>({ isOpen: false, category: "", day: 0 });
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  // Synchronous guard: `isGenerating` in the parent (driven by onCreatingChange)
  // only takes effect on the NEXT render, so a fast double-click before that
  // render can double-fire createPackage. A ref updates immediately.
  const isCreatingRef = useRef(false);

  // Dec 4–6 = 3 itinerary days but only 2 nights: a stay is needed on every
  // day except the departure day (lib/tripDates.ts). Counting a stay per day
  // used to price one extra night versus booking the same stay directly.
  const trip = useMemo(() => tripShape(startDate, endDate), [startDate, endDate]);
  const itineraryDays = trip.days;

  // Discover across the WHOLE route: destinations plus every chosen stop, so
  // travellers see services along the corridor, not only at the final cities.
  const discoveryDestinations = useMemo(() => {
    const seen = new Set<string>();
    const merged: string[] = [];
    [...(destinations || []), ...(routeStops || [])].forEach((d) => {
      const key = d?.trim().toLowerCase();
      if (key && !seen.has(key)) {
        seen.add(key);
        merged.push(d);
      }
    });
    return merged;
  }, [destinations, routeStops]);

  useEffect(() => {
    const params = buildDiscoveryParams({
      destinations: discoveryDestinations,
      servicePreferences: servicePreferences || [],
      guestCount: guestCount ?? 2,
      startDate: startDate ?? undefined,
      endDate: endDate ?? undefined,
    });
    let cancelled = false;
    setLoading(true);
    discoverServices(params)
      .then((response: any) => {
        if (cancelled) return;
        const services = response?.data ?? response?.services ?? [];
        if (services.length > 0) setLiveVendors(mapServicesToVendors(services));
      })
      .catch((err) => {
        // Already handled below (vendors stay empty, UI shows "no options nearby").
        if (!cancelled) console.warn("Discover unavailable:", (err as Error)?.message || err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [discoveryDestinations.join(","), guestCount, servicePreferences?.join(","), startDate, endDate]);

  const wantsStay = !servicePreferences?.length || servicePreferences.includes("stay");
  const wantsTaxi = !servicePreferences?.length || servicePreferences.includes("travel");
  const wantsAdventure = !servicePreferences?.length || servicePreferences.includes("activity");
  const wantsMeals = !servicePreferences?.length || servicePreferences.includes("food");

  // A category shows for a given day when the interest is enabled globally AND,
  // if the user tuned this day in the "next stop" step, that day still includes it.
  const dayWants = useCallback(
    (day: number, category: string, globalWant: boolean) => {
      if (!globalWant) return false;
      if (category === "Stay" && !dayNeedsStay(day, trip)) return false;
      const dayCats = stopServicesByDay?.[day];
      if (dayCats) return dayCats.includes(category);
      return true;
    },
    [stopServicesByDay, trip]
  );

  // Which town a given day is actually in: the stop(s) picked for that day in
  // the route step, or — for a single-destination trip with no stops tuned —
  // the destination itself. Days with no resolvable town (multi-destination
  // trips with untuned days) fall back to the nearest-overall pick below,
  // same graceful-degradation the backend's own discovery endpoint uses.
  const townForDay = useCallback(
    (day: number): string | undefined => {
      const stopName = (tripStops || []).find((s) => s.day === `day-${day}`)?.name;
      if (stopName) return stopName;
      return destinations?.length === 1 ? destinations[0] : undefined;
    },
    [tripStops, destinations]
  );

  // Prefer a vendor whose service address matches this day's town — without
  // this, every day defaulted to the exact same "first" vendor overall,
  // showing e.g. a Manali-titled stay on a day actually spent in Kasol.
  const pickForDay = useCallback(
    (day: number, options: Vendor[]): string | null => {
      const town = townForDay(day)?.trim().toLowerCase();
      if (town) {
        const match = options.find((v) => v.city?.trim().toLowerCase() === town);
        if (match) return match.id;
      }
      return options[0]?.id ?? null;
    },
    [townForDay]
  );

  useEffect(() => {
    const prev = selections;
    const next: Record<number, Record<string, string | null>> = {};
    itineraryDays.forEach((day) => {
      next[day] = {
        Stay: dayWants(day, "Stay", wantsStay) ? (prev[day]?.Stay ?? pickForDay(day, liveVendors.Stay || [])) : null,
        Taxi: dayWants(day, "Taxi", wantsTaxi) ? (prev[day]?.Taxi ?? pickForDay(day, liveVendors.Taxi || [])) : null,
        Adventure: dayWants(day, "Adventure", wantsAdventure) ? (prev[day]?.Adventure ?? pickForDay(day, liveVendors.Adventure || [])) : null,
        Meals: dayWants(day, "Meals", wantsMeals) ? (prev[day]?.Meals ?? pickForDay(day, liveVendors.Meals || [])) : null,
      };
    });
    onSelectionsChange(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itineraryDays, wantsStay, wantsTaxi, wantsAdventure, wantsMeals, liveVendors, dayWants, pickForDay]);

  const handleVendorChange = (day: number, category: string, vendorId: string) => {
    onSelectionsChange({
      ...selections,
      [day]: { ...selections[day], [category]: vendorId },
    });
  };

  const handleRemove = (day: number, category: string) => {
    onSelectionsChange({
      ...selections,
      [day]: { ...selections[day], [category]: null },
    });
    setDiscoveryState({ isOpen: true, category, day });
  };


  const handleDiscoverySelect = (vendorId: string) => {
    handleVendorChange(discoveryState.day, discoveryState.category, vendorId);
    setDiscoveryState((s) => ({ ...s, isOpen: false }));
  };

  const totalPrice = useMemo(() => {
    let t = 0;
    Object.keys(selections).forEach((dayKey) => {
      const day = parseInt(dayKey);
      Object.keys(selections[day] || {}).forEach((cat) => {
        const vid = selections[day][cat];
        if (vid) {
          const list = liveVendors[cat] || [];
          const v = list.find((x) => x.id === vid);
          if (v) t += v.price;
        }
      });
    });
    return t;
  }, [selections, liveVendors]);

  const buildSelectedServicesForApi = (): Record<string, Record<string, number | null>> => {
    const out: Record<string, Record<string, number | null>> = {};
    itineraryDays.forEach((day) => {
      const daySel = selections[day];
      if (!daySel) return;
      out[String(day)] = {};
      ["Stay", "Taxi", "Adventure", "Meals"].forEach((cat) => {
        const vid = daySel[cat];
        out[String(day)][cat] = vid ? parseInt(vid, 10) : null;
      });
    });
    return out;
  };

  const handleCreatePackage = useCallback(async () => {
    if (isCreatingRef.current) return;
    isCreatingRef.current = true;
    setCreating(true);
    onCreatingChange?.(true);
    try {
      const selectedServices = buildSelectedServicesForApi();
      const sessionId = await sessionTracker.getSessionId();
      const pkg = await createPackage({
        origin,
        destinations,
        startDate: startDate || "",
        endDate: endDate || "",
        guestCount,
        servicePreferences: servicePreferences || [],
        selectedServices,
        totalPrice,
        sessionId: sessionId?.startsWith?.("local-") ? undefined : sessionId,
      });
      const id = (pkg as any)?.id;
      if (id) {
        // The only real "a trip was built" signal in the whole funnel — until
        // now nothing fired here, so every admin/campaign/referral report
        // that counts trip builds always read zero regardless of real
        // activity. `destination` (singular, first stop) is what the
        // by-city demand aggregation in getSupplyDemandReport groups on.
        sessionTracker.track('trip_builder_completed', {
          entityType: 'package',
          entityId: String(id),
          metadata: { destination: destinations?.[0], destinations, origin },
        });
        // GTM/GA4 dataLayer stream (see CLAUDE.md §8) — a separate event
        // vocabulary from sessionTracker above; both are intentionally kept.
        trackTravellerRequestSubmit(id, totalPrice, destinations);
        const params = new URLSearchParams();
        params.set("packageId", String(id));
        const resultsHref = `/results?${params.toString()}`;
        addRecentView({
          type: 'package',
          id: String(id),
          title: destinations?.length ? `Trip to ${destinations.join(", ")}` : "Your trip",
          image: null,
          href: resultsHref,
        });
        router.push(resultsHref);
        return;
      }
      throw new Error("No package ID returned");
    } catch (err) {
      console.error("Create package failed:", err);
      isCreatingRef.current = false;
      onCreatingChange?.(false);
      setCreating(false);
    }
  }, [origin, destinations, startDate, endDate, guestCount, servicePreferences, totalPrice, selections, itineraryDays, onCreatingChange]);

  // No priced service picked (often: nothing listed yet for these stops), or the
  // traveler wants help with the rest: hand the whole plan to the /request
  // journey, which owns login, consent and submission.
  const sendPlanToTeam = () => {
    const plan = {
      origin,
      destinations,
      routeStops: routeStops || [],
      stops: (tripStops || []).map((s) => ({ day: s.day, name: s.name })),
      startDate: startDate || "",
      endDate: endDate || "",
      guestCount,
      servicePreferences: servicePreferences || [],
      selectedServices: buildSelectedServicesForApi(),
    };
    try { window.sessionStorage.setItem(PLAN_KEY, JSON.stringify(plan)); } catch { /* storage blocked: /request still works without it */ }
    const p = new URLSearchParams({ source: "builder", from: "plan" });
    if (destinations?.length) p.set("place", destinations.join(", ").slice(0, 120));
    router.push(`/request?${p}`);
  };

  useEffect(() => {
    if (onStep5Footer && !loading) {
      onStep5Footer({ totalPrice, onCreatePackage: handleCreatePackage });
    }
  }, [totalPrice, loading, onStep5Footer, handleCreatePackage]);

  const builder = dict?.page?.builder;
  const res = dict?.page?.results;

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 animate-fade-in">
        <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-slate-500 font-medium">Finding services for you...</p>
      </div>
    );
  }

  const categories = [
    { key: "Stay", show: wantsStay },
    { key: "Taxi", show: wantsTaxi },
    { key: "Adventure", show: wantsAdventure },
    { key: "Meals", show: wantsMeals },
  ].filter((c) => c.show);

  return (
    <div className="animate-fade-in space-y-6">
      <header className="mb-6">
        <Typography variant="h1" className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight" dangerouslySetInnerHTML={{ __html: builder?.step5?.title ?? "Build your <span class=\"text-emerald-600\">Yatra plan</span>" }} />
        <p className="text-slate-400 font-medium mt-1 text-xs sm:text-sm">{builder?.step5?.subtitle ?? "Choose vendors for each day. Share or book when done."}</p>
      </header>

      <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm mb-6">
        <p className="text-sm font-bold text-slate-500">
          {toTitleCase(origin)} → {destinations?.map(toTitleCase).join(" → ")}
          {routeStops?.length ? ` · via ${routeStops.map(toTitleCase).join(", ")}` : ""} · {itineraryDays.length} {itineraryDays.length === 1 ? "day" : "days"}, {trip.nights} {trip.nights === 1 ? "night" : "nights"} · {guestCount} guests
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Totals use each service&apos;s listed base price. The exact amount for your dates and guests is confirmed before you pay.
          {trip.truncated ? ` Plans show the first ${itineraryDays.length} days.` : ""}
        </p>
      </div>

      <div
        data-testid="builder-send-plan"
        className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${totalPrice <= 0 ? "border-emerald-300 bg-emerald-50" : "border-slate-200 bg-white"}`}
      >
        <div>
          <p className="text-sm font-bold text-slate-900">{totalPrice <= 0 ? "Nothing to book here yet? Send us this plan" : "Want help with the rest of the trip?"}</p>
          <p className="text-xs text-slate-600 mt-0.5">Our team checks with local hosts, drivers and guides along your route. No payment now.</p>
        </div>
        <button
          type="button"
          onClick={sendPlanToTeam}
          className={`shrink-0 min-h-[44px] px-4 rounded-xl text-sm font-semibold ${totalPrice <= 0 ? "bg-emerald-700 text-white" : "border border-emerald-600 text-emerald-800"}`}
        >
          Send this plan to Pahari Yatri
        </button>
      </div>

      <div className="space-y-12">
        {itineraryDays.map((day) => {
          // Stop names chosen for this day in the previous step, if any — folded
          // in here instead of repeating a separate "day-by-day plan" summary.
          const dayStopNames = (tripStops || [])
            .filter((s) => s.day === `day-${day}`)
            .map((s) => s.name);
          return (
          <DayItinerary
            key={day}
            day={day}
            title={(res?.itinerary?.day ?? "Day {day}").replace("{day}", String(day))}
            subtitle={dayStopNames.length > 0 ? dayStopNames.join(" · ") : undefined}
            onVendorChange={(cat, id) => handleVendorChange(day, cat, id)}
            onRemove={(cat) => handleRemove(day, cat)}
            onAdd={(cat) => setDiscoveryState({ isOpen: true, category: cat, day })}
            onViewAll={(cat) => setDiscoveryState({ isOpen: true, category: cat, day })}
            selections={categories
              .filter((c) => dayWants(day, c.key, c.show))
              .map((c) => ({
                category: c.key,
                selectedVendorId: selections[day]?.[c.key] ?? null,
                options: liveVendors[c.key] || [],
              }))}
          />
          );
        })}
      </div>

      <DiscoveryDrawer
        isOpen={discoveryState.isOpen}
        onClose={() => setDiscoveryState((s) => ({ ...s, isOpen: false }))}
        category={discoveryState.category}
        vendors={liveVendors[discoveryState.category] || []}
        onSelect={handleDiscoverySelect}
      />
    </div>
  );
}

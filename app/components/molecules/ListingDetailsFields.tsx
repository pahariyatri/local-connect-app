"use client";

import {
  listingKind,
  missingListingDetails,
  ROAD_ACCESS_OPTIONS,
  STAY_AMENITIES,
  type ListingDetails,
} from "@/utils/listingDetails";

/**
 * R4-T13: the details a new listing needs, asked in simple English and only
 * what fits the kind of listing (stays / taxis / bikes). Nothing for others.
 */
export default function ListingDetailsFields({
  pricingUnit,
  value,
  onChange,
  showErrors = false,
}: {
  pricingUnit: string | null | undefined;
  value: ListingDetails;
  onChange: (next: ListingDetails) => void;
  showErrors?: boolean;
}) {
  const kind = listingKind(pricingUnit);
  if (kind === "other") return null;
  const missing = showErrors ? missingListingDetails(value, pricingUnit) : [];
  const set = (patch: Partial<ListingDetails>) => onChange({ ...value, ...patch });
  const label = "block text-xs font-semibold text-slate-700 mb-1";
  const field = "w-full h-11 rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900";
  const chip = (on: boolean) =>
    `min-h-11 px-3 rounded-xl border text-sm font-semibold transition-colors ${on ? "border-emerald-700 bg-emerald-700 text-white" : "border-slate-300 bg-white text-slate-700"}`;
  const err = (key: string) => (missing.includes(key) ? <p className="mt-1 text-xs font-semibold text-red-600">Required</p> : null);
  const yesNo = (key: "ac" | "helmetIncluded", current: boolean | undefined) => (
    <div className="flex gap-2" role="group">
      {[true, false].map((v) => (
        <button key={String(v)} type="button" aria-pressed={current === v} onClick={() => set({ [key]: v } as Partial<ListingDetails>)} className={chip(current === v)}>
          {v ? "Yes" : "No"}
        </button>
      ))}
    </div>
  );

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4" data-testid="listing-details-fields" aria-labelledby="listing-details-heading">
      <div>
        <h3 id="listing-details-heading" className="text-sm font-bold text-slate-900">Details travellers ask about</h3>
        <p className="text-xs text-slate-500">Needed before we can review the listing.</p>
      </div>

      {kind === "stay" && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ld-checkin" className={label}>Check-in from</label>
              <input id="ld-checkin" type="time" value={value.checkInTime ?? ""} onChange={(e) => set({ checkInTime: e.target.value || undefined })} className={field} />
              {err("check-in time")}
            </div>
            <div>
              <label htmlFor="ld-checkout" className={label}>Check-out by</label>
              <input id="ld-checkout" type="time" value={value.checkOutTime ?? ""} onChange={(e) => set({ checkOutTime: e.target.value || undefined })} className={field} />
              {err("check-out time")}
            </div>
          </div>

          <fieldset>
            <legend className={label}>How do guests reach you?</legend>
            <div className="flex flex-wrap gap-2">
              {ROAD_ACCESS_OPTIONS.map((o) => (
                <button key={o.id} type="button" aria-pressed={value.roadAccess === o.id} onClick={() => set({ roadAccess: o.id })} className={chip(value.roadAccess === o.id)} data-testid={`ld-road-${o.id}`}>
                  {o.label}
                </button>
              ))}
            </div>
            {value.roadAccess === "WALK" && (
              <div className="mt-2 flex items-center gap-2">
                <label htmlFor="ld-walk" className="text-sm text-slate-700">Walk of</label>
                <input id="ld-walk" type="number" min={1} max={600} inputMode="numeric" value={value.walkMinutes ?? ""} onChange={(e) => set({ walkMinutes: e.target.value ? Number(e.target.value) : undefined })} className={`${field} w-24`} />
                <span className="text-sm text-slate-700">minutes from the road</span>
              </div>
            )}
            <label htmlFor="ld-road-note" className="sr-only">Anything else about the way in (optional)</label>
            <input id="ld-road-note" type="text" maxLength={200} value={value.roadAccessNote ?? ""} onChange={(e) => set({ roadAccessNote: e.target.value })} placeholder="Anything else about the way in? (optional)" className={`${field} mt-2`} />
            {err("road access")}
          </fieldset>

          <fieldset>
            <legend className={label}>What do you have?</legend>
            <div className="flex flex-wrap gap-2">
              {STAY_AMENITIES.map((a) => {
                const on = (value.amenities ?? []).includes(a.key);
                return (
                  <button
                    key={a.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set({ amenities: on ? (value.amenities ?? []).filter((k) => k !== a.key) : [...(value.amenities ?? []), a.key] })}
                    className={chip(on)}
                  >
                    {a.label}
                  </button>
                );
              })}
            </div>
            {err("amenities")}
          </fieldset>
        </>
      )}

      {kind === "vehicle" && (
        <>
          <div>
            <label htmlFor="ld-luggage" className={label}>How many big bags fit?</label>
            <input id="ld-luggage" type="number" min={0} max={20} inputMode="numeric" value={value.luggageBags ?? ""} onChange={(e) => set({ luggageBags: e.target.value === "" ? undefined : Number(e.target.value) })} className={`${field} w-28`} />
            {err("luggage space")}
          </div>
          <div>
            <p className={label}>AC?</p>
            {yesNo("ac", value.ac)}
            {err("AC (yes or no)")}
          </div>
        </>
      )}

      {kind === "bike" && (
        <div>
          <p className={label}>Helmet included?</p>
          {yesNo("helmetIncluded", value.helmetIncluded)}
          {err("helmet included (yes or no)")}
        </div>
      )}
    </section>
  );
}

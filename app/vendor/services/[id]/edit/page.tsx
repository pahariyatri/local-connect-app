"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { Service } from "../../types";
import Button from "../../../../components/atoms/Button";
import Textarea from "../../../../components/atoms/Textarea";
import Input from "../../../../components/atoms/Input";
import { getServiceById, updateService, getCategories, getSubcategories } from "@/services/catalogService";
import ListingDetailsFields from "../../../../components/molecules/ListingDetailsFields";
import { listingDetailsPayload, listingDetailsPrompt, listingKind, missingListingDetails, type ListingDetails } from "@/utils/listingDetails";
import { getMediaKeyFromUrl } from "@/services/mediaService";
import { submitServiceForReview } from "@/services/prebuiltVendorService";
import MediaManager, { type MediaItem } from "../../../../components/molecules/MediaManager";
import { toApiUiError } from "@/utils/apiErrors";
import { capacityFieldFor } from "@/lib/vendorServiceDefaults";
import Loading from "@/app/components/atoms/Loading";
import { SERVICE_STATUS_BADGE, SERVICE_STATUS_LABEL, availabilitySavedMessage, saveAvailability, serviceStatus } from "@/utils/serviceStatus";
import { partnerPriceError, partnerPricePayload } from "@/utils/partnerPrice";
import { useNotification } from "@/contexts/NotificationContext";

type SectionId = "details" | "location" | "pricing" | "photos" | "description";
type Category = { id: number; name: string };

// Module-level on purpose: a component defined inside the page would be a new
// type every render and remount its inputs (losing focus on each keystroke).
function SectionCard({ id, index, title, hint, done, children }: { id: SectionId; index: number; title: string; hint: string; done: boolean; children: React.ReactNode }) {
  return (
    <section
      id={`section-${id}`}
      aria-labelledby={`section-${id}-title`}
      data-testid={`edit-section-${id}`}
      data-complete={done ? "true" : "false"}
      className={`scroll-mt-28 rounded-3xl border bg-white p-5 sm:p-6 shadow-sm ${done ? "border-slate-200" : "border-amber-300 ring-1 ring-amber-100"}`}
    >
      <header className="flex items-start justify-between gap-3 mb-5">
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${done ? "bg-emerald-600 text-white" : "bg-amber-100 text-amber-800"}`} aria-hidden="true">
            {done ? "✓" : index}
          </span>
          <div>
            <h2 id={`section-${id}-title`} className="text-base font-bold text-slate-900">{title}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{hint}</p>
          </div>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${done ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
          {done ? "Done" : "Needs attention"}
        </span>
      </header>
      {children}
    </section>
  );
}

export default function EditServicePage() {
  const router = useRouter();
  const params = useParams();
  const serviceId = params?.id as string;

  const [service, setService] = useState<Service | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "error" | "ready">("loading");
  const [loadError, setLoadError] = useState<string | null>(null);

  // Editable fields, seeded from the loaded service.
  const [name, setName] = useState("");
  const [capacity, setCapacity] = useState(1);
  const [description, setDescription] = useState("");
  const [weekdayPrice, setWeekdayPrice] = useState("");
  const [weekendPrice, setWeekendPrice] = useState("");
  const [b2bPrice, setB2bPrice] = useState("");
  const [isAvailable, setIsAvailable] = useState(true);
  // The Bookings switch saves on its own, at once (round 2, NEW-1).
  const [availabilitySaving, setAvailabilitySaving] = useState(false);
  const { showNotification } = useNotification();
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [subcategoryId, setSubcategoryId] = useState<number | null>(null);
  const [subcategoryName, setSubcategoryName] = useState<string | null>(null);
  const [images, setImages] = useState<MediaItem[]>([]);
  // R4-T13: required listing details (never blocks saving an existing listing).
  const [listingDetails, setListingDetails] = useState<ListingDetails>({});
  const [showDetailErrors, setShowDetailErrors] = useState(false);

  // Category/subcategory picker — only fetched if the vendor opens it to change category.
  const [changingCategory, setChangingCategory] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [subcategories, setSubcategories] = useState<Category[]>([]);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!serviceId) return;
    setLoadState("loading");
    setLoadError(null);
    try {
      const data = await getServiceById(serviceId);
      setService(data);
      setName(data.name || "");
      setCapacity(data.capacity || 1);
      setDescription(data.description || "");
      setIsAvailable(data.isAvailable ?? true);
      setSubcategoryId(data.subcategory?.id ?? null);
      setSubcategoryName(data.subcategory?.name ?? null);
      setListingDetails((data.listingDetails ?? {}) as ListingDetails);
      // images[0] is always the cover — the create flow stores it that way,
      // and the backend has no separate "cover" concept beyond array order.
      setImages(((data.images || []) as string[]).map((url: string) => ({ url, key: getMediaKeyFromUrl(url) || "" })));
      const primaryAddress = data.addresses?.find((a: any) => a.isPrimary) || data.addresses?.[0];
      setStreet(primaryAddress?.street || "");
      setCity(primaryAddress?.city || "");
      setState(primaryAddress?.state || "");
      setPostalCode(primaryAddress?.postalCode || "");
      const weekday = data.prices?.find((p: any) => p.dayType === "weekday" || p.dayType === "both");
      const weekend = data.prices?.find((p: any) => p.dayType === "weekend");
      setWeekdayPrice(weekday ? String(weekday.price) : "");
      setWeekendPrice(weekend ? String(weekend.price) : "");
      setB2bPrice(data.b2bPrice != null ? String(data.b2bPrice) : "");
      setLoadState("ready");
    } catch (err) {
      setLoadError(toApiUiError(err, "We could not load this service.").message);
      setLoadState("error");
    }
  }, [serviceId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!changingCategory || categories.length > 0) return;
    getCategories().then((cats) => setCategories(Array.isArray(cats) ? cats : [])).catch(() => setCategories([]));
  }, [changingCategory, categories.length]);

  useEffect(() => {
    if (!categoryId) { setSubcategories([]); return; }
    getSubcategories(categoryId).then((subs) => setSubcategories(Array.isArray(subs) ? subs : [])).catch(() => setSubcategories([]));
  }, [categoryId]);

  const b2bError = partnerPriceError(b2bPrice, weekdayPrice, weekendPrice);
  const isFormValid = !b2bError && name.trim().length >= 3 && Number(weekdayPrice) > 0 && description.trim().length >= 10;

  // Per-section completeness drives the progress bar and the Done / Needs-attention
  // badges, so a vendor sees at a glance what is filled and what is left.
  const sectionDone: Record<SectionId, boolean> = {
    details: name.trim().length >= 3 && capacity > 0 && !!subcategoryId,
    location: !!(street.trim() && city.trim() && state.trim() && postalCode.trim()),
    pricing: Number(weekdayPrice) > 0,
    photos: images.length > 0,
    description: description.trim().length >= 10,
  };
  const sectionHint: Record<SectionId, string> = {
    details: `Name (3+ characters), ${capacityFieldFor(service?.pricingUnit).capacityLabel.toLowerCase()} and category`,
    location: "Street, city, state and postal code (all four)",
    pricing: "A weekday price is required; weekend is optional",
    photos: "Add at least one photo. The first one is the cover",
    description: "At least 10 characters telling travelers what to expect",
  };
  const SECTIONS: { id: SectionId; title: string }[] = [
    { id: "details", title: "Basic details" },
    { id: "location", title: "Location" },
    { id: "pricing", title: "Pricing" },
    { id: "photos", title: "Photos" },
    { id: "description", title: "Description" },
  ];
  const doneCount = SECTIONS.filter((x) => sectionDone[x.id]).length;
  const goTo = (id: SectionId) => document.getElementById(`section-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });

  const toggleAvailability = async () => {
    if (!service || availabilitySaving) return;
    const next = !isAvailable;
    setAvailabilitySaving(true);
    setIsAvailable(next);
    const out = await saveAvailability(isAvailable, next, (v) => updateService(service.id, { isAvailable: v }));
    setIsAvailable(out.isAvailable);
    setAvailabilitySaving(false);
    if (out.ok) showNotification(availabilitySavedMessage((service as any)?.reviewStatus, out.isAvailable), "success");
    else showNotification(toApiUiError(out.error, "Could not change bookings. Please try again.").message, "error");
  };

  const isDraft = ["DRAFT", "REJECTED"].includes((service as any)?.reviewStatus ?? "");
  // submit=true: save, then send this DRAFT/REJECTED service to the admin approval queue.
  const handleSave = async (submit = false) => {
    if (!service) return;
    // R4-T13: going to review needs the details (the server checks too).
    if (submit && missingListingDetails(listingDetails, service.pricingUnit).length) {
      setShowDetailErrors(true);
      setSaveError(`Before sending this service for review, add: ${missingListingDetails(listingDetails, service.pricingUnit).join(", ")}.`);
      document.getElementById("listing-details-heading")?.scrollIntoView({ block: "center" });
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await updateService(service.id, {
        name: name.trim(),
        description: description.trim(),
        capacity: Number(capacity),
        isAvailable,
        ...(listingKind(service.pricingUnit) !== "other" ? { listingDetails: listingDetailsPayload(listingDetails, service.pricingUnit) } : {}),
        thumbnail: images[0]?.url ?? null,
        images: images.map((i) => i.url),
        ...(subcategoryId ? { subcategoryId } : {}),
        // Only send addresses if location was actually filled in — CreateAddressDto
        // requires city/state/street/postalCode, so a half-empty address would fail.
        ...(city.trim() && state.trim() && street.trim() && postalCode.trim()
          ? { addresses: [{ street: street.trim(), city: city.trim(), state: state.trim(), postalCode: postalCode.trim(), country: "India", isPrimary: true }] }
          : {}),
        prices: [
          { price: Number(weekdayPrice), dayType: "weekday" },
          ...(weekendPrice ? [{ price: Number(weekendPrice), dayType: "weekend" }] : []),
        ],
        b2bPrice: partnerPricePayload(b2bPrice),
      });
      if (submit) await submitServiceForReview(service.id);
      router.push(submit ? `/vendor/services?submitted=1` : `/vendor/services`);
    } catch (err) {
      setSaveError(toApiUiError(err, "We could not save these changes.").message);
    } finally {
      setSaving(false);
    }
  };

  if (loadState === "loading") return <Loading />;

  if (loadState === "error") {
    return (
      <div className="max-w-md mx-auto text-center py-20 px-4">
        <p className="text-sm text-red-600 mb-4">{loadError}</p>
        <Button onClick={load} variant="outline" className="h-11 px-6 rounded-xl text-xs font-bold">Try again</Button>
      </div>
    );
  }

  if (!service) return null;

  return (
    <div className="min-h-screen bg-slate-50 pb-6 md:pb-12">
      <main className="max-w-2xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6">
        <button onClick={() => router.back()} className="inline-flex min-h-[44px] items-center text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors mb-2">
          ← Back to my services
        </button>

        <div className="mb-5">
          <p className="text-xs font-semibold text-emerald-700">Editing service</p>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight break-words">{name.trim() || service.name}</h1>
          <div className="flex flex-wrap items-center gap-2 mt-3">
            {subcategoryName && (
              <span className="px-3 py-1.5 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-full">{subcategoryName}</span>
            )}
            {/* Same status word as the Services list and Today (H4); follows the switch. */}
            <span data-testid="edit-service-status" className={`px-3 py-1.5 text-xs font-semibold rounded-full ${SERVICE_STATUS_BADGE[serviceStatus({ reviewStatus: (service as any)?.reviewStatus, isAvailable })]}`}>
              {SERVICE_STATUS_LABEL[serviceStatus({ reviewStatus: (service as any)?.reviewStatus, isAvailable })]}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={isAvailable}
              aria-busy={availabilitySaving}
              disabled={availabilitySaving}
              data-testid="edit-availability-switch"
              onClick={toggleAvailability}
              className={`inline-flex min-h-[44px] items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-full border transition-colors disabled:opacity-60 ${
                isAvailable ? "bg-emerald-50 border-emerald-200 text-emerald-800" : "bg-slate-100 border-slate-300 text-slate-700"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${isAvailable ? "bg-emerald-500" : "bg-slate-400"}`} aria-hidden="true" />
              {availabilitySaving ? "Saving…" : isAvailable ? "Bookings on · tap to pause" : "Bookings paused · tap to turn on"}
            </button>
          </div>
        </div>

        {/* Progress + section jump chips. Sticky (not fixed) so it never fights the global header. */}
        <div className="sticky top-16 z-30 -mx-4 sm:-mx-6 px-4 sm:px-6 py-3 mb-6 bg-slate-50/95 backdrop-blur border-b border-slate-200">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-2">
            <span data-testid="edit-progress">{doneCount} of {SECTIONS.length} sections complete</span>
            <span className="text-slate-500">{Math.round((doneCount / SECTIONS.length) * 100)}%</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden mb-3" aria-hidden="true">
            <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${(doneCount / SECTIONS.length) * 100}%` }} />
          </div>
          <nav aria-label="Form sections" className="flex gap-2 overflow-x-auto no-scrollbar">
            {SECTIONS.map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => goTo(x.id)}
                className={`flex-shrink-0 inline-flex min-h-[36px] items-center gap-1.5 px-3 rounded-full text-xs font-semibold border ${
                  sectionDone[x.id] ? "bg-white border-emerald-200 text-emerald-800" : "bg-amber-50 border-amber-300 text-amber-900"
                }`}
              >
                <span aria-hidden="true">{sectionDone[x.id] ? "✓" : "•"}</span>
                {x.title}
              </button>
            ))}
          </nav>
        </div>

        {isDraft && (
          <div className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4" data-testid="draft-banner">
            <p className="text-sm font-bold text-amber-900">{(service as any)?.reviewStatus === "REJECTED" ? "Changes needed before this can go live" : "Draft — not visible to travelers yet"}</p>
            <p className="text-xs text-amber-900 mt-1">Check every section, add your own photos and a price, then tap <strong>Save &amp; submit for review</strong>. We review it and make it live.</p>
          </div>
        )}
        {!isDraft && listingDetailsPrompt(missingListingDetails(listingDetails, service.pricingUnit)) && (
          <p className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-semibold text-amber-900" data-testid="listing-details-prompt">
            {listingDetailsPrompt(missingListingDetails(listingDetails, service.pricingUnit))}. Travellers ask about this before they book.
          </p>
        )}
        {saveError && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3 mb-6">{saveError}</p>}

        <div className="space-y-5">
          <SectionCard id="details" index={1} title={SECTIONS[0].title} hint={sectionHint.details} done={sectionDone.details}>
            <div className="space-y-6">
              <Input label="Service name" name="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Riverside room with breakfast" />
              <div>
                <p className="block text-xs font-semibold text-slate-700 pl-1 mb-1.5">{capacityFieldFor(service?.pricingUnit).capacityLabel}</p>
                <p className="text-xs text-slate-500 pl-1 mb-1.5">
                  {service?.pricingUnit === "PER_VEHICLE_TRIP" && capacity <= 1
                    ? "Set seats: how many passengers fit in this vehicle."
                    : capacityFieldFor(service?.pricingUnit).capacityHint}
                </p>
                <div className="flex flex-wrap gap-2">
                  {Array.from(new Set([1, 2, 4, 5, 6, 7, 8, 12, capacity])).sort((a, b) => a - b).map((num) => (
                    <button
                      key={num}
                      type="button"
                      aria-pressed={capacity === num}
                      onClick={() => setCapacity(num)}
                      className={`w-12 h-12 rounded-xl text-base font-bold border transition-all active:scale-95 ${
                        capacity === num ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white border-slate-300 text-slate-700 hover:border-emerald-400"
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>

              <ListingDetailsFields pricingUnit={service.pricingUnit} value={listingDetails} onChange={setListingDetails} showErrors={showDetailErrors} />

              <div>
                <p className="block text-xs font-semibold text-slate-700 pl-1 mb-1.5">Category</p>
                {!changingCategory ? (
                  <button
                    type="button"
                    onClick={() => setChangingCategory(true)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:border-emerald-400"
                  >
                    {subcategoryName ? <>{subcategoryName} <span className="text-emerald-700">· Change</span></> : "Choose a category"}
                  </button>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {categories.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategoryId(cat.id)}
                          className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold border transition-all active:scale-95 ${
                            categoryId === cat.id ? "bg-slate-900 border-slate-900 text-white" : "bg-white border-slate-300 text-slate-700 hover:border-slate-400"
                          }`}
                        >
                          {cat.name}
                        </button>
                      ))}
                    </div>
                    {subcategories.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {subcategories.map((sub) => (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => { setSubcategoryId(sub.id); setSubcategoryName(sub.name); setChangingCategory(false); }}
                            className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold border transition-all active:scale-95 ${
                              subcategoryId === sub.id ? "bg-emerald-600 border-emerald-600 text-white" : "bg-white border-slate-300 text-slate-700 hover:border-emerald-400"
                            }`}
                          >
                            {sub.name}
                          </button>
                        ))}
                      </div>
                    )}
                    <button type="button" onClick={() => setChangingCategory(false)} className="text-xs font-semibold text-slate-600 underline">Keep current category</button>
                  </div>
                )}
              </div>
            </div>
          </SectionCard>

          <SectionCard id="location" index={2} title={SECTIONS[1].title} hint={sectionHint.location} done={sectionDone.location}>
            <div className="space-y-4">
              <Input label="Street / area" name="street" value={street} onChange={(e) => setStreet(e.target.value)} placeholder="e.g. Near Chalal bridge" />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input label="City / village" name="city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Kasol" />
                <Input label="State" name="state" value={state} onChange={(e) => setState(e.target.value)} placeholder="e.g. Himachal Pradesh" />
              </div>
              <Input label="Postal code" name="postalCode" inputMode="numeric" value={postalCode} onChange={(e) => setPostalCode(e.target.value)} placeholder="e.g. 175105" />
            </div>
          </SectionCard>

          <SectionCard id="pricing" index={3} title={SECTIONS[2].title} hint={sectionHint.pricing} done={sectionDone.pricing}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Weekday price (₹)" name="weekdayPrice" type="number" inputMode="numeric" value={weekdayPrice} onChange={(e) => setWeekdayPrice(e.target.value)} placeholder="Required" />
              <Input label="Weekend price (₹)" name="weekendPrice" type="number" inputMode="numeric" value={weekendPrice} onChange={(e) => setWeekendPrice(e.target.value)} placeholder="Same as weekday" />
            </div>
            <div className="mt-4">
              <Input label="Partner price (B2B, ₹, optional)" name="b2bPrice" type="number" inputMode="numeric" value={b2bPrice} onChange={(e) => setB2bPrice(e.target.value)} placeholder="Leave empty if none"
                error={b2bError} hint="Only partners you accept see this price. It is used when they book you. Same price every day." />
            </div>
          </SectionCard>

          <SectionCard id="photos" index={4} title={SECTIONS[3].title} hint={sectionHint.photos} done={sectionDone.photos}>
            <MediaManager value={images} onChange={setImages} folder="service-images" label="" minWidth={480} minHeight={320} />
          </SectionCard>

          <SectionCard id="description" index={5} title={SECTIONS[4].title} hint={sectionHint.description} done={sectionDone.description}>
            <Textarea
              label="What travelers get"
              name="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={8}
              placeholder="Rooms, meals, what's included, how to reach, house rules…"
              className="min-h-[220px]"
              hint={`${description.trim().length} characters`}
            />
          </SectionCard>
        </div>

        {/* Save bar: sticky at the bottom so it is reachable from any section. */}
        <div className="sticky bottom-[76px] md:bottom-0 z-30 -mx-4 sm:-mx-6 mt-8 px-4 sm:px-6 py-3 bg-white/95 backdrop-blur border-t border-slate-200">
          {!isFormValid && (
            <p role="alert" className="text-xs font-semibold text-amber-800 mb-2">
              To save: name (3+ characters), a weekday price and a description (10+ characters).{isDraft ? " To submit for review, also add at least one photo." : ""}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button
              variant="ghost"
              onClick={() => router.back()}
              className="flex-1 h-12 rounded-xl border border-slate-300 text-slate-700 font-semibold text-sm"
            >
              Cancel
            </Button>
            <Button
              onClick={() => handleSave(false)}
              disabled={saving || !isFormValid}
              className={`flex-[2] h-12 rounded-xl font-semibold text-sm active:scale-[0.98] transition-all disabled:opacity-50 ${isDraft ? "border border-emerald-700 bg-white text-emerald-800" : "bg-emerald-700 text-white hover:bg-emerald-800"}`}
            >
              {saving ? "Saving…" : isDraft ? "Save draft" : "Save changes"}
            </Button>
            {isDraft && (
              <Button
                onClick={() => handleSave(true)}
                disabled={saving || !isFormValid || images.length === 0}
                data-testid="submit-for-review"
                className="order-first basis-full sm:order-none sm:basis-0 flex-[2] h-12 rounded-xl bg-emerald-700 text-white font-semibold text-sm hover:bg-emerald-800 disabled:opacity-50"
              >
                Save &amp; submit for review
              </Button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

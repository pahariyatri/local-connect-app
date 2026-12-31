"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { toNationalDigits } from "@/utils/validation";
import { toApiUiError } from "@/utils/apiErrors";
import { api } from "@/lib/apiClient";
import { createVendorApplication, buildVendorOnboardRequest, getMyVendor } from "@/services/vendorService";
import ListingDetailsFields from "../../components/molecules/ListingDetailsFields";
import { listingDetailsPayload, missingListingDetails, type ListingDetails } from "@/utils/listingDetails";
import { getCategories, getSubcategories } from "@/services/catalogService";
import { REGIONS } from "@/services/partnershipService";
import { requestOtp } from "@/services/authService";
import { useTouchedFields } from "@/hooks/useTouchedFields";
import { trackVendorApplyStart, trackVendorApplySubmit } from "@/lib/analytics";
import {
  PRICING_UNIT_OPTIONS,
  DEFAULT_UNIT_BY_VENDOR_TYPE,
  capacityFieldFor,
  defaultsForCategory,
  DEFAULT_SERVICE_NAME_BY_VENDOR_TYPE,
  type OnboardVendorType,
  type PricingUnit,
} from "@/lib/vendorServiceDefaults";
import Typography from "../../components/atoms/Typography";
import Button from "../../components/atoms/Button";
import Input from "../../components/atoms/Input";
import Select from "../../components/atoms/Select";
import FieldError from "../../components/atoms/FieldError";
import LocationAutocomplete from "../../components/molecules/LocationAutocomplete";
import ImageUploader from "../../components/molecules/ImageUploader";

// Vendor.types is a Postgres enum (hotel | restaurant | transport | adventure | agency),
// mirrored 1:1. A guide onboards as "adventure"; "agency" is shown as "Trips / agent".
const CATEGORY_OPTIONS: { id: OnboardVendorType; label: string }[] = [
  { id: "hotel", label: "Stay" },
  { id: "adventure", label: "Activities / guide" },
  { id: "transport", label: "Transport" },
  { id: "restaurant", label: "Food" },
  { id: "agency", label: "Trips / agent" },
];

const CATEGORY_NOUN: Record<OnboardVendorType, string> = {
  hotel: "Stay",
  adventure: "Activities and guiding",
  transport: "Transport",
  restaurant: "Food",
  agency: "Trips (agent)",
};

type FieldName =
  | "contactFirstName" | "type" | "businessName" | "city" | "rooms" | "vehicle" | "capacity"
  | "treks" | "agencyRegions" | "serviceName" | "price";

const positiveInt = (v: string) => /^\d+$/.test(v.trim()) && Number(v) > 0;
// API limits (POST /vendors/onboard)
const MAX_SERVICE_NAME = 120;
const MAX_UNITS = 500;
const MAX_DESCRIPTION = 500;
const MAX_AGENCY_REGIONS = 4;
const unitsOk = (v: string) => positiveInt(v) && Number(v) <= MAX_UNITS;
const MAX_CAPACITY = 60;
const capacityOk = (v: string) => positiveInt(v) && Number(v) <= MAX_CAPACITY;

type CatalogNode = { id: number; name: string };
/** Which catalogue category / default sub-category fits each onboarding vendor type. */
const CATALOG_MATCH: Partial<Record<OnboardVendorType, { category: RegExp; sub: RegExp }>> = {
  hotel: { category: /accommodation|stay/i, sub: /homestay|hotel/i },
  transport: { category: /transport/i, sub: /private transport|taxi/i },
  adventure: { category: /tour|activit|adventure/i, sub: /adventure|trek/i },
  agency: { category: /tour|activit|adventure/i, sub: /adventure|trek/i },
};

const truncateText = (text: string, max: number) => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
};

export default function VendorOnboardingPage() {
  const router = useRouter();
  const { user, authStatus, logout, refreshUser } = useAuth();

  useEffect(() => {
    if (authStatus === "unauthenticated") {
      router.replace(`/auth/login?redirectTo=${encodeURIComponent("/vendor/onboarding")}`);
    }
  }, [authStatus, router]);

  const [isMounted, setIsMounted] = useState(false);
  useEffect(() => setIsMounted(true), []);

  // A user who already has a vendor shouldn't see the onboarding form again.
  const [onboardCheck, setOnboardCheck] = useState<"checking" | "needed" | "redirecting">("checking");
  useEffect(() => {
    if (authStatus !== "authenticated" || user?.phoneVerified !== true) return;
    let cancelled = false;
    (async () => {
      try {
        const existing = await getMyVendor();
        if (cancelled) return;
        if (existing) {
          setOnboardCheck("redirecting");
          router.replace(`/vendor/dashboard`);
        } else {
          setOnboardCheck("needed");
        }
      } catch {
        if (!cancelled) setOnboardCheck("needed");
      }
    })();
    return () => { cancelled = true; };
  }, [authStatus, router, user?.phoneVerified]);

  useEffect(() => {
    if (onboardCheck === "needed") trackVendorApplyStart();
  }, [onboardCheck]);

  // The login flow (/auth/name) already asked for the name — reuse it. Only ask
  // here if the account still has no real name.
  const knownName = (user?.name || "").trim();
  const hasKnownName = !!knownName && knownName !== "User";
  const [contactFirstName, setContactFirstName] = useState("");
  const [contactLastName, setContactLastName] = useState("");
  useEffect(() => {
    if (!hasKnownName) return;
    const [first, ...rest] = knownName.split(/\s+/);
    setContactFirstName(first);
    setContactLastName(rest.join(" "));
  }, [hasKnownName, knownName]);

  const [type, setType] = useState<OnboardVendorType | "">("");
  const [businessName, setBusinessName] = useState("");
  const [city, setCity] = useState("");
  const [latitude, setLatitude] = useState<number | undefined>();
  const [longitude, setLongitude] = useState<number | undefined>();

  // Category-specific field
  const [rooms, setRooms] = useState("");
  const [vehicle, setVehicle] = useState("");
  // First service capacity: guests per room / seats / riders per bike / group size (label follows the pricing unit).
  const [capacity, setCapacity] = useState("");
  const [capacityEdited, setCapacityEdited] = useState(false);
  // Set once the vendor picks "Priced" themselves; until then a bike/scooter name switches the unit.
  const [unitEdited, setUnitEdited] = useState(false);
  const [treks, setTreks] = useState("");
  const [agencyRegions, setAgencyRegions] = useState<string[]>([]);

  // Photo
  const [photoUrl, setPhotoUrl] = useState("");

  // First service
  const [serviceName, setServiceName] = useState("");
  const [serviceNameEdited, setServiceNameEdited] = useState(false);
  const [price, setPrice] = useState("");
  const [pricingUnit, setPricingUnit] = useState<PricingUnit>("PER_ROOM_NIGHT");
  // R4-T13: required details for the first listing (stays / taxis / bikes).
  const [listingDetails, setListingDetails] = useState<ListingDetails>({});
  const [showDetailErrors, setShowDetailErrors] = useState(false);

  // Catalogue sub-category for the first service (existing catalog service, same as /vendor/services/new)
  const [categories, setCategories] = useState<CatalogNode[]>([]);
  const [subOptions, setSubOptions] = useState<CatalogNode[]>([]);
  const [subcategoryId, setSubcategoryId] = useState<number | null>(null);
  useEffect(() => {
    getCategories()
      .then((cats) => setCategories(Array.isArray(cats) ? cats : []))
      .catch(() => setCategories([]));
  }, []);
  useEffect(() => {
    const match = type ? CATALOG_MATCH[type] : undefined;
    const cat = match ? categories.find((c) => match.category.test(c.name)) : undefined;
    if (!match || !cat) { setSubOptions([]); setSubcategoryId(null); return; }
    let cancelled = false;
    getSubcategories(cat.id)
      .then((subs) => {
        if (cancelled) return;
        const list: CatalogNode[] = Array.isArray(subs) ? subs : [];
        setSubOptions(list);
        const pick = (list.find((x) => match.sub.test(x.name)) ?? list[0]) ?? null;
        setSubcategoryId(pick?.id ?? null);
      })
      .catch(() => { if (!cancelled) { setSubOptions([]); setSubcategoryId(null); } });
    return () => { cancelled = true; };
  }, [type, categories]);

  const { touched, markTouched, markAllTouched } = useTouchedFields<FieldName>();
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const isSubmittingRef = useRef(false);

  const pickType = (t: OnboardVendorType) => {
    setType(t);
    markTouched("type");
    setPricingUnit(DEFAULT_UNIT_BY_VENDOR_TYPE[t]);
    if (!capacityEdited) setCapacity(String(capacityFieldFor(DEFAULT_UNIT_BY_VENDOR_TYPE[t]).capacityDefault));
    // Prefill the service name from the category until the vendor types their own.
    if (!serviceNameEdited) setServiceName(DEFAULT_SERVICE_NAME_BY_VENDOR_TYPE[t]);
  };

  const capacityField = capacityFieldFor(pricingUnit);
  /** Switch the first service's unit; capacity default and the prefilled name follow until the vendor edits them. */
  const applyUnit = (unit: PricingUnit, keepName = false) => {
    setPricingUnit(unit);
    if (!capacityEdited) setCapacity(String(capacityFieldFor(unit).capacityDefault));
    if (!keepName && !serviceNameEdited && type === "transport") setServiceName(unit === "PER_VEHICLE_DAY" ? "Bike rental" : DEFAULT_SERVICE_NAME_BY_VENDOR_TYPE.transport);
  };

  const isAgency = type === "agency";
  // For an agency the first service is optional: it counts only if either field is filled.
  const wantsService = !isAgency || serviceName.trim().length > 0 || price.trim().length > 0;

  const errors: Record<FieldName, string | undefined> = {
    contactFirstName: !hasKnownName && contactFirstName.trim().length < 1 ? "First name is required." : undefined,
    type: !type ? "Choose what you offer." : undefined,
    businessName: businessName.trim().length < 1 ? "Business name is required." : undefined,
    city: city.trim().length < 1 ? "Add your place." : undefined,
    rooms: type === "hotel" && !unitsOk(rooms) ? `Enter the number of rooms (1 to ${MAX_UNITS}).` : undefined,
    vehicle: type === "transport" && vehicle.trim().length < 2 ? "Enter your vehicle, e.g. Innova." : undefined,
    capacity: wantsService && !capacityOk(capacity) ? `Enter ${capacityField.capacityLabel.toLowerCase()} (1 to ${MAX_CAPACITY}).` : undefined,
    treks: type === "adventure" && treks.trim().length < 2 ? "List the treks you do." : undefined,
    agencyRegions: isAgency && (agencyRegions.length === 0 || agencyRegions.length > MAX_AGENCY_REGIONS) ? `Choose 1 to ${MAX_AGENCY_REGIONS} regions.` : undefined,
    serviceName: wantsService && (serviceName.trim().length < 3 || serviceName.trim().length > MAX_SERVICE_NAME) ? `Give this a clear name (3 to ${MAX_SERVICE_NAME} characters).` : undefined,
    price: wantsService && (!price || !(Number(price) > 0)) ? "Enter a price." : undefined,
  };
  const ALL_FIELDS = Object.keys(errors) as FieldName[];
  const detailsMissing = wantsService ? missingListingDetails(listingDetails, pricingUnit) : [];
  const isValid = ALL_FIELDS.every((f) => !errors[f]) && detailsMissing.length === 0;

  const buildDescription = (): string => {
    const label = type ? CATEGORY_NOUN[type] : "";
    const where = city.trim() ? ` in ${city.trim()}` : "";
    const parts = [`${businessName.trim()} — ${label}${where}.`];
    if (type === "hotel" && positiveInt(rooms)) parts.push(`${Number(rooms)} room${Number(rooms) === 1 ? "" : "s"}.`);
    if (type === "transport") {
      parts.push(pricingUnit === "PER_VEHICLE_TRIP" && capacityOk(capacity) ? `${vehicle.trim()}, ${Number(capacity)} seats.` : `${vehicle.trim()}.`);
    }
    if (type === "adventure") parts.push(`Treks: ${treks.trim()}.`);
    if (isAgency) {
      const names = agencyRegions.map((id) => REGIONS.find((r) => r.id === id)?.label ?? id).join(", ");
      parts.push(`Sells trips in ${names}.`);
    }
    return truncateText(parts.join(" "), MAX_DESCRIPTION);
  };

  const handleVerifyPhone = async () => {
    if (!user) return;
    if (!user.phone) {
      logout();
      router.replace(`/auth/login?redirectTo=${encodeURIComponent("/vendor/onboarding")}`);
      return;
    }
    setRequestingVerification(true);
    setVerificationError(null);
    try {
      const challenge = await requestOtp(user.phone);
      router.push(
        `/auth/verify-otp?phone=${encodeURIComponent(user.phone)}&challengeId=${encodeURIComponent(challenge.challengeId)}&resendAfter=${challenge.resendAfterSeconds}&redirectTo=${encodeURIComponent("/vendor/onboarding")}`,
      );
    } catch (err) {
      setVerificationError(toApiUiError(err, "We could not send a verification code. Please try again.").message);
    } finally {
      setRequestingVerification(false);
    }
  };
  const [requestingVerification, setRequestingVerification] = useState(false);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  const handleSubmit = useCallback(async () => {
    markAllTouched(ALL_FIELDS);
    setShowDetailErrors(true);
    if (ALL_FIELDS.every((f) => !errors[f]) && detailsMissing.length) {
      document.getElementById("listing-details-heading")?.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    if (!isValid || !type || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const vendor = await createVendorApplication(
        buildVendorOnboardRequest({
          businessName,
          description: buildDescription(),
          type,
          contactFirstName,
          contactLastName,
          ...(isAgency ? { regions: agencyRegions } : {}),
          ...(wantsService
            ? {
                firstService: {
                  name: serviceName,
                  ...(subcategoryId ? { subcategoryId } : {}),
                  pricingUnit,
                  price: Number(price),
                  ...(type === "hotel" ? { units: Number(rooms) } : {}),
                  capacity: Number(capacity),
                  city,
                  latitude,
                  longitude,
                  imageUrl: photoUrl || undefined,
                  listingDetails: listingDetailsPayload(listingDetails, pricingUnit) as Record<string, unknown>,
                },
              }
            : {}),
        }),
      );
      const vendorId = vendor?.id;
      if (!vendorId) throw new Error("The application was saved but no vendor id was returned.");
      try { window.localStorage.setItem("vendorId", vendorId); } catch { /* non-fatal */ }
      trackVendorApplySubmit(vendorId, businessName.trim());
      setSubmitted(true);
    } catch (err) {
      setSubmitError(toApiUiError(err, "We could not submit your application. Review the highlighted fields and try again.").message);
    } finally {
      isSubmittingRef.current = false;
      setSubmitting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, subcategoryId, businessName, city, latitude, longitude, rooms, vehicle, capacity, treks, agencyRegions, serviceName, price, pricingUnit, photoUrl, contactFirstName, contactLastName, isValid, listingDetails, detailsMissing.length]);

  // Role promotion: the new Role.Vendor JWT claim needs exactly one refresh-token
  // rotation (a second one trips the backend's reuse detection), done here on continue.
  const [continuing, setContinuing] = useState(false);
  const [needsRelogin, setNeedsRelogin] = useState(false);
  const TODAY = "/vendor/today";
  const handleContinue = async () => {
    setContinuing(true);
    let ok = false;
    try { await api.post("/auth/token/refresh"); ok = true; } catch { ok = false; }
    if (ok) await refreshUser();
    setContinuing(false);
    if (ok) router.push(TODAY);
    else setNeedsRelogin(true);
  };
  const handleRelogin = () => {
    logout();
    router.push(`/auth/login?redirectTo=${encodeURIComponent(TODAY)}`);
  };

  const spinner = (
    <div className="flex items-center justify-center py-24">
      <div className="w-8 h-8 border-2 border-slate-200 border-t-slate-900 rounded-full animate-spin" />
    </div>
  );

  if (authStatus !== "authenticated" || !user) return spinner;

  if (user.phoneVerified !== true) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-slate-100 bg-white p-6 shadow-sm sm:p-8">
        <Typography variant="h1" className="text-xl font-black text-slate-900">Verify your phone</Typography>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          Vendor applications require a phone number verified through our one-time-code flow.
          {user.phone ? ` We will send a code to ${user.phone}.` : " Sign in with an account that has a phone number to continue."}
        </p>
        {verificationError && <p role="alert" className="mt-4 text-sm text-red-600">{verificationError}</p>}
        <Button
          onClick={handleVerifyPhone}
          disabled={requestingVerification}
          className="mt-6 h-12 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white disabled:opacity-50"
        >
          {requestingVerification ? "Sending code…" : user.phone ? "Verify phone number" : "Sign in with a phone number"}
        </Button>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="max-w-md mx-auto text-center py-8" data-testid="onboard-done">
        <div className="w-20 h-20 bg-emerald-500 rounded-[2rem] flex items-center justify-center mx-auto mb-8">
          <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>
        </div>
        <Typography variant="h1" className="text-2xl font-black text-slate-900 mb-3">Application received</Typography>
        <p className="text-sm text-slate-600 leading-relaxed mb-8">
          It is pending review. Your listing is not public and travelers cannot see it until we verify you.
        </p>
        {needsRelogin ? (
          <>
            <p role="alert" className="text-xs text-amber-700 mb-4">Please sign in again to open your dashboard.</p>
            <Button onClick={handleRelogin} className="w-full h-12 rounded-xl bg-slate-900 hover:bg-black text-white text-sm font-semibold">Sign in again</Button>
          </>
        ) : (
          <Button onClick={handleContinue} disabled={continuing} className="w-full h-12 rounded-xl bg-slate-900 hover:bg-black text-white text-sm font-semibold disabled:opacity-50">
            {continuing ? "Please wait…" : "Go to Today"}
          </Button>
        )}
      </div>
    );
  }

  if (onboardCheck !== "needed") return spinner;

  const unitLabel = PRICING_UNIT_OPTIONS.find((o) => o.id === pricingUnit)?.label ?? "";

  return (
    <div>
      <header className="mb-6">
        <Typography variant="h1" className="text-xl sm:text-2xl font-black text-slate-900 leading-tight">
          Join <span className="text-emerald-500">Pahari Yatri.</span>
        </Typography>
        <p className="text-slate-500 font-medium mt-1 text-xs sm:text-sm">One screen. Payout and documents come later.</p>
      </header>

      <div className="space-y-6">
        {!hasKnownName && (
          <Input
            label="Your first name"
            name="contactFirstName"
            value={contactFirstName}
            onChange={(e) => setContactFirstName(e.target.value)}
            onBlur={() => markTouched("contactFirstName")}
            placeholder="e.g. Priya"
            error={touched.contactFirstName ? errors.contactFirstName : undefined}
          />
        )}

        <div>
          <p className="block text-[10px] font-black text-slate-400 uppercase tracking-widest pl-2 mb-2">What do you offer?</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Category">
            {CATEGORY_OPTIONS.map((opt) => {
              const on = type === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => pickType(opt.id)}
                  aria-pressed={on}
                  className={`min-h-[44px] px-4 rounded-full text-sm font-semibold border ${on ? "bg-emerald-700 text-white border-emerald-700" : "bg-white text-slate-700 border-slate-300"}`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <FieldError message={touched.type ? errors.type : undefined} />
        </div>

        <Input
          label="Business name"
          name="businessName"
          value={businessName}
          onChange={(e) => setBusinessName(e.target.value)}
          onBlur={() => markTouched("businessName")}
          placeholder="e.g. Everest Travels"
          error={touched.businessName ? errors.businessName : undefined}
        />

        <div>
          <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest pl-2 mb-2">Place</label>
          <LocationAutocomplete
            name="city"
            value={city}
            onChange={(val) => { setCity(val); setLatitude(undefined); setLongitude(undefined); markTouched("city"); }}
            onSelect={(loc) => {
              setCity(loc.name);
              setLatitude(loc.latitude ?? undefined);
              setLongitude(loc.longitude ?? undefined);
              markTouched("city");
            }}
            placeholder="e.g. Kasol, Tosh, Kasauli…"
          />
          <FieldError message={touched.city ? errors.city : undefined} />
        </div>

        {type === "hotel" && (
          <Input label="Number of rooms" name="rooms" type="number" inputMode="numeric" value={rooms} onChange={(e) => setRooms(e.target.value)} onBlur={() => markTouched("rooms")} placeholder="e.g. 6" error={touched.rooms ? errors.rooms : undefined} />
        )}
        {type === "transport" && (
          <Input label="Vehicle" name="vehicle" value={vehicle} onChange={(e) => setVehicle(e.target.value)} onBlur={() => markTouched("vehicle")} placeholder={pricingUnit === "PER_VEHICLE_DAY" ? "e.g. Royal Enfield, Activa" : "e.g. Innova"} error={touched.vehicle ? errors.vehicle : undefined} />
        )}
        {type === "adventure" && (
          <Input label="Treks you do" name="treks" value={treks} onChange={(e) => setTreks(e.target.value)} onBlur={() => markTouched("treks")} placeholder="e.g. Kheerganga, Sar Pass" error={touched.treks ? errors.treks : undefined} />
        )}
        {isAgency && (
          <div>
            <p className="block text-[10px] font-black text-slate-400 uppercase tracking-widest pl-2 mb-2">Regions you sell</p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Regions">
              {REGIONS.map((r) => {
                const on = agencyRegions.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    aria-pressed={on}
                    disabled={!on && agencyRegions.length >= MAX_AGENCY_REGIONS}
                    onClick={() => { setAgencyRegions((cur) => (on ? cur.filter((x) => x !== r.id) : cur.length >= MAX_AGENCY_REGIONS ? cur : [...cur, r.id])); markTouched("agencyRegions"); }}
                    className={`min-h-[44px] px-4 rounded-full text-sm font-semibold border disabled:opacity-40 ${on ? "bg-emerald-700 text-white border-emerald-700" : "bg-white text-slate-700 border-slate-300"}`}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
            <FieldError message={touched.agencyRegions ? errors.agencyRegions : undefined} />
          </div>
        )}

        {type && (
          <>
            <div>
              <p className="block text-[10px] font-black text-slate-400 uppercase tracking-widest pl-2 mb-2">
                Photo (optional){isAgency && !wantsService ? " — shown with your first trip" : ""}
              </p>
              <ImageUploader value={photoUrl || undefined} onChange={(url) => setPhotoUrl(url)} folder="services" shape="square" sizeClassName="h-32 w-32" label="Add a photo" />
            </div>

            <section className="pt-5 border-t border-slate-100 space-y-4" aria-label="First service">
              <div>
                <p className="text-sm font-bold text-slate-900">{isAgency ? "Your first trip (optional)" : "Your first service"}</p>
                <p className="text-xs text-slate-500 mt-0.5">Prefilled for you — change anything.</p>
              </div>
              <Input
                label="Service name"
                name="serviceName"
                value={serviceName}
                onChange={(e) => {
                  const next = e.target.value.slice(0, MAX_SERVICE_NAME);
                  setServiceName(next);
                  setServiceNameEdited(true);
                  // Transport: "Activa scooter rental" / "Royal Enfield bike" is priced per bike per day.
                  if (type === "transport" && !unitEdited) {
                    const unit = defaultsForCategory(undefined, next).unit === "PER_VEHICLE_DAY" ? "PER_VEHICLE_DAY" : "PER_VEHICLE_TRIP";
                    if (unit !== pricingUnit) applyUnit(unit, true); // the vendor is typing the name: never overwrite it
                  }
                }}
                onBlur={() => markTouched("serviceName")}
                placeholder={isAgency ? "e.g. 3-day Kheerganga trip" : "e.g. Riverside room"}
                error={touched.serviceName ? errors.serviceName : undefined}
              />
              {subOptions.length > 0 && (
                <Select
                  label="Sub-category"
                  name="subcategory"
                  value={subOptions.find((o) => o.id === subcategoryId)?.name ?? ""}
                  onChange={(e) => {
                    const hit = subOptions.find((o) => o.name === e.target.value) ?? null;
                    setSubcategoryId(hit?.id ?? null);
                    if (hit && type === "transport") applyUnit(defaultsForCategory(hit.name).unit);
                  }}
                  options={subOptions.map((o) => o.name)}
                />
              )}
              <div className="grid grid-cols-2 gap-4">
                <Input label="Price (₹)" name="price" type="number" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} onBlur={() => markTouched("price")} placeholder="e.g. 1500" error={touched.price ? errors.price : undefined} />
                <Select
                  label="Priced"
                  name="pricingUnit"
                  value={unitLabel}
                  onChange={(e) => {
                    const hit = PRICING_UNIT_OPTIONS.find((o) => o.label === e.target.value);
                    if (hit) { setUnitEdited(true); applyUnit(hit.id); }
                  }}
                  options={PRICING_UNIT_OPTIONS.map((o) => o.label)}
                />
              </div>
              <Input
                label={capacityField.capacityLabel}
                name="capacity"
                type="number"
                inputMode="numeric"
                value={capacity}
                onChange={(e) => { setCapacity(e.target.value); setCapacityEdited(true); }}
                onBlur={() => markTouched("capacity")}
                placeholder={`e.g. ${capacityField.capacityDefault}`}
                error={touched.capacity ? errors.capacity : undefined}
              />
              <p className="text-xs text-slate-500 -mt-2 pl-1">{capacityField.capacityHint}</p>
              {wantsService && (
                <ListingDetailsFields pricingUnit={pricingUnit} value={listingDetails} onChange={setListingDetails} showErrors={showDetailErrors} />
              )}
            </section>
          </>
        )}

        {submitError && (
          <p role="alert" className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg py-2.5 px-3">{submitError}</p>
        )}
        <p className="text-[11px] text-slate-500">
          Signed in as {user.phone ? `+91 ${toNationalDigits(user.phone)}` : "your verified number"}. Your listing stays hidden from travelers until it is verified.
        </p>
      </div>

      {isMounted && createPortal(
        <div className="builder-footer-safe-area fixed bottom-0 left-0 right-0 px-3 sm:px-6 pt-3 sm:pt-6 bg-white/90 backdrop-blur-xl border-t border-slate-100 z-50">
          <div className="max-w-2xl mx-auto px-2 sm:px-4 flex items-center justify-between gap-3 sm:gap-4">
            <Button variant="ghost" onClick={() => router.back()} className="w-fit px-6 sm:px-8 h-12 sm:h-16 rounded-xl sm:rounded-2xl font-semibold text-slate-500 hover:text-slate-900 hover:bg-slate-100 text-sm">
              Exit
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={submitting}
              className="flex-1 h-12 sm:h-16 rounded-xl sm:rounded-2xl text-base sm:text-lg font-semibold bg-slate-900 hover:bg-black text-white shadow-2xl active:scale-[0.98] disabled:opacity-50"
            >
              {submitting ? (
                <div className="flex items-center justify-center gap-3">
                  <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                  <span className="text-sm">Submitting…</span>
                </div>
              ) : "Submit application"}
            </Button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

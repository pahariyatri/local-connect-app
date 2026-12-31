"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import LocalImage from "../../../../components/atoms/Image";
import CoverArt, { realPhoto } from "../../../../components/atoms/CoverArt";
import StarRating from "../../../../components/atoms/StarRating";
import VerifiedBadge from "../../../../components/atoms/VerifiedBadge";
import { Icon } from "../../../../components/atoms/Icon";
import {
  searchDiscoveryServices,
  type DiscoveryService,
} from "@/services/searchService";
import { ApiClientError } from "@/lib/apiClient";
import { sessionTracker } from "@/services/sessionService";
import { addRecentView } from "@/lib/recentlyViewed";
import { capacityLabel, requestHref, servicePriceUnit, formatINRWithSymbol, seatsUnknown } from "@/utils/price";
import { serviceCtaLabel } from "@/utils/bookingLabels";
import { listingDetailLines } from "@/utils/listingDetails";
import { getServiceQuote } from "@/services/catalogService";

export default function ServiceDetailsPage() {
  // T12: dates and guests chosen on Explore go on to the booking page.
  const [carryQuery, setCarryQuery] = useState("");
  const [carryDate, setCarryDate] = useState<string | null>(null);
  const [carryEnd, setCarryEnd] = useState<string | null>(null);
  useEffect(() => {
    const from = new URLSearchParams(window.location.search);
    const keep = new URLSearchParams();
    for (const k of ["date", "endDate", "guests"]) { const v = from.get(k); if (v) keep.set(k, v); }
    const q = keep.toString();
    setCarryQuery(q ? `?${q}` : "");
    setCarryDate(keep.get("date"));
    setCarryEnd(keep.get("endDate"));
  }, []);

  const { id: vendorId, serviceId } = useParams<{
    id: string;
    serviceId: string
  }>();
  const [service, setService] = useState<DiscoveryService | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [failed, setFailed] = useState(false);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [more, setMore] = useState<DiscoveryService[]>([]);
  // T2: the reservation fee for the base price (1 guest / 1 unit), from the
  // same server quote the booking uses. Never a rate, never a guess.
  const [baseFee, setBaseFee] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadService = async () => {
      setLoading(true);
      setFailed(false);
      setNotFound(false);

      try {
        const result = await searchDiscoveryServices({ vendorId, limit: 50 });
        const match = result.services.find(
          (item) => String(item.id) === serviceId,
        );
        if (cancelled) return;
        if (!match) {
          setNotFound(true);
          return;
        }

        setService(match);
        getServiceQuote(match.id, { guests: 1 })
          .then((q) => { if (!cancelled && typeof q.reservationFeeAmount === "number") setBaseFee(q.reservationFeeAmount); })
          .catch(() => undefined);
        setMore(result.services.filter((item) => String(item.id) !== serviceId));
        sessionTracker.track("service_viewed", {
          entityType: "service",
          entityId: String(match.id),
        });
        addRecentView({
          type: "service",
          id: String(match.id),
          title: match.name,
          image: match.thumbnail,
          href: `/vendor/${vendorId}/service/${match.id}`,
        });
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiClientError && error.statusCode === 404) {
          setNotFound(true);
        } else {
          setFailed(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadService();
    return () => {
      cancelled = true;
    };
  }, [vendorId, serviceId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-white">
        <main className="mx-auto max-w-3xl px-4 pt-6 sm:px-6">
          <div className="h-56 animate-pulse rounded-2xl bg-slate-100 sm:h-80" />
          <div className="mt-6 h-7 w-2/3 animate-pulse rounded bg-slate-100" />
          <div className="mt-3 h-4 w-1/2 animate-pulse rounded bg-slate-100" />
        </main>
      </div>
    );
  }

  if (failed || notFound || !service) {
    return (
      <div className="min-h-screen bg-white">
        <main className="mx-auto max-w-xl px-4 pt-12 text-center sm:px-6">
          <h1 className="text-xl font-bold text-slate-900">
            {notFound ? "This service is no longer available." : "Could not load this service."}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            See the stays, rides and guides that are live right now.
          </p>
          <Link
            href="/explore"
            className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white"
          >
            Browse all listings
          </Link>
        </main>
      </div>
    );
  }

  // The API reports null (not a default number) when the partner hasn't set a
  // price — show that honestly rather than formatting null as ₹0.
  const formattedPrice = typeof service.pricing.unitPrice === "number"
    ? formatINRWithSymbol(service.pricing.unitPrice)
    : "Price on request";
  const priceUnit = servicePriceUnit(service.pricing)?.long ?? "per service";
  // Every real owner photo, cover first, no duplicates or placeholders.
  const photos = Array.from(
    new Set([service.thumbnail, ...(service.images || [])].map((x) => realPhoto(x)).filter((x): x is string => !!x)),
  );
  const isStay = /stay|homestay|hotel|room|lodge|cabin|hostel|accommodation/i.test(`${service.category} ${service.pricing?.pricingLabel ?? ""}`);
  // T10 / R2-NEW-11: a taxi whose seats were never set can only be requested.
  const requestOnly = seatsUnknown({ pricingUnit: service.pricing?.pricingUnit, capacity: service.capacity });

  return (
    <div className="min-h-screen bg-white pb-10">

      <main className="mx-auto max-w-3xl px-4 pb-10 pt-4 sm:px-6 sm:pt-6">
        <Link
          href="/explore"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-950"
        >
          <Icon name="arrow-left" className="h-4 w-4" />
          All listings
        </Link>

        <div className="mt-3 aspect-[16/9] overflow-hidden rounded-2xl bg-slate-100 sm:aspect-[2/1]">
          {photos.length > 0 ? (
            <LocalImage
              src={photos[Math.min(photoIdx, photos.length - 1)]}
              alt={service.name}
              className="h-full w-full object-cover"
              loading="eager"
            />
          ) : (
            <CoverArt name={service.vendor.publicName} place={service.location?.city} category={service.category} />
          )}
        </div>
        {photos.length > 1 && (
          <div className="mt-2 flex gap-2 overflow-x-auto pb-1" aria-label="More photos">
            {photos.map((src, i) => (
              <button
                key={src + i}
                type="button"
                onClick={() => setPhotoIdx(i)}
                aria-label={`Photo ${i + 1} of ${photos.length}`}
                aria-pressed={i === photoIdx}
                className={`h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 ${i === photoIdx ? "border-emerald-600" : "border-transparent opacity-80 hover:opacity-100"}`}
              >
                <LocalImage src={src} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
        <section className="pt-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="text-xs font-semibold text-emerald-800">
              {service.category}
            </span>
            {service.vendor.verified && <VerifiedBadge label="Verified partner" />}
            {typeof service.vendor.rating === "number" && (
              <StarRating rating={service.vendor.rating} size="small" />
            )}
          </div>

          <h1 className="mt-2 text-2xl font-bold leading-snug text-slate-950 [text-wrap:balance] [overflow-wrap:anywhere] sm:text-3xl">
            {service.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            by <span className="font-semibold text-slate-800">{service.vendor.publicName}</span>
          </p>

          {service.location.city && (
            <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600">
              <Icon name="map-pin" className="h-4 w-4 shrink-0" />
              <span className="capitalize">{service.location.city}</span>
              {service.location.state && <span>· {service.location.state}</span>}
              {/* T13: the listing's own area pin (not an exact address). */}
              {service.location.latitude != null && service.location.longitude != null && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${service.location.latitude},${service.location.longitude}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="service-area-map"
                  className="ml-1 inline-flex min-h-11 items-center font-semibold text-emerald-700 underline underline-offset-2"
                >
                  Area on map
                </a>
              )}
            </p>
          )}
          {service.location.latitude != null && (
            <p className="text-xs text-slate-500">Ask your host for exact directions once your booking is confirmed.</p>
          )}

          <div className="mt-5 flex flex-wrap items-end justify-between gap-4 border-y border-slate-200 py-4">
            <div>
              <p className="text-xs font-medium text-slate-500">Price</p>
              <p className="mt-0.5 text-xl font-bold text-slate-950">
                {formattedPrice}
                <span className="ml-1.5 text-xs font-medium text-slate-500">
                  {priceUnit}
                </span>
              </p>
              {baseFee != null && !requestOnly && (
                <p className="mt-1 text-xs text-slate-500" data-testid="service-fee">
                  + reservation fee from {formatINRWithSymbol(baseFee)}, paid online when you book. The price above is paid to the host.
                </p>
              )}
            </div>
            {capacityLabel({ pricingUnit: service.pricing?.pricingUnit, capacity: service.capacity }) && (
              <p className="text-sm text-slate-600" data-testid="service-capacity">
                {capacityLabel({ pricingUnit: service.pricing?.pricingUnit, capacity: service.capacity })}
              </p>
            )}
          </div>

          {/* R4-T13: only what the host gave — nothing shown when a listing has no details yet. */}
          {(() => {
            const d = listingDetailLines(service.listingDetails);
            if (!d.checkInOut && !d.road && !d.amenities.length && !d.vehicle.length) return null;
            return (
              <section className="pt-5 space-y-2" data-testid="service-listing-details" aria-label="Good to know">
                {d.checkInOut && (
                  <p className="flex items-center gap-2 text-sm text-slate-700" data-testid="service-checkin"><Icon name="calendar" className="h-4 w-4 shrink-0 text-slate-500" />{d.checkInOut}</p>
                )}
                {d.road && (
                  <p className="flex items-start gap-2 text-sm text-slate-700" data-testid="service-road-access"><Icon name="map-pin" className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />{d.road}</p>
                )}
                {(d.amenities.length > 0 || d.vehicle.length > 0) && (
                  <ul className="flex flex-wrap gap-2 pt-1" data-testid="service-amenities">
                    {[...d.amenities, ...d.vehicle].map((a) => (
                      <li key={a} className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-700">{a}</li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })()}

          {(service.shortDescription || service.description) && (
            <section className="pt-5">
              <h2 className="text-sm font-semibold text-slate-900">About this {isStay ? "stay" : "service"}</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                {service.description || service.shortDescription}
              </p>
            </section>
          )}
          {((service.inclusions?.length ?? 0) > 0 || (service.exclusions?.length ?? 0) > 0) && (
            <section className="grid gap-4 pt-5 sm:grid-cols-2">
              {(service.inclusions?.length ?? 0) > 0 && (
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Included</h2>
                  <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
                    {service.inclusions.map((x) => (
                      <li key={x} className="flex gap-2"><span aria-hidden="true" className="text-emerald-600">✓</span>{x}</li>
                    ))}
                  </ul>
                </div>
              )}
              {(service.exclusions?.length ?? 0) > 0 && (
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Not included</h2>
                  <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
                    {service.exclusions.map((x) => (
                      <li key={x} className="flex gap-2"><span aria-hidden="true" className="text-slate-400">–</span>{x}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}
          {(service.cancellationPolicy || service.termsAndConditions) && (
            <section className="pt-5">
              <h2 className="text-sm font-semibold text-slate-900">Cancellation and house rules</h2>
              {service.cancellationPolicy && (
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">{service.cancellationPolicy}</p>
              )}
              {service.termsAndConditions && (
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-600">{service.termsAndConditions}</p>
              )}
            </section>
          )}
          {more.length > 0 && (
            <section className="pt-6" aria-labelledby="more-from-partner">
              <h2 id="more-from-partner" className="text-sm font-semibold text-slate-900">
                More from {service.vendor.publicName}
              </h2>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {more.map((m) => (
                  <li key={m.id}>
                    <Link
                      href={`/vendor/${vendorId}/service/${m.id}`}
                      className="flex items-center gap-3 rounded-2xl border border-slate-200 p-2.5 hover:border-emerald-300"
                    >
                      <span className="h-14 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                        {realPhoto(m.thumbnail) ? (
                          <LocalImage src={m.thumbnail} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <CoverArt variant="compact" name={m.vendor.publicName} category={m.category} />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold leading-snug text-slate-900 line-clamp-2">{m.name}</span>
                        {typeof m.pricing?.unitPrice === "number" && (
                          <span className="text-xs text-slate-500">
                            {formatINRWithSymbol(m.pricing.unitPrice)} {servicePriceUnit(m.pricing)?.short ?? ""}
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4" aria-labelledby="how-booking-works">
            <h2 id="how-booking-works" className="text-sm font-semibold text-slate-900">{requestOnly ? "How a request works" : "How booking works"}</h2>
            {requestOnly ? (
              /* R2-NEW-11: seats not set — this listing can only be requested. */
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-slate-600" data-testid="request-only-steps">
                <li>Send a request with your date, route and number of passengers.</li>
                <li>Our team checks with {service.vendor.publicName} and other local drivers.</li>
                <li>You hear back in My trip requests. No payment now.</li>
              </ol>
            ) : (
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm text-slate-600">
                <li>{bookingStepCopy(service.pricing?.pricingUnit, isStay)}</li>
                <li>Pay a small reservation fee to send the request.</li>
                <li>{service.vendor.publicName} confirms. If they decline, the reservation fee is refunded in full.</li>
              </ol>
            )}
            {!requestOnly && (
              <p className="mt-1 text-xs text-slate-500">
                <Link href="/terms-conditions" className="inline-flex min-h-11 items-center font-semibold text-emerald-700 underline underline-offset-2">Terms &amp; refunds</Link>
              </p>
            )}
          </section>
          {/* R2-NEW-12: the main button stays in view on every screen size (sticky bar). */}
          <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:shadow-sm" data-testid="service-cta-bar">
            {requestOnly ? (
              /* T10: seats never set — no direct booking, only a request. */
              <Link
                id="service-details-book-cta"
                href={requestHref(service.pricing?.pricingUnit, service.location?.city)}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 sm:w-auto sm:min-w-56"
              >
                Send a request
              </Link>
            ) : (
            <Link
              id="service-details-book-cta"
              href={`/vendor/${vendorId}/book/${service.id}${carryQuery}`}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-700 px-5 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 sm:w-auto sm:min-w-56"
            >
              {serviceCtaLabel({ isStay, isBike: service.pricing?.pricingUnit === "PER_VEHICLE_DAY", date: carryDate, endDate: carryEnd })}
            </Link>
            )}
            {!requestOnly && (
              <p className="mt-1 text-xs text-slate-500">
                <Link href={requestHref(service.pricing?.pricingUnit, service.location?.city)} className="inline-flex min-h-11 items-center font-semibold text-emerald-700 underline underline-offset-2" data-testid="service-request-link">
                  Need something different? Send a request
                </Link>
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

/** "How booking works" step 1, per pricing unit. */
function bookingStepCopy(pricingUnit: string | null | undefined, isStay: boolean): string {
  if (pricingUnit === "PER_VEHICLE_TRIP") return "Choose your pickup date and number of passengers.";
  if (pricingUnit === "PER_VEHICLE_DAY") return "Choose your pickup and return dates and how many bikes.";
  return `Choose your ${isStay ? "check-in and check-out dates" : "date"} and number of guests.`;
}

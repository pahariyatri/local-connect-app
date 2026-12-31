"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import LocalImage from "./components/atoms/Image";
import Reveal from "./components/atoms/Reveal";
import Link from "next/link";
import styles from "./landing.module.css";
import english from "@/dictionaries/en.json";
import { useLocalizationContext } from "@/contexts/LocalizationContext";
import { getVendors } from "@/services/vendorService";
import { getLocations, getServices } from "@/services/catalogService";
import { searchDiscoveryServices } from "@/services/searchService";
import { supplyKind, supplyLabel, emptyCounts, totalCount, type SupplyCounts } from "@/utils/liveSupply";
import { realPhoto } from "./components/atoms/CoverArt";
import RecentlyViewed from "./components/organisms/RecentlyViewed";
import PublicFooter from "./components/organisms/PublicFooter";
import HeroSection from "./components/organisms/HeroSection";
import { trackAppLandingView, trackPortalCtaClick } from "@/lib/analytics";
import { sessionTracker } from "@/services/sessionService";
import { addRecentView } from "@/lib/recentlyViewed";

// ─── Vendor mapping ──────────────────────────────────────────────────────────

/**
 * Places we show on the landing, in search-demand order (Kasol is by far the
 * most searched Parvati name, then the Kheerganga trek, Tosh, Malana and the
 * Kalga/Pulga/Barshaini cluster; Kasauli is the second beachhead). Places that
 * already have a live verified stay are moved to the front and wear that
 * stay's real cover photo; the rest get a branded card, never a stock photo
 * of somewhere else.
 */
const PLACE_PRIORITY = [
  "kasol",
  "kheerganga",
  "tosh",
  "malana",
  "kalga",
  "pulga",
  "barshaini",
  "manikaran",
  "kasauli",
];
const MAX_PLACES = 6;

interface DestinationItem {
  name: string;
  slug: string;
  /** Real cover of a live stay there, or null (branded card). */
  image: string | null;
  /** Live verified listings in this place. */
  liveCount: number;
  /** "2 verified stays · 6 rides" (T15). */
  liveLabel?: string;
}

interface LocalProviderItem {
  id: string;
  name: string;
  /** Undefined when the real `types[0]` value doesn't map to a known label — omit the badge, never guess one. */
  category?: string;
  image: string;
  /** Cover photo of this partner's first live listing, if any. */
  cover?: string | null;
  /** Detail page of the partner's only live listing; partner page otherwise. */
  href?: string;
  place?: string | null;
  isVerified: boolean;
}

// GET /vendors (VendorService.findAll()) returns id/businessName/types/
// isVerified/trustScore/etc. with NO relations loaded — there is no
// location/address field on this response at all (Address belongs to
// Service, not Vendor). Previously this function filled that gap by
// guessing category and location from businessName keyword matching, with
// a literal branch that renamed any vendor whose name matched "palolem"/
// "beach" (leftover seed data) to a fabricated "Spiti Pine & Mudhouse" —
// a fake identity overlaid on a real, possibly-verified vendor record.
// Fixed: only ever show fields traceable to real data; omit what isn't.
function mapBackendVendor(v: any): LocalProviderItem {
  const typeMap: Record<string, string> = {
    hotel: "STAY",
    restaurant: "LOCAL EATS",
    transport: "TRANSPORT",
    adventure: "ADVENTURE",
  };
  const rawType = v.types?.[0]?.toLowerCase();
  const category = typeMap[rawType]; // undefined if unset/unrecognized — the card omits the badge rather than guess one

  const cleanName = (v.businessName || "").trim() || "Local Mountain Partner";

  return {
    id: v.id,
    name: cleanName,
    category,
    image: v.images?.[0] || "",
    isVerified: !!v.isVerified,
  };
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function LandingPage() {
  const { dict } = useLocalizationContext();
  const router = useRouter();
  const copy: typeof english.page.home.landing = {
    ...english.page.home.landing,
    ...dict?.page?.home?.landing,
  };

  const [providersList, setProvidersList] = useState<LocalProviderItem[]>([]);
  const [isProvidersLoading, setIsProvidersLoading] = useState(true);
  const [destinations, setDestinations] = useState<DestinationItem[]>([]);
  const [isDestinationsLoading, setIsDestinationsLoading] = useState(true);

  useEffect(() => {
    trackAppLandingView();
  }, []);

  useEffect(() => {
    if (!dict) return;
    let cancelled = false;
    (async () => {
      try {
        const [response, services] = await Promise.all([
          getVendors(),
          getServices().catch(() => []),
        ]);
        // First live listing per partner: its cover and town make the card
        // recognisable at a glance (real data only; omitted when missing).
        const coverByVendor = new Map<string, { cover: string | null; place: string | null; href?: string }>();
        const liveCount = new Map<string, number>();
        for (const svc of Array.isArray(services) ? services : []) {
          const vid = svc?.vendor?.id;
          if (vid) liveCount.set(vid, (liveCount.get(vid) ?? 0) + 1);
        }
        for (const svc of Array.isArray(services) ? services : []) {
          const vid = svc?.vendor?.id;
          if (!vid || coverByVendor.has(vid)) continue;
          const addr = Array.isArray(svc.addresses) ? svc.addresses.find((x: any) => x?.isPrimary) ?? svc.addresses[0] : null;
          coverByVendor.set(vid, {
            cover: realPhoto(svc.thumbnail || svc.images?.[0]) ,
            place: addr?.city || null,
            // One live listing: open its detail page directly (same page as
            // Explore), so there is no extra partner screen in between.
            href: liveCount.get(vid) === 1 ? `/vendor/${vid}/service/${svc.id}` : undefined,
          });
        }
        // A large-card showcase reads best curated to a few — 3, not the
        // whole directory. Explore is where someone browses all of them.
        if (!cancelled && Array.isArray(response) && response.length > 0) {
          // GET /vendors already returns only publicly visible (verified)
          // vendors; isVerified is kept as a second guard. Agencies that only
          // sell trips are B2B partners, not hosts a traveler meets, so they
          // stay out of this traveler-facing showcase.
          const verifiedOnly = response.filter((v: any) => {
            const types: string[] = Array.isArray(v.types) ? v.types : [];
            const agencyOnly = types.length > 0 && types.every((t) => t === "agency");
            return v.isVerified && !agencyOnly;
          });
          // Partners with a live photo first: a card with a real cover tells
          // a traveller far more than a name and an initial.
          const mapped = verifiedOnly.map((v: any) => ({
            ...mapBackendVendor(v),
            ...(coverByVendor.get(v.id) ?? {}),
          }));
          mapped.sort((x, y) => Number(!!y.cover) - Number(!!x.cover));
          setProvidersList(mapped.slice(0, 3));
        }
      } catch {
        // Backend unavailable or empty
      } finally {
        if (!cancelled) setIsProvidersLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dict]);

  useEffect(() => {
    if (!dict) return;
    let cancelled = false;
    (async () => {
      try {
        const [response, services] = await Promise.all([
          getLocations(),
          getServices().catch(() => []),
        ]);
        if (!cancelled && Array.isArray(response)) {
          // Live verified listings per town (public /service only returns
          // approved listings of verified partners).
          const live = new Map<string, { counts: SupplyCounts; image: string | null }>();
          for (const svc of Array.isArray(services) ? services : []) {
            const addr = Array.isArray(svc?.addresses) ? svc.addresses.find((x: any) => x?.isPrimary) ?? svc.addresses[0] : null;
            const city = String(addr?.city || "").trim().toLowerCase();
            if (!city) continue;
            const cur = live.get(city) ?? { counts: emptyCounts(), image: null };
            // T15: count by kind — a taxi is not a "stay".
            const kind = supplyKind(svc.pricingUnit);
            cur.counts[kind] += 1;
            const photo = realPhoto(svc.thumbnail || svc.images?.[0]);
            if (photo && (!cur.image || (kind === "stay" && cur.counts.stay === 1))) cur.image = photo;
            live.set(city, cur);
          }
          const realDestinations: DestinationItem[] = response
            .filter((loc: any) => PLACE_PRIORITY.includes(String(loc.slug || "").toLowerCase()))
            .map((loc: any) => {
              const slug = String(loc.slug).toLowerCase();
              const hit = live.get(slug) ?? live.get(String(loc.name || "").toLowerCase());
              return { name: loc.name, slug, image: hit?.image ?? null, liveCount: hit ? totalCount(hit.counts) : 0, liveLabel: hit ? supplyLabel(hit.counts) : "" };
            })
            // R2-T11: only places with something to book (no "Explore the area" cards).
            .filter((d: DestinationItem) => d.liveCount > 0)
            .sort(
              (x: DestinationItem, y: DestinationItem) =>
                Number(y.liveCount > 0) - Number(x.liveCount > 0) ||
                PLACE_PRIORITY.indexOf(x.slug) - PLACE_PRIORITY.indexOf(y.slug),
            )
            .slice(0, MAX_PLACES);
          setDestinations(realDestinations);
        }
      } catch {
        // Backend unavailable or empty
      } finally {
        if (!cancelled) setIsDestinationsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [dict]);

  const builderHref = `/builder`;
  // R2-T11: hide a category with nothing bookable (real discovery totals; unknown keeps it).
  const [categoryTotals, setCategoryTotals] = useState<Record<string, number>>({});
  useEffect(() => {
    let cancelled = false;
    Promise.all(copy.categories.map((c: { category: string }) =>
      searchDiscoveryServices({ category: c.category, page: 1, limit: 1 }).then((r) => [c.category, r.total] as const).catch(() => null),
    )).then((rows) => {
      if (cancelled) return;
      const next: Record<string, number> = {};
      rows.forEach((r) => { if (r) next[r[0]] = r[1]; });
      setCategoryTotals(next);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Keep each card's original index: it picks the card's art and colour.
  const categories = copy.categories.map((c: any, idx: number) => ({ ...c, idx })).filter((c: any) => categoryTotals[c.category] !== 0);
  const exploreHref = `/explore`;

  return (
    <div className={styles.landing}>
      <main id="main-content">
        <a className={styles.skip} href="#find-your-stay">
          {copy.skip_to_explore}
        </a>
        <HeroSection
          onSearch={(query) =>
            router.push(
              query
                ? `${exploreHref}?q=${encodeURIComponent(query)}`
                : exploreHref,
            )
          }
          onPlan={() => {
            trackPortalCtaClick("hero_plan", builderHref);
          }}
        />
        <RecentlyViewed className={`${styles.container} pt-8`} />
        <section
          id="find-your-stay"
          className={`${styles.container} ${styles.section}`}
        >
          <Reveal>
            <div className={styles.sectionHead}>
              <div>
                <h2>{copy.section_services}</h2>
              </div>
              <Link className={styles.textLink} href={exploreHref}>
                {copy.all_services}
                <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </Reveal>
          <div className={styles.categoryGrid}>
            {categories.map((c: any, n: number) => { const i = c.idx; return (
              <Reveal key={c.category} delayMs={n * 90}>
                <Link
                  href={`${exploreHref}?category=${c.category}`}
                  className={`${styles.categoryCard} ${styles[`category${i}`]}`}
                >
                  <span className={styles.cardNumber}>
                    {c.detail}
                  </span>
                  <div className={styles.categoryArt} aria-hidden="true">
                    {i === 0 ? (
                      <svg viewBox="0 0 300 180">
                        <path d="M35 145 105 60l70 85M80 92V55h15v18" />
                        <path d="M58 120v45h95v-45M92 165v-38h25v38M175 164l40-105 40 105M190 130h50M205 96h20M215 165v-20" />
                        <circle cx="243" cy="39" r="16" />
                      </svg>
                    ) : i === 1 ? (
                      <svg viewBox="0 0 300 180">
                        <path d="m15 115 68-71 65 65 65-80 75 85M0 168c85-90 135 70 300-15" />
                        <path d="m105 118 10-28h57l15 28v30h-82zM110 118h72M143 93v24" />
                        <circle cx="122" cy="149" r="10" />
                        <circle cx="174" cy="149" r="10" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 300 180">
                        <path d="m25 164 88-133 84 133M80 82l32 15 23-27M155 97l35-50 87 117" />
                        <path
                          d="m123 164 20-26-25-17 21-18"
                          strokeDasharray="5 7"
                        />
                        <circle cx="242" cy="36" r="15" />
                      </svg>
                    )}
                  </div>
                  <div className={styles.cardBottom}>
                    <h3>{c.label}</h3>
                    <span className={styles.circleArrow} aria-hidden="true">
                      ↗
                    </span>
                  </div>
                </Link>
              </Reveal>
            ); })}
          </div>
        </section>

        <section className={`${styles.container}`} id="your-journey">
          <p className="py-2 text-sm text-slate-600">
            Planning several stops?{" "}
            <Link className="inline-flex min-h-11 items-center font-bold text-emerald-700 underline underline-offset-4" href={builderHref} onClick={() => trackPortalCtaClick("journey_plan", builderHref)}>
              Plan a trip
            </Link>
          </p>
        </section>

        <section className={`${styles.container} ${styles.section}`}>
          <Reveal>
            <div className={styles.sectionHead}>
              <div>
                <h2>{copy.section_places}</h2>
              </div>
              <Link className={styles.textLink} href={exploreHref}>{copy.all_places}<span aria-hidden="true">↗</span></Link>
            </div>
          </Reveal>
          {isDestinationsLoading ? (
            <p role="status" className={styles.empty}>
              {copy.finding_places_to_explore}
            </p>
          ) : destinations.length > 0 ? (
            <div className={styles.destinationGrid}>
              {destinations.map((d, i) => (
                <Reveal key={d.slug} delayMs={i * 90}>
                  <Link
                    href={`${exploreHref}?location=${encodeURIComponent(d.name)}`}
                    className={styles.destinationCard}
                    onClick={() => {
                      sessionTracker.track("destination_view", {
                        entityType: "destination",
                        entityId: d.slug,
                        metadata: { destinations: [d.name] },
                      });
                      addRecentView({
                        type: "destination",
                        id: d.slug,
                        title: d.name,
                        image: d.image ?? undefined,
                        href: `${exploreHref}?location=${encodeURIComponent(d.name)}`,
                      });
                    }}
                  >
                    {d.image ? (
                      <LocalImage
                        src={d.image}
                        alt=""
                        className={styles.destinationPhoto}
                      />
                    ) : (
                      <span className={styles.destinationArt} aria-hidden="true">
                        <svg viewBox="0 0 400 160" preserveAspectRatio="none">
                          <path d="M0 160 L0 104 L70 52 L120 92 L190 30 L262 100 L318 62 L400 112 L400 160 Z" />
                          <path d="M0 160 L0 132 L90 96 L170 128 L250 90 L330 126 L400 104 L400 160 Z" />
                        </svg>
                      </span>
                    )}
                    <span className={styles.destinationLabel}>
                      <small>
                        {d.liveCount > 0
                          ? d.liveLabel
                          : copy.explore_the_area}
                      </small>
                      <strong>{d.name}</strong>
                    </span>
                    <span
                      className={styles.destinationArrow}
                      aria-hidden="true"
                    >
                      ↗
                    </span>
                  </Link>
                </Reveal>
              ))}
            </div>
          ) : (
            <div className={styles.empty}>
              <p>{copy.places_unavailable}</p>
              <Link className={styles.textLink} href={exploreHref}>
                {copy.check_the_directory}
              </Link>
            </div>
          )}
        </section>

        <section className={`${styles.container} ${styles.section}`} aria-labelledby="booking-help-title">
          <div className={styles.sectionHead}><h2 id="booking-help-title">Before you book</h2></div>
          <div className={styles.faqs}>
            {copy.faqs.slice(0, 2).map((faq) => (
              <details key={faq.q}>
                <summary>{faq.q}</summary>
                <p>{faq.a}</p>
              </details>
            ))}
          </div>
        </section>

        {(isProvidersLoading || providersList.length > 0) && (
        <section className={`${styles.container} ${styles.localSection}`}>
          <Reveal>
            <div className={styles.localGrid}>
              <div className={styles.localIntro}>
                <h2>{copy.section_locals}</h2>
                <p>{copy.local_short}</p>

              </div>
              <div className={styles.localCopy}>
                <div className={styles.providers}>
                  {isProvidersLoading ? (
                    <p role="status">{copy.finding_local_partners}</p>
                  ) : providersList.length > 0 ? (
                    providersList.map((p) => (
                      <Link
                        href={p.href ?? `/vendor/${p.id}`}
                        key={p.id}
                        className={styles.provider}
                      >
                        {p.cover || p.image ? (
                          <LocalImage
                            src={(p.cover || p.image) as string}
                            alt=""
                            className={styles.providerCover}
                          />
                        ) : (
                          <span className={`${styles.providerCover} ${styles.initial}`} aria-hidden="true">
                            {p.name.charAt(0)}
                          </span>
                        )}
                        <span>
                          <strong>{p.name}</strong>
                          <small>
                            {copy.verified_partner}
                            {p.category ? ` · ${p.category}` : ""}
                            {p.place ? ` · ${p.place}` : ""}
                          </small>
                        </span>
                        <span aria-hidden="true">↗</span>
                      </Link>
                    ))
                  ) : (
                    <p>
                      {copy.locals_unavailable}
                    </p>
                  )}
                </div>
                <Link href={exploreHref} className={styles.textLink}>
                  {copy.meet_local_partners}
                  <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </div>
          </Reveal>
        </section>
        )}

      </main>
      <PublicFooter />
    </div>
  );
}

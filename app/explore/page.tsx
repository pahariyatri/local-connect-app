"use client";

import { useState, useEffect, useRef, useCallback, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Icon, type IconName } from "../components/atoms/Icon";
import LocalImage from "../components/atoms/Image";
import CoverArt, { realPhoto } from "../components/atoms/CoverArt";
import SupportContact from "../components/molecules/SupportContact";
import PublicFooter from "../components/organisms/PublicFooter";
import { searchDiscoveryServices, type DiscoveryService } from "@/services/searchService";
import { sessionTracker } from "@/services/sessionService";
import { useLocalizationContext } from "@/contexts/LocalizationContext";
import english from "@/dictionaries/en.json";
import { exploreToRequestCategory, REQUEST_CATEGORY_LABEL } from "@/services/serviceRequestService";
import styles from "./explore.module.css";
import { servicePriceUnit, formatINRWithSymbol } from "@/utils/price";
import { exploreFilterSummary } from "@/utils/bookingLabels";
import { getLocations, getServices } from "@/services/catalogService";
import { suggestPlace, placesWithSupply, type PlaceSupply } from "@/utils/placeSuggest";

type Category = { id: string; label: string; icon: IconName };
const CATEGORY_ALIASES: Record<string, string> = { accommodation: "stay", stays: "stay", hotel: "stay", transportation: "transport", adventures: "trek", adventure: "trek", food: "restaurant", "food & beverage": "restaurant" };
const normalizeCategory = (value: string) => CATEGORY_ALIASES[value.toLowerCase()] || value.toLowerCase();
const cleanLabel = (value: string) => value.replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "").trim();
const PAGE_SIZE = 12;

function ExplorePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { dict } = useLocalizationContext();
  const copy: typeof english.page.explore.portal = { ...english.page.explore.portal, ...dict?.page?.explore?.portal };
  // The URL is the source of truth from the first render, including Back/Forward.
  const query = searchParams.get("q") || searchParams.get("location") || "";
  const activeCategory = normalizeCategory(searchParams.get("category") || "all");
  // T12: dates, guests and a price cap live in the URL and are carried to the booking page.
  const isoDay = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
  const fDate = isoDay(searchParams.get("date"));
  const fEnd = isoDay(searchParams.get("endDate"));
  const rawGuests = Number(searchParams.get("guests"));
  const fGuests = Number.isInteger(rawGuests) && rawGuests > 1 && rawGuests <= 30 ? rawGuests : 0;
  const rawMax = Number(searchParams.get("maxPrice"));
  const fMax = Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 0;
  const carry = (() => {
    const c = new URLSearchParams();
    if (fDate) c.set("date", fDate);
    if (fDate && fEnd && fEnd > fDate) c.set("endDate", fEnd);
    if (fGuests) c.set("guests", String(fGuests));
    const q = c.toString();
    return q ? `?${q}` : "";
  })();
  const rawPage = Number(searchParams.get("page") || 1);
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const [draft, setDraft] = useState(query);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterSummary = exploreFilterSummary({ date: fDate, endDate: fEnd, guests: fGuests, maxPrice: fMax });
  const [services, setServices] = useState<DiscoveryService[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const categories: Category[] = [
    { id: "all", label: copy.all, icon: "compass" },
    { id: "stay", label: copy.stays, icon: "home" },
    { id: "transport", label: copy.rides, icon: "car" },
    { id: "trek", label: copy.guides, icon: "mountain" },
    { id: "restaurant", label: copy.food, icon: "utensils" },
  ];
  // T11: hide category chips with nothing bookable behind them (real totals from
  // the same discovery query the chip runs). Unknown counts keep the chip.
  const [chipTotals, setChipTotals] = useState<Record<string, number>>({});
  useEffect(() => {
    let cancelled = false;
    Promise.all(["stay", "transport", "trek", "restaurant"].map((id) =>
      searchDiscoveryServices({ category: id, page: 1, limit: 1 }).then((r) => [id, r.total] as const).catch(() => null),
    )).then((rows) => {
      if (cancelled) return;
      const next: Record<string, number> = {};
      rows.forEach((r) => { if (r) next[r[0]] = r[1]; });
      setChipTotals(next);
    });
    return () => { cancelled = true; };
  }, []);
  const visibleCategories = categories.filter((c) => c.id === "all" || c.id === activeCategory || chipTotals[c.id] !== 0);
  // T11: real places for "did you mean" and "places with listings now".
  const [placeNames, setPlaceNames] = useState<string[]>([]);
  const [placeSupply, setPlaceSupply] = useState<PlaceSupply[]>([]);
  const [placeCoords, setPlaceCoords] = useState<Record<string, { lat: number | null; lng: number | null }>>({});
  useEffect(() => {
    let cancelled = false;
    Promise.all([getLocations().catch(() => []), getServices().catch(() => [])]).then(([locs, svcs]) => {
      if (cancelled) return;
      const coords: Record<string, { lat: number | null; lng: number | null }> = {};
      const names: string[] = [];
      for (const l of Array.isArray(locs) ? locs : []) {
        if (!l?.name || l.type === "STATE" || l.type === "DISTRICT") continue;
        names.push(l.name);
        coords[String(l.name).toLowerCase()] = { lat: l.latitude != null ? Number(l.latitude) : null, lng: l.longitude != null ? Number(l.longitude) : null };
      }
      const counts = new Map<string, number>();
      for (const svc of Array.isArray(svcs) ? svcs : []) {
        const addr = Array.isArray(svc?.addresses) ? svc.addresses.find((x: any) => x?.isPrimary) ?? svc.addresses[0] : null;
        const city = String(addr?.city || "").trim();
        if (city) counts.set(city, (counts.get(city) ?? 0) + 1);
      }
      setPlaceNames([...names, ...counts.keys()]);
      setPlaceCoords(coords);
      setPlaceSupply([...counts].map(([name, count]) => ({ name, count, ...(coords[name.toLowerCase()] ?? {}) })));
    });
    return () => { cancelled = true; };
  }, []);
  const didYouMean = query ? suggestPlace(query, placeNames) : null;
  const otherPlaces = placesWithSupply(placeSupply, placeCoords[(didYouMean || query).trim().toLowerCase()] ?? null, didYouMean || query);
  const zeroHelp = (didYouMean || otherPlaces.length > 0) ? (
    <div className="mb-3 space-y-2" data-testid="explore-zero-help">
      {didYouMean && (
        <p className="text-sm text-slate-700">Did you mean{" "}
          <button type="button" className="font-semibold text-emerald-700 underline underline-offset-2" data-testid="explore-did-you-mean" onClick={() => updateUrl({ q: didYouMean, location: null, page: null })}>{didYouMean}</button>?
        </p>
      )}
      {otherPlaces.length > 0 && (
        <div>
          <p className="text-xs text-slate-500 mb-1.5">Places with listings now</p>
          <div className="flex flex-wrap justify-center gap-2">
            {otherPlaces.map((p) => (
              <button key={p.name} type="button" data-testid="explore-place-with-supply" onClick={() => updateUrl({ q: p.name, location: null, category: null, page: null })} className="min-h-11 px-3 rounded-full border border-slate-300 bg-white text-sm font-semibold text-slate-700">
                {p.name} <span className="font-normal text-slate-500">· {p.count}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  ) : null;
  const selected = categories.find(c => c.id === activeCategory);
  const categoryLabel = selected?.label || cleanLabel(activeCategory);
  const title = activeCategory === "transport" ? copy.transport_title : activeCategory === "stay" ? copy.stay_title : activeCategory === "trek" ? copy.guide_title : copy.title;
  const subtitle = activeCategory === "transport" ? copy.transport_subtitle : copy.subtitle;
  const hasFilters = Boolean(query) || activeCategory !== "all" || Boolean(fDate || fGuests || fMax);
  // "Request this service" opens the guided /request journey (same layout as
  // the trip builder), pre-filled from what the traveler searched.
  const requestCategory = exploreToRequestCategory(activeCategory);
  const requestPlace = (searchParams.get("location") || searchParams.get("q") || "").trim();
  const openRequest = (source: "explore_empty" | "explore_footer") => {
    const p = new URLSearchParams({ category: requestCategory, source });
    if (requestPlace) p.set("place", requestPlace);
    if (query.trim()) p.set("q", query.trim());
    router.push(`/request?${p}`);
  };
  // Warm the request page so "Request it" opens without a wait.
  useEffect(() => { router.prefetch("/request"); }, [router]);
  // Old links (?request=open) from the previous popup version.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (searchParams.get("request") === "open") openRequest("explore_empty"); }, []);
  const requestCta = requestCategory === "other"
    ? (requestPlace ? `Request a service in ${requestPlace}` : "Request a service")
    : `Request ${REQUEST_CATEGORY_LABEL[requestCategory].toLowerCase()}${requestPlace ? ` in ${requestPlace}` : ""}`;

  const updateUrl = useCallback((updates: Record<string, string | null>, replace = false) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => { if (value === null || value === "") params.delete(key); else params.set(key, value); });
    const url = `/explore${params.size ? `?${params}` : ""}`;
    if (replace) router.replace(url, { scroll: false }); else router.push(url, { scroll: false });
  }, [searchParams, router]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setDraft(query);
  }, [query]);
  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current); }, []);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setError(false);
    // Do not hold up discovery while an analytics session is being initialized.
    searchDiscoveryServices({
      q: query.trim() || undefined, category: activeCategory === "all" ? undefined : activeCategory, page, limit: PAGE_SIZE,
      dateFrom: fDate || undefined, dateTo: fDate && fEnd > fDate ? fEnd : undefined, travelers: fGuests || undefined, maxPrice: fMax || undefined,
    })
      .then(result => {
        if (cancelled) return;
        setServices(result.services);
        setTotal(result.total);
        setTotalPages(result.totalPages);
        sessionTracker.track("search_performed", { metadata: { q: query.trim() || undefined, category: activeCategory === "all" ? undefined : activeCategory, resultsCount: result.total } });
      })
      .catch(() => { if (!cancelled) { setServices([]); setError(true); } })
      .finally(() => { if (!cancelled) setIsLoading(false); });
    return () => { cancelled = true; };
  }, [query, activeCategory, page, retry, fDate, fEnd, fGuests, fMax]);

  const changeQuery = (value: string) => {
    setDraft(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => updateUrl({ q: value.trim(), location: null, page: null }, true), 350);
  };
  const reset = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    setDraft("");
    router.push(`/explore`, { scroll: false });
  };
  const price = (service: DiscoveryService) => {
    const p = service.pricing;
    if (!Number.isFinite(p.unitPrice) || !p.currency) return copy.view_pricing;
    const amount = p.currency === "INR" ? formatINRWithSymbol(p.unitPrice) : `${p.currency} ${p.unitPrice.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
    const unit = servicePriceUnit(p);
    return `${amount}${unit ? ` / ${unit.short}` : ""}`;
  };

  return <div className={styles.page}>
    <main className={styles.main}>
      <header className={styles.intro}>
        <div><p className={styles.eyebrow}>{copy.eyebrow}</p><h1>{title}</h1><p className={styles.subtitle}>{subtitle}</p></div>
        <Link href={`/builder`} className={styles.planLink}><Icon name="compass" className="w-4 h-4" />{copy.plan_trip}<Icon name="arrow-right" className="w-4 h-4" /></Link>
      </header>
      <section className={styles.toolbar} aria-label={copy.filters}>
        <form role="search" onSubmit={e => { e.preventDefault(); if (debounceRef.current) clearTimeout(debounceRef.current); updateUrl({ q: draft.trim(), location: null, page: null }); if (draft.trim() === query && page === 1) setRetry(n => n + 1); }} className={styles.searchForm}>
          <div className={styles.searchField}><Icon name="search" className="w-5 h-5" /><label className="sr-only" htmlFor="explore-search">{copy.search_label}</label><input id="explore-search" type="search" placeholder={copy.search_placeholder} value={draft} onChange={e => changeQuery(e.target.value)} />{draft && <button type="button" aria-label={copy.clear_search} onClick={() => { if (debounceRef.current) clearTimeout(debounceRef.current); setDraft(""); updateUrl({ q: null, location: null, page: null }); }}><Icon name="close" className="w-4 h-4" /></button>}</div>
          <button className={styles.searchButton} type="submit"><span>{copy.search}</span><Icon name="arrow-right" className="w-4 h-4" /></button>
        </form>
        {/* Category switch in place — keeps the search text, resets to page 1. */}
        <nav aria-label={copy.filters} className={styles.chips} data-testid="explore-category-chips">
          {visibleCategories.map(c => (
            <button
              key={c.id}
              type="button"
              aria-pressed={activeCategory === c.id}
              className={`${styles.chip} ${activeCategory === c.id ? styles.chipActive : ""}`}
              onClick={() => updateUrl({ category: c.id === "all" ? null : c.id, page: null })}
            >
              <Icon name={c.icon} className="w-4 h-4" />{c.label}
            </button>
          ))}
        </nav>
        {/* R2-M8: one "Filters" button + summary line (same pattern as Find partners). */}
        <div className="mt-3">
          <button type="button" onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen} aria-controls="explore-trip-filters"
            data-testid="explore-filters-toggle"
            className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold border ${filterSummary.count ? "bg-emerald-700 text-white border-emerald-700" : "bg-white text-slate-700 border-slate-300"}`}>
            Filters{filterSummary.count ? ` (${filterSummary.count})` : ""}
          </button>
          {!filtersOpen && filterSummary.text && (
            <span className="ml-3 text-xs text-slate-600" data-testid="explore-filters-summary">{filterSummary.text}</span>
          )}
        </div>
        {/* T12: when, how many, and a price cap. Native inputs: no new components or colours. */}
        {filtersOpen && <div id="explore-trip-filters" className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid="explore-trip-filters">
          <label className="flex flex-col text-[11px] font-semibold text-slate-600">From
            <input type="date" min={new Date().toISOString().slice(0, 10)} value={fDate} onChange={(e) => updateUrl({ date: e.target.value || null, endDate: fEnd && e.target.value && fEnd > e.target.value ? fEnd : null, page: null }, true)} data-testid="explore-date" className="mt-1 h-11 rounded-xl border border-slate-300 bg-white px-2 text-sm text-slate-900" />
          </label>
          <label className="flex flex-col text-[11px] font-semibold text-slate-600">To <span className="sr-only">(optional)</span>
            <input type="date" min={fDate || new Date().toISOString().slice(0, 10)} value={fEnd} disabled={!fDate} onChange={(e) => updateUrl({ endDate: e.target.value || null, page: null }, true)} data-testid="explore-end-date" className="mt-1 h-11 rounded-xl border border-slate-300 bg-white px-2 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-400" />
          </label>
          <label className="flex flex-col text-[11px] font-semibold text-slate-600">Guests
            <select value={fGuests || 1} onChange={(e) => updateUrl({ guests: Number(e.target.value) > 1 ? e.target.value : null, page: null }, true)} data-testid="explore-guests" className="mt-1 h-11 rounded-xl border border-slate-300 bg-white px-2 text-sm text-slate-900">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} {n === 1 ? "guest" : "guests"}</option>)}
            </select>
          </label>
          <label className="flex flex-col text-[11px] font-semibold text-slate-600">Price (host&apos;s rate)
            <select value={fMax || 0} onChange={(e) => updateUrl({ maxPrice: Number(e.target.value) > 0 ? e.target.value : null, page: null }, true)} data-testid="explore-max-price" className="mt-1 h-11 rounded-xl border border-slate-300 bg-white px-2 text-sm text-slate-900">
              <option value={0}>Any price</option>
              {[1000, 2000, 3000, 5000, 10000].map((n) => <option key={n} value={n}>Up to {formatINRWithSymbol(n)}</option>)}
            </select>
          </label>
        </div>}
      </section>
      <section className={styles.results} aria-label={copy.results} aria-busy={isLoading}>
        <div className={styles.resultsHeading}><div><h2>{categoryLabel}</h2><p role="status" aria-live="polite">{isLoading ? copy.searching : error ? copy.try_again_short : `${total} ${total === 1 ? copy.result : copy.results_label}${query ? ` · ${query}` : ""}`}</p></div>{hasFilters && <button type="button" className={styles.reset} onClick={reset}><Icon name="close" className="w-3.5 h-3.5" />{copy.reset}</button>}</div>
        {isLoading ? <div className={styles.grid} data-testid="explore-results-grid" aria-hidden="true">{Array.from({length:6},(_,i)=><div key={i} className={styles.skeleton}><div /><span /><span /></div>)}</div> : error ? <div className={styles.empty} data-testid="explore-error-state"><span className={styles.stateIcon}><Icon name="alert-circle" className="w-6 h-6" /></span><h3>{copy.error_title}</h3><p>{copy.error_subtitle}</p><button type="button" className={styles.primary} onClick={() => setRetry(n=>n+1)}>{copy.retry}<Icon name="arrow-right" className="w-4 h-4" /></button></div> : services.length === 0 ? <div className={styles.empty} data-testid="explore-zero-result"><span className={styles.stateIcon}><Icon name={activeCategory === "transport" ? "car" : "search"} className="w-6 h-6" /></span><h3>{requestPlace ? `No verified ${requestCategory === "other" ? "services" : REQUEST_CATEGORY_LABEL[requestCategory].toLowerCase()} in ${requestPlace} yet` : copy.empty_title}</h3>{zeroHelp}<p>Tell us what you need and our team will check with local providers. No payment now.</p><div className="flex flex-col sm:flex-row gap-2 justify-center"><button type="button" className={styles.primary} onClick={() => openRequest("explore_empty")} data-testid="explore-request-cta">{requestCta}<Icon name="arrow-right" className="w-4 h-4" /></button>{hasFilters && <button type="button" onClick={reset} className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700">{copy.clear_filters}</button>}</div><SupportContact variant="inline" heading="Prefer to talk? WhatsApp us" className="mt-4" /></div> : <><p className="mb-3 text-xs text-slate-500" data-testid="explore-fee-note">Prices are paid to the host. A small reservation fee is added when you book, and you see the exact amount before you pay.</p><div className={styles.grid} data-testid="explore-results-grid">{services.map(service => <Link key={service.id} href={`/vendor/${service.vendor.id}/service/${service.id}${carry}`} className={styles.card} data-testid="explore-result-card"><div className={styles.cardImage}>{realPhoto(service.thumbnail) ? <LocalImage src={service.thumbnail} alt="" className={styles.photo} /> : <CoverArt variant="compact" name={service.vendor.publicName} category={service.category} className="absolute inset-0" />}<span className={styles.categoryBadge}>{cleanLabel(service.category)}</span>{service.vendor.verified && <span className={styles.verified} aria-label={copy.verified}><Icon name="check-circle" className="w-4 h-4" /></span>}</div><div className={styles.cardBody}><p className={styles.vendorName}>{service.vendor.publicName}</p><h3>{service.name}</h3><p className={styles.location} data-testid="explore-result-location"><Icon name="map-pin" className="w-3.5 h-3.5" />{service.location.city}</p><div className={styles.cardBottom}><strong>{price(service)}</strong><Icon name="arrow-right" className="w-4 h-4" /></div></div></Link>)}</div><div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-white p-4" data-testid="explore-request-footer"><p className="text-sm text-slate-700">Didn't find what you need here?</p><button type="button" onClick={() => openRequest("explore_footer")} className="min-h-[44px] px-4 rounded-xl border border-emerald-600 text-sm font-semibold text-emerald-800 hover:bg-emerald-50">Request it</button></div>{totalPages>1 && <nav aria-label={copy.pagination} className={styles.pagination}><button type="button" disabled={page<=1} onClick={()=>updateUrl({page:String(page-1)})}><Icon name="arrow-left" className="w-4 h-4" />{copy.previous}</button><span>{page} / {totalPages}</span><button type="button" disabled={page>=totalPages} onClick={()=>updateUrl({page:String(page+1)})}>{copy.next}<Icon name="arrow-right" className="w-4 h-4" /></button></nav>}</>}
      </section>
      <aside className={styles.plannerBanner}><div><span className={styles.bannerIcon}><Icon name="compass" className="w-6 h-6" /></span><h2>{copy.banner_title}</h2></div><Link id="explore-plan-cta" href={`/builder`}>{copy.plan_trip}<Icon name="arrow-right" className="w-4 h-4" /></Link></aside>
    </main>
    <PublicFooter />
  </div>;
}

// useSearchParams() needs a Suspense boundary so the rest of the page can be
// statically prerendered (faster first paint on slow mobile connections).
export default function ExplorePage() {
  return (
    <Suspense fallback={null}>
      <ExplorePageContent />
    </Suspense>
  );
}

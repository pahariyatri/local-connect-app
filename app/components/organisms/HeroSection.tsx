"use client";

import React, { useEffect, useRef, useState } from "react";
import { Icon, type IconName } from "../atoms/Icon";
import Link from "next/link";
import styles from "./HeroSection.module.css";
import english from "@/dictionaries/en.json";
import { useLocalizationContext } from "@/contexts/LocalizationContext";
import { searchLocations, getServices } from "@/services/catalogService";
import { livePlacePicks } from "@/utils/liveSupply";
import type { SelectedLocation } from "@/contexts/TripPlannerContext";

// Matches the debounce used by the Trip Builder's origin typeahead
// (DestinationSelector.tsx) — same backend endpoint, same convention.
/** Most-searched places we serve, one tap to search (no typing on a phone). */
/** Preferred order only; a chip shows only when that place has something to book (R2-T11). */
const QUICK_PICKS = ["Kasol", "Tosh", "Kalga", "Kheerganga", "Kasauli"];
const SEARCH_DEBOUNCE_MS = 250;

export default function HeroSection({
  onSearch,
  onPlan,
}: {
  onSearch: (query?: string) => void;
  onPlan?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [picks, setPicks] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    getServices()
      .then((services) => { if (!cancelled) setPicks(livePlacePicks(services, QUICK_PICKS)); })
      .catch(() => { if (!cancelled) setPicks([]); });
    return () => { cancelled = true; };
  }, []);
  const [suggestions, setSuggestions] = useState<SelectedLocation[]>([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const { dict } = useLocalizationContext();
  const hero = dict?.page?.home?.hero;
  const copy: typeof english.page.home.landing = {
    ...english.page.home.landing,
    ...dict?.page?.home?.landing,
  };
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeqRef = useRef(0);

  useEffect(
    () => () => {
      ++requestSeqRef.current;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );
  const submitSearch = (value?: string) => {
    setOpen(false);
    onSearch((value ?? query).trim());
  };
  const handleChange = (value: string) => {
    setQuery(value);
    setActiveIndex(-1);
    setSuggestions([]);
    const seq = ++requestSeqRef.current;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (value.trim().length < 2) {
      setOpen(false);
      setSearching(false);
      return;
    }
    setOpen(true);
    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const results = await searchLocations(value.trim(), 6);
        if (seq === requestSeqRef.current)
          setSuggestions(Array.isArray(results) ? results : []);
      } catch {
        if (seq === requestSeqRef.current) setSuggestions([]);
      } finally {
        if (seq === requestSeqRef.current) setSearching(false);
      }
    }, SEARCH_DEBOUNCE_MS);
  };
  const pickSuggestion = (location: SelectedLocation) => {
    setQuery(location.name);
    setSuggestions([]);
    setActiveIndex(-1);
    inputRef.current?.blur();
    submitSearch(location.name);
  };
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={styles.heroGrid}>
      <div className={styles.content}>
        <p className={styles.eyebrow}><span />{copy.hero_eyebrow}</p>
        <h1 id="hero-title">{copy.hero_title}<br /><span>{copy.hero_accent}</span></h1>
        <p className={styles.subtitle}>{copy.hero_subtitle}</p>
        <div className={styles.searchWrap}>
          <form
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              if (activeIndex >= 0 && suggestions[activeIndex])
                pickSuggestion(suggestions[activeIndex]);
              else submitSearch();
            }}
            className={styles.search}
          >
            <Icon name="map-pin" className="w-5 h-5 shrink-0" />
            <div className={styles.field}>
              <label htmlFor="landing-destination">
                {copy.hero_search_label}
              </label>
              <input
                id="landing-destination"
                ref={inputRef}
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={open && query.trim().length >= 2}
                aria-controls={
                  open && query.trim().length >= 2
                    ? "landing-suggestions"
                    : undefined
                }
                aria-activedescendant={
                  open && activeIndex >= 0
                    ? `landing-suggestion-${activeIndex}`
                    : undefined
                }
                autoComplete="off"
                value={query}
                onChange={(e) => handleChange(e.target.value)}
                onFocus={() => query.trim().length >= 2 && setOpen(true)}
                onBlur={() => setTimeout(() => setOpen(false), 150)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setOpen(false);
                    setActiveIndex(-1);
                  }
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setOpen(true);
                    setActiveIndex((i) =>
                      Math.min(i + 1, suggestions.length - 1),
                    );
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActiveIndex((i) => Math.max(i - 1, -1));
                  }
                }}
                placeholder={
                  hero?.search_placeholder ||
                  "Try Kasol, Tosh or Parvati Valley"
                }
              />
            </div>
            <button type="submit" aria-label="Explore destinations">
              <span>{copy.explore}</span>
              <Icon name="arrow-right" className="w-4 h-4" />
            </button>
          </form>
          {open && query.trim().length >= 2 && (
            <div className={styles.suggestions}>
              <div
                id="landing-suggestions"
                role="listbox"
                aria-label="Destinations"
              >
                {suggestions.map((loc, i) => (
                  <div
                    id={`landing-suggestion-${i}`}
                    role="option"
                    aria-selected={activeIndex === i}
                    key={loc.id}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pickSuggestion(loc)}
                    className={activeIndex === i ? styles.activeOption : ""}
                  >
                    {loc.name}
                    <span aria-hidden="true">↗</span>
                  </div>
                ))}
              </div>
              {searching && !suggestions.length ? (
                <p role="status">{copy.searching}</p>
              ) : (
                !suggestions.length && (
                  <p role="status">
                    {copy.no_matching_locations_press_explore_to_search}
                  </p>
                )
              )}
            </div>
          )}
          {picks.length > 0 && <div className={styles.quickPicks} aria-label="Places with listings">
            {picks.map((place) => (
              <button key={place} type="button" onClick={() => { setQuery(place); submitSearch(place); }}>
                {place}
              </button>
            ))}
          </div>}
        </div>
        <p className={styles.planLine}>
          Several stops or days in mind?{" "}
          <Link href={`/builder`} onClick={onPlan} className="inline-flex min-h-11 items-center gap-1">
            Plan a trip <Icon name="arrow-right" className="w-4 h-4" />
          </Link>
        </p>
      </div>
      </div>
    </section>
  );
}

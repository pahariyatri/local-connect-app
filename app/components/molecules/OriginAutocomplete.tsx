"use client";

import React, { useEffect, useRef, useState } from "react";
import { searchOriginCities, resolveOriginCity, type OriginSuggestion } from "@/services/catalogService";
import type { SelectedLocation } from "@/contexts/TripPlannerContext";
import { filterOriginCities, nearestOriginCity, type OriginCity } from "@/utils/originCities";

interface OriginAutocompleteProps {
  label?: string;
  name: string;
  placeholder?: string;
  /** Free-text value shown in the field — kept even when it doesn't (yet) match a real suggestion. */
  value: string;
  onChange: (text: string) => void;
  /** Fired when the traveler picks a suggestion — carries structured name/lat/lng. */
  onSelect: (location: SelectedLocation) => void;
  onBlur?: () => void;
  className?: string;
}

type Item = { key: string; label: string; sub?: string; google?: OriginSuggestion; city?: OriginCity };

const newToken = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/**
 * India-wide starting-city picker.
 * - With a Google Places key on the backend: live suggestions through the
 *   server proxy (the key never reaches the client).
 * - Without one (`provider: 'none'`, as on staging today): a built-in list of
 *   common starting cities (utils/originCities). Free text is still accepted.
 * - "Use my current location": browser geolocation → nearest city from that
 *   list, computed on the device. No coordinates leave the browser.
 */
export default function OriginAutocomplete({
  label,
  name,
  placeholder = "Starting city (e.g. Delhi)",
  value,
  onChange,
  onSelect,
  onBlur,
  className = "",
}: OriginAutocompleteProps) {
  const [google, setGoogle] = useState<OriginSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [providerEnabled, setProviderEnabled] = useState(true);
  const [geoState, setGeoState] = useState<"idle" | "locating" | "done" | "denied" | "error">("idle");
  const [geoNote, setGeoNote] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);
  const sessionTokenRef = useRef<string>(newToken());

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const query = value.trim();
    if (query.length < 2 || !providerEnabled) {
      setGoogle([]);
      return;
    }
    const thisRequestId = ++requestIdRef.current;
    setLoading(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const { provider, results } = await searchOriginCities(query, sessionTokenRef.current);
        if (requestIdRef.current !== thisRequestId) return;
        if (provider === "none") {
          setProviderEnabled(false);
          setGoogle([]);
          return;
        }
        setGoogle(Array.isArray(results) ? results : []);
      } catch {
        if (requestIdRef.current === thisRequestId) setGoogle([]);
      } finally {
        if (requestIdRef.current === thisRequestId) setLoading(false);
      }
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [value, providerEnabled]);

  const pickCity = (city: OriginCity, note?: string) => {
    onChange(city.name);
    setOpen(false);
    inputRef.current?.blur();
    setGeoNote(note ?? null);
    onSelect({ id: `city:${city.name}`, name: city.name, slug: null, latitude: city.lat, longitude: city.lng, source: "local" });
  };

  const pickGoogle = async (suggestion: OriginSuggestion) => {
    onChange(suggestion.description);
    setOpen(false);
    setGoogle([]);
    inputRef.current?.blur();
    const resolved = await resolveOriginCity(suggestion.placeId, sessionTokenRef.current);
    sessionTokenRef.current = newToken(); // fresh billing session for the next search
    onSelect({
      id: suggestion.placeId,
      name: resolved?.name ?? suggestion.description,
      slug: null,
      latitude: resolved?.latitude ?? null,
      longitude: resolved?.longitude ?? null,
      source: "external",
    });
  };

  const useMyLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoState("error");
      setGeoNote("Your browser can't share location. Type your city instead.");
      return;
    }
    setGeoState("locating");
    setGeoNote(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { city, km } = nearestOriginCity(pos.coords.latitude, pos.coords.longitude);
        setGeoState("done");
        pickCity(city, km <= 40 ? `Using your location: ${city.name}` : `Nearest listed city: ${city.name} (~${km} km). Change it if that's not right.`);
      },
      (err) => {
        setGeoState(err.code === err.PERMISSION_DENIED ? "denied" : "error");
        setGeoNote(err.code === err.PERMISSION_DENIED ? "Location permission is off. Type your city instead." : "Couldn't get your location. Type your city instead.");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 10 * 60 * 1000 },
    );
  };

  // Google results when available; otherwise (or while they're empty) the built-in list.
  const useGoogle = providerEnabled && google.length > 0;
  const items: Item[] = useGoogle
    ? google.map((g) => ({ key: g.placeId, label: g.description, google: g }))
    : filterOriginCities(value).map((c) => ({ key: c.name, label: c.name, sub: c.state, city: c }));
  const showList = open && !(providerEnabled && loading && value.trim().length >= 2 && google.length === 0 && items.length === 0);

  return (
    <div className={`relative ${className}`}>
      {label && (
        <label htmlFor={name} className="block text-xs font-semibold text-slate-700 pl-1 mb-1.5">
          {label}
        </label>
      )}
      <div className="relative">
        <input
          ref={inputRef}
          id={name}
          name={name}
          type="text"
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          role="combobox"
          aria-expanded={showList}
          aria-controls={`${name}-list`}
          onChange={(e) => { onChange(e.target.value); setOpen(true); setGeoNote(null); }}
          onFocus={() => setOpen(true)}
          onBlur={() => { setTimeout(() => setOpen(false), 150); onBlur?.(); }}
          className="w-full h-14 pl-12 pr-4 bg-white border border-slate-300 rounded-2xl text-base font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-medium shadow-sm focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100 transition-all"
        />
        <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">
          <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="3" /></svg>
        </div>

        {showList && items.length > 0 && (
          <ul
            id={`${name}-list`}
            role="listbox"
            className="absolute top-full left-0 right-0 mt-2 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 max-h-64 overflow-y-auto py-1"
            onMouseDown={(e) => e.preventDefault()}
            data-testid="origin-suggestions"
          >
            {!value.trim() && <li className="px-4 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">Popular starting points</li>}
            {items.map((it) => (
              <li key={it.key} role="option" aria-selected={false}>
                <button
                  type="button"
                  onClick={() => (it.google ? pickGoogle(it.google) : it.city && pickCity(it.city))}
                  className="w-full min-h-[44px] px-4 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-3"
                >
                  <span className="text-sm font-semibold text-slate-800">{it.label}</span>
                  {it.sub && <span className="text-xs text-slate-500">{it.sub}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          onClick={useMyLocation}
          disabled={geoState === "locating"}
          data-testid="origin-use-location"
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-60"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden="true"><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" /></svg>
          {geoState === "locating" ? "Finding you…" : "Use my current location"}
        </button>
        {geoNote && <span className="text-xs text-slate-600" role="status" data-testid="origin-geo-note">{geoNote}</span>}
      </div>
    </div>
  );
}

/**
 * T11 (UX audit 2026-12-31): honest help when a search finds nothing.
 * - "Did you mean Kasol?" for a typo ("kasoll"), matched only against real
 *   place names (location table + towns that have live listings).
 * - "Places with listings now": towns that really have bookable listings,
 *   nearest first when both places have coordinates, otherwise most listings.
 * Nothing here invents supply: counts come from the public service list.
 */

export function editDistance(a: string, b: string): number {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  const prev = Array.from({ length: t.length + 1 }, (_, j) => j);
  for (let i = 1; i <= s.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= t.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (s[i - 1] === t[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[t.length];
}

/** Closest real place name for a misspelt query, or null when the query is fine / nothing is close. */
export function suggestPlace(query: string, placeNames: string[]): string | null {
  const q = query.trim().toLowerCase();
  if (q.length < 3) return null;
  const names = Array.from(new Set(placeNames.map((n) => n.trim()).filter(Boolean)));
  if (names.some((n) => n.toLowerCase() === q)) return null;
  const limit = q.length <= 4 ? 1 : 2;
  let best: { name: string; d: number } | null = null;
  for (const name of names) {
    const d = editDistance(q, name);
    if (d <= limit && (!best || d < best.d)) best = { name, d };
  }
  return best?.name ?? null;
}

export type PlaceSupply = { name: string; count: number; lat?: number | null; lng?: number | null };

const km = (a: PlaceSupply, b: { lat: number; lng: number }) => {
  const R = 6371;
  const dLat = ((b.lat - Number(a.lat)) * Math.PI) / 180;
  const dLng = ((b.lng - Number(a.lng)) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((Number(a.lat) * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

/** Places with live listings, excluding the searched one; nearest first when coordinates exist. */
export function placesWithSupply(places: PlaceSupply[], near?: { lat?: number | null; lng?: number | null } | null, exclude?: string, max = 4): PlaceSupply[] {
  const hasNear = near && near.lat != null && near.lng != null;
  return places
    .filter((p) => p.count > 0 && p.name.toLowerCase() !== (exclude || '').trim().toLowerCase())
    .sort((a, b) => {
      if (hasNear && a.lat != null && b.lat != null) {
        return km(a, near as { lat: number; lng: number }) - km(b, near as { lat: number; lng: number });
      }
      return b.count - a.count || a.name.localeCompare(b.name);
    })
    .slice(0, max);
}

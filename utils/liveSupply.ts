/**
 * T15 (UX audit 2026-12-31): what is actually bookable per place, by kind.
 * The trip builder said "1 verified stay" for Shimla when the only listing
 * there is a taxi. Counts come from the public service list (already gated
 * to approved services of verified vendors by the API) — never invented.
 */

export type SupplyKind = 'stay' | 'ride' | 'activity' | 'other';

export function supplyKind(pricingUnit?: string | null): SupplyKind {
  switch (pricingUnit) {
    case 'PER_ROOM_NIGHT':
    case 'PER_PERSON_NIGHT':
      return 'stay';
    case 'PER_VEHICLE_TRIP':
    case 'PER_VEHICLE_DAY':
      return 'ride';
    case 'PER_PERSON_ACTIVITY':
      return 'activity';
    default:
      return 'other';
  }
}

export type SupplyCounts = Record<SupplyKind, number>;

export const emptyCounts = (): SupplyCounts => ({ stay: 0, ride: 0, activity: 0, other: 0 });

export const totalCount = (c: SupplyCounts) => c.stay + c.ride + c.activity + c.other;

const NOUN: Record<SupplyKind, [string, string]> = {
  stay: ['stay', 'stays'],
  ride: ['ride', 'rides'],
  activity: ['activity', 'activities'],
  other: ['listing', 'listings'],
};

/** "1 verified stay · 2 rides" — only kinds that exist, stays first. Empty string when none. */
export function supplyLabel(c: SupplyCounts): string {
  const parts = (['stay', 'ride', 'activity', 'other'] as SupplyKind[])
    .filter((k) => c[k] > 0)
    .map((k) => `${c[k]} ${NOUN[k][c[k] === 1 ? 0 : 1]}`);
  if (!parts.length) return '';
  parts[0] = `${parts[0].split(' ')[0]} verified ${parts[0].split(' ').slice(1).join(' ')}`;
  return parts.join(' · ');
}

/**
 * R2-T11: Home quick-pick chips = towns that really have bookable listings,
 * in the preferred (search-demand) order first, then by listing count.
 * Reads the public service list (already gated to approved services of
 * verified vendors). Empty when nothing is bookable — no invented chips.
 */
export function livePlacePicks(
  services: { addresses?: { city?: string | null; isPrimary?: boolean | null }[] | null }[],
  preferred: string[],
  max = 5,
): string[] {
  const counts = new Map<string, { name: string; n: number }>();
  for (const svc of Array.isArray(services) ? services : []) {
    const addr = Array.isArray(svc?.addresses) ? svc.addresses.find((x) => x?.isPrimary) ?? svc.addresses[0] : null;
    const city = String(addr?.city || '').trim();
    if (!city) continue;
    const k = city.toLowerCase();
    const cur = counts.get(k) ?? { name: city, n: 0 };
    cur.n += 1;
    counts.set(k, cur);
  }
  const rank = (k: string) => {
    const i = preferred.findIndex((p) => p.toLowerCase() === k);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  return [...counts.entries()]
    .sort(([a, x], [b, y]) => rank(a) - rank(b) || y.n - x.n || a.localeCompare(b))
    .slice(0, max)
    .map(([, v]) => v.name);
}

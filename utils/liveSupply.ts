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

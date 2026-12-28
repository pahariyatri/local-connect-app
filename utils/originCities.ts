/**
 * Common starting cities for Himachal trips, with approximate city-centre
 * coordinates (public geographic facts, not marketplace data).
 *
 * Used when the Google Places proxy is not configured (`provider: 'none'`):
 * the origin field still offers real choices, and "Use my current location"
 * can name the nearest city without any paid geocoding call.
 */
export interface OriginCity {
  name: string;
  state: string;
  lat: number;
  lng: number;
  /** Shown as a quick chip before the traveler types. */
  popular?: boolean;
}

export const ORIGIN_CITIES: OriginCity[] = [
  { name: "Delhi", state: "Delhi", lat: 28.6139, lng: 77.209, popular: true },
  { name: "Chandigarh", state: "Chandigarh", lat: 30.7333, lng: 76.7794, popular: true },
  { name: "Bhuntar (Kullu airport)", state: "Himachal Pradesh", lat: 31.8763, lng: 77.1547, popular: true },
  { name: "Manali", state: "Himachal Pradesh", lat: 32.2432, lng: 77.1892, popular: true },
  { name: "Kasol", state: "Himachal Pradesh", lat: 32.0099, lng: 77.3149 },
  { name: "Kullu", state: "Himachal Pradesh", lat: 31.9579, lng: 77.1095 },
  { name: "Mandi", state: "Himachal Pradesh", lat: 31.7087, lng: 76.9320 },
  { name: "Shimla", state: "Himachal Pradesh", lat: 31.1048, lng: 77.1734 },
  { name: "Dharamshala", state: "Himachal Pradesh", lat: 32.219, lng: 76.3234 },
  { name: "Gurugram", state: "Haryana", lat: 28.4595, lng: 77.0266 },
  { name: "Noida", state: "Uttar Pradesh", lat: 28.5355, lng: 77.391 },
  { name: "Ambala", state: "Haryana", lat: 30.3782, lng: 76.7767 },
  { name: "Ludhiana", state: "Punjab", lat: 30.901, lng: 75.8573 },
  { name: "Amritsar", state: "Punjab", lat: 31.634, lng: 74.8723 },
  { name: "Jalandhar", state: "Punjab", lat: 31.326, lng: 75.5762 },
  { name: "Pathankot", state: "Punjab", lat: 32.2643, lng: 75.6421 },
  { name: "Dehradun", state: "Uttarakhand", lat: 30.3165, lng: 78.0322 },
  { name: "Jaipur", state: "Rajasthan", lat: 26.9124, lng: 75.7873 },
  { name: "Lucknow", state: "Uttar Pradesh", lat: 26.8467, lng: 80.9462 },
  { name: "Ahmedabad", state: "Gujarat", lat: 23.0225, lng: 72.5714 },
  { name: "Mumbai", state: "Maharashtra", lat: 19.076, lng: 72.8777 },
  { name: "Pune", state: "Maharashtra", lat: 18.5204, lng: 73.8567 },
  { name: "Bengaluru", state: "Karnataka", lat: 12.9716, lng: 77.5946 },
  { name: "Hyderabad", state: "Telangana", lat: 17.385, lng: 78.4867 },
  { name: "Chennai", state: "Tamil Nadu", lat: 13.0827, lng: 80.2707 },
  { name: "Kolkata", state: "West Bengal", lat: 22.5726, lng: 88.3639 },
];

const toRad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in km. */
export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

export function nearestOriginCity(lat: number, lng: number): { city: OriginCity; km: number } {
  let best = ORIGIN_CITIES[0];
  let bestKm = Infinity;
  for (const c of ORIGIN_CITIES) {
    const km = distanceKm(lat, lng, c.lat, c.lng);
    if (km < bestKm) { best = c; bestKm = km; }
  }
  return { city: best, km: Math.round(bestKm) };
}

export function filterOriginCities(q: string, limit = 6): OriginCity[] {
  const s = q.trim().toLowerCase();
  if (!s) return ORIGIN_CITIES.filter((c) => c.popular);
  const starts = ORIGIN_CITIES.filter((c) => c.name.toLowerCase().startsWith(s));
  const contains = ORIGIN_CITIES.filter((c) => !c.name.toLowerCase().startsWith(s) && `${c.name} ${c.state}`.toLowerCase().includes(s));
  return [...starts, ...contains].slice(0, limit);
}

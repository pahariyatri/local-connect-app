/** R5-B2B: the optional partner (B2B) price on a service. Pure helpers, no UI. */

/** "" / blank clears it (null); otherwise the number. */
export function partnerPricePayload(raw: string): number | null {
  const t = (raw ?? "").trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** The lowest public price the vendor typed (weekday, weekend), or null when none. */
export function lowestTypedPrice(weekday: string, weekend: string): number | null {
  const nums = [weekday, weekend].map((v) => Number(v)).filter((n, i) => [weekday, weekend][i]?.trim() && Number.isFinite(n) && n > 0);
  return nums.length ? Math.min(...nums) : null;
}

/** Inline error for the field, or undefined when fine. Mirrors the server rule (never above the public price). */
export function partnerPriceError(raw: string, weekday: string, weekend: string): string | undefined {
  const n = partnerPricePayload(raw);
  if (n === null) return raw?.trim() ? "Enter a number." : undefined;
  if (n <= 0) return "Enter a price above 0, or leave it empty.";
  const lowest = lowestTypedPrice(weekday, weekend);
  if (lowest === null) return "Enter the price first.";
  if (n > lowest) return `Partner price cannot be higher than your public price (₹${lowest}).`;
  return undefined;
}

/** What a partner sees in the booking list: the price that will apply, and its name. */
export function partnerPriceLine(s: { publicPrice?: number | null; partnerPrice?: number | null }, fmt: (n: number) => string): string | null {
  if (s.partnerPrice != null) return `Your partner price ${fmt(s.partnerPrice)}`;
  if (s.publicPrice != null) return `Price from ${fmt(s.publicPrice)}`;
  return null;
}

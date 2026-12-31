/**
 * What a traveller's request says in "My requests" (UX audit A3). While the
 * request is still open and at least one local partner said "I can serve
 * this", it reads "Partner replied" instead of "Received". The traveller is
 * never shown who replied or what they quoted; the team follows up with a
 * verified option. Tests: tests/unit/requestStatus.test.mjs.
 */
const OPEN = ["new", "reviewing", "checking_vendors"];

export const PARTNER_REPLIED_LABEL = "Partner replied";
export const PARTNER_REPLIED_BADGE = "bg-emerald-100 text-emerald-800";

export function partnerReplied(r: { status?: string | null; partnerReplies?: number | null } | null | undefined): boolean {
  return !!r && OPEN.includes(String(r.status ?? "")) && Number(r.partnerReplies ?? 0) > 0;
}

/** Whole-rupee price typed by a partner: digits only, 1..10,00,000, else null. */
export function parseOfferPrice(raw: string | null | undefined): number | null {
  const digits = String(raw ?? "").replace(/[₹,\s]/g, "");
  if (!/^\d+$/.test(digits)) return null;
  const n = Number(digits);
  return n >= 1 && n <= 1_000_000 ? n : null;
}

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

// ─── A5: a travel agent sends a request for a client ───────────────────

/** /request?for=client is the agent's version of the request form. */
export function isClientRequest(forParam: string | null | undefined): boolean {
  return forParam === "client";
}

/**
 * The agent's consent box (proposed wording, short; the Terms are not changed).
 * The API still needs consentShareWithVendors = true.
 */
export const AGENT_CONSENT_TEXT =
  "My client agreed that Pahari Yatri may share these trip details with local partners. I have not added their phone number or email.";

/** Shown under the client field and the note field on the agent's form. */
export const CLIENT_CONTACT_WARNING = "Do not add your client's phone number or email. Our team talks to you, not to your client.";

export const CLIENT_LABEL_MAX = 60;

/** Same rule as the API (service-request.service.ts looksLikeContact): an email, or 7+ digits. */
export function looksLikeContact(text: string | null | undefined): boolean {
  const t = String(text ?? "");
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(t)) return true;
  return (t.match(/\d/g) ?? []).length >= 7;
}

/** The extra fields an agent's request sends: source "agent" and, if typed, the client label. */
export function clientRequestFields(clientLabel: string | null | undefined): { source: "agent"; onBehalfOf?: { clientLabel: string } } {
  const label = String(clientLabel ?? "").replace(/\s+/g, " ").trim().slice(0, CLIENT_LABEL_MAX);
  return label ? { source: "agent", onBehalfOf: { clientLabel: label } } : { source: "agent" };
}

/** One line for a "Sent for clients" card: how many partners said they can help. */
export function partnerRepliesLine(n: number | null | undefined): string {
  const k = Number(n ?? 0);
  if (k <= 0) return "No partner reply yet";
  return k === 1 ? "1 partner can help. Our team will contact you." : `${k} partners can help. Our team will contact you.`;
}

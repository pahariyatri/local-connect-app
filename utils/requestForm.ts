/**
 * R5-RQ: the one-screen "Request a service" form. Pure rules, no React, so the
 * unit tests (tests/unit/requestForm.test.mjs) can run them directly.
 *
 * Only two things are needed to send: WHAT and WHERE. Dates are optional
 * ("Not sure yet" is the default). The Send button is the agreement, so the
 * consent flag is never stored in the draft and is sent as true only when the
 * traveller taps Send (or when the page continues that same tap after sign-in).
 */

export type WhatId = "stay" | "transport" | "adventure" | "trip" | "other" | "culinary";

/** Chips on the form. "Food" only appears when a link brought that category in. */
export const WHAT_CHIPS: { id: WhatId; label: string }[] = [
  { id: "stay", label: "Stay" },
  { id: "transport", label: "Cab" },
  { id: "adventure", label: "Trek or activity" },
  { id: "trip", label: "Full trip" },
  { id: "other", label: "Other" },
];

/** API category for a chip. A full trip is an "other" request marked in details. */
export function apiCategory(w: WhatId | null): "stay" | "transport" | "adventure" | "culinary" | "other" {
  if (!w || w === "trip") return "other";
  return w;
}

export const SEND_CONSENT_TEXT = "We share your trip details, not your phone number, with local hosts who can help.";

export interface RequestDraft {
  what: WhatId | null;
  place: string;
  locationId: number | null;
  startDate: string;
  endDate: string;
  /** true = "Not sure yet" (the default). */
  flexibleDates: boolean;
  guests: number;
  rooms: number;
  from: string;
  to: string;
  tripType: "one_way" | "return";
  notes: string;
  contactPreference: "in_app" | "call" | "whatsapp";
  /** Travel agent's label for the client (no phone or email). Optional. */
  clientLabel?: string;
  /** Set only when the traveller tapped Send while signed out; lets us finish that tap after sign-in. */
  sendTapped?: boolean;
  /** Idempotency key, kept so the send finished after sign-in reuses it. */
  idem?: string;
}

export function datesAreOk(startDate: string, endDate: string, today: string): boolean {
  return (!startDate || startDate >= today) && (!endDate || !startDate || endDate >= startDate);
}

export type RequestProblem = "what" | "where" | "dates" | "contact" | null;

/** First thing blocking Send, or null. Dates are optional; notes/label must not hold contact details. */
export function requestProblem(
  d: Pick<RequestDraft, "what" | "place" | "startDate" | "endDate" | "flexibleDates">,
  today: string,
  contactInText: boolean,
): RequestProblem {
  if (!d.what) return "what";
  if (d.place.trim().length < 2) return "where";
  if (!d.flexibleDates && !datesAreOk(d.startDate, d.endDate, today)) return "dates";
  if (contactInText) return "contact";
  return null;
}

export const PROBLEM_TEXT: Record<Exclude<RequestProblem, null>, string> = {
  what: "Choose what you need.",
  where: "Tell us where.",
  dates: "Check the dates: the trip can't start in the past or end before it starts.",
  contact: "Remove the phone number or email first.",
};

/**
 * The API body. consentShareWithVendors is literally true: this is only called
 * from the Send action, so the flag is never pre-sent.
 */
export function buildRequestInput(
  d: RequestDraft,
  ctx: { source: string; searchQuery?: string; idempotencyKey: string; plan?: unknown },
) {
  const details: Record<string, unknown> =
    d.what === "transport" ? { from: d.from.trim() || null, to: d.to.trim() || null, tripType: d.tripType }
    : d.what === "stay" ? { rooms: d.rooms }
    : d.what === "trip" ? { kind: "full_trip" }
    : {};
  if (ctx.plan) details.plan = ctx.plan;
  const hasDates = !d.flexibleDates && !!d.startDate;
  return {
    category: apiCategory(d.what),
    source: ctx.source,
    locationId: d.locationId ?? undefined,
    locationText: d.locationId ? undefined : d.place.trim(),
    searchQuery: ctx.searchQuery || undefined,
    startDate: hasDates ? d.startDate : undefined,
    endDate: hasDates && d.endDate ? d.endDate : undefined,
    flexibleDates: !hasDates,
    guests: d.guests,
    details,
    notes: d.notes.trim() || undefined,
    contactPreference: d.contactPreference,
    consentShareWithVendors: true as const,
    idempotencyKey: ctx.idempotencyKey,
  };
}

/**
 * After sign-in the page returns with ?resume=1. It sends the saved request by
 * itself only if: the traveller had tapped Send (draft.sendTapped), they are
 * now signed in, the form is valid, and it has not already fired. The claim is
 * kept in storage so a refresh or a second render cannot send it twice.
 */
export const AUTO_SEND_KEY = "py_service_request_autosend";

export interface AutoSendInput {
  resume: boolean;
  signedIn: boolean;
  draftSendTapped: boolean;
  problem: RequestProblem;
}

export function canAutoSend(i: AutoSendInput): boolean {
  return i.resume && i.signedIn && i.draftSendTapped && i.problem === null;
}

/** Claim the one automatic send. Returns true the first time only. */
export function claimAutoSend(store: { getItem(k: string): string | null; setItem(k: string, v: string): void }): boolean {
  if (store.getItem(AUTO_SEND_KEY)) return false;
  store.setItem(AUTO_SEND_KEY, "1");
  return true;
}

/** Agent label rules: shown (optional) only on ?for=client; never sent on a traveller request. */
export function showClientLabel(forClient: boolean): boolean {
  return forClient;
}

/** A draft saved by an older version of the form (category/step/consent) or by this one. */
export function normalizeDraft(raw: any, base: RequestDraft): RequestDraft {
  if (!raw || typeof raw !== "object") return base;
  const what: WhatId | null = raw.what ?? raw.category ?? null;
  return {
    ...base,
    ...raw,
    what: what && (WHAT_CHIPS.some((c) => c.id === what) || what === "culinary") ? what : null,
    contactPreference: raw.contactPreference === "call" || raw.contactPreference === "in_app" ? raw.contactPreference : "whatsapp",
    guests: Math.min(30, Math.max(1, Number(raw.guests) || 2)),
    sendTapped: raw.sendTapped === true,
  };
}

/** Places we start with come first in the "Where?" chips; the rest keep their order. */
const PLACE_PRIORITY = ["Kasol", "Tosh", "Kalga", "Pulga", "Barshaini", "Manikaran", "Kheerganga", "Kasauli", "Shimla", "Solan"];
export function orderPlaces<T extends { name: string }>(places: T[]): T[] {
  const rank = (n: string) => { const i = PLACE_PRIORITY.findIndex((p) => p.toLowerCase() === n.toLowerCase()); return i < 0 ? PLACE_PRIORITY.length : i; };
  return places.map((p, i) => ({ p, i })).sort((a, b) => rank(a.p.name) - rank(b.p.name) || a.i - b.i).map((x) => x.p);
}

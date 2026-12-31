/**
 * Carries the phone number between auth screens (login → verify-otp → pin)
 * without putting it in the URL, where it ends up in browser history, Vercel
 * logs, analytics page_location and Referer headers. Session-scoped: cleared
 * when the tab closes. A `?phone=` param from an old link is still honoured.
 */
const KEY = 'py_auth_phone';

export function rememberAuthPhone(phone: string | null | undefined): void {
  if (!phone) return;
  try {
    sessionStorage.setItem(KEY, phone);
  } catch {
    /* storage blocked (private mode) — the screen will ask for the number again */
  }
}

export function recallAuthPhone(fromUrl?: string | null): string {
  if (fromUrl) {
    rememberAuthPhone(fromUrl);
    return fromUrl;
  }
  try {
    return sessionStorage.getItem(KEY) || '';
  } catch {
    return '';
  }
}

/** Name typed on the booking page, carried to the OTP / PIN screens (session-scoped, never in the URL). */
const NAME_KEY = 'py_auth_name';

export function rememberAuthName(name: string | null | undefined): void {
  try {
    if (name && name.trim()) sessionStorage.setItem(NAME_KEY, name.trim().slice(0, 100));
  } catch {
    /* storage blocked */
  }
}

export function recallAuthName(): string {
  try {
    return sessionStorage.getItem(NAME_KEY) || '';
  } catch {
    return '';
  }
}

/**
 * T3 / SEC-M1: the one-time add-a-PIN ticket the API returns when a traveller
 * is signed in straight after the OTP. Stored with the user id it was issued
 * to and only handed back for that same user; cleared on every login and
 * logout (AuthContext). The server also binds it to the user + session, so a
 * leftover copy is useless to anyone else. Never put in a URL.
 */
const PIN_TICKET_KEY = 'py_pin_ticket';
/** R4-PIN: a little under the server's 30 min. localStorage so a new tab still offers it. */
const PIN_TICKET_MS = 29 * 60 * 1000;

function store(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function rememberPinTicket(ticket: string | null | undefined, userId: string | null | undefined): void {
  if (!ticket || !userId) return;
  try {
    store()?.setItem(PIN_TICKET_KEY, JSON.stringify({ ticket, userId, exp: Date.now() + PIN_TICKET_MS }));
  } catch {
    /* storage blocked: the PIN offer just doesn't show */
  }
}

export function recallPinTicket(userId: string | null | undefined): string | null {
  try {
    const raw = store()?.getItem(PIN_TICKET_KEY);
    if (!raw) return null;
    const { ticket, userId: owner, exp } = JSON.parse(raw);
    if (typeof ticket !== 'string' || !(Number(exp) > Date.now()) || !userId || owner !== userId) {
      store()?.removeItem(PIN_TICKET_KEY);
      return null;
    }
    return ticket;
  } catch {
    return null;
  }
}

export function forgetPinTicket(): void {
  try {
    store()?.removeItem(PIN_TICKET_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * R4-PIN: the optional "Set a PIN" offer is shown to a signed-in traveller
 * without a PIN (also after the 30-min ticket has gone: then "Set a PIN"
 * first asks for a fresh SMS code). "Not now" hides it for 30 days.
 */
const PIN_OFFER_DISMISS_KEY = 'py_pin_offer_dismissed';
const PIN_OFFER_DISMISS_MS = 30 * 24 * 60 * 60 * 1000;

export function shouldOfferPin(user: { id?: string; role?: string; hasPin?: boolean } | null | undefined, now = Date.now()): boolean {
  if (!user?.id || user.hasPin !== false || String(user.role ?? '').toLowerCase() !== 'user') return false;
  try {
    const raw = store()?.getItem(PIN_OFFER_DISMISS_KEY);
    const v = raw ? JSON.parse(raw) : null;
    if (v && v.userId === user.id && Number(v.until) > now) return false;
  } catch {
    /* ignore */
  }
  return true;
}

export function dismissPinOffer(userId: string | null | undefined, now = Date.now()): void {
  if (!userId) return;
  try {
    store()?.setItem(PIN_OFFER_DISMISS_KEY, JSON.stringify({ userId, until: now + PIN_OFFER_DISMISS_MS }));
  } catch {
    /* ignore */
  }
}

/** "+91 ******0857" — never the full number on screen. */
export function maskedPhone(phone: string | null | undefined): string {
  const d = String(phone ?? "").replace(/\D/g, "");
  if (d.length < 4) return "your phone";
  return `+${d.length > 10 ? d.slice(0, d.length - 10) : "91"} ******${d.slice(-4)}`;
}

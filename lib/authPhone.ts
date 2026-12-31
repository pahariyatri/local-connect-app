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
/** R2-T3: a little under the server's 24 h. localStorage so a new tab (or a later visit) still offers it. */
const PIN_TICKET_MS = 23 * 60 * 60 * 1000;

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

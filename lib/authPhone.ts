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
 * T3: the one-time PIN-setup ticket the API returns when a traveller is
 * signed in straight after the OTP. Lets "Set a PIN" be offered after the
 * request is sent. Server TTL is 10 minutes; kept a little shorter here.
 * Session-scoped, single-use, can only set a PIN on the caller's own number.
 */
const PIN_TICKET_KEY = 'py_pin_ticket';
const PIN_TICKET_MS = 9 * 60 * 1000;

export function rememberPinTicket(ticket: string | null | undefined): void {
  if (!ticket) return;
  try {
    sessionStorage.setItem(PIN_TICKET_KEY, JSON.stringify({ ticket, exp: Date.now() + PIN_TICKET_MS }));
  } catch {
    /* storage blocked: the PIN offer just doesn't show */
  }
}

export function recallPinTicket(): string | null {
  try {
    const raw = sessionStorage.getItem(PIN_TICKET_KEY);
    if (!raw) return null;
    const { ticket, exp } = JSON.parse(raw);
    if (typeof ticket !== 'string' || !(Number(exp) > Date.now())) {
      sessionStorage.removeItem(PIN_TICKET_KEY);
      return null;
    }
    return ticket;
  } catch {
    return null;
  }
}

export function forgetPinTicket(): void {
  try {
    sessionStorage.removeItem(PIN_TICKET_KEY);
  } catch {
    /* ignore */
  }
}

/**
 * R3-SESSION: the access cookie lives only as long as the access token
 * (15 min, cookie-domain.ts: maxAge = accessTtlSeconds); the refresh cookie
 * lives 30 days. Two client rules made a 15-minute-old session look dead:
 *  - /auth/me was excluded from the silent refresh (every /auth/* path was),
 *    so its 401 made AuthContext call logout(), which revoked the session;
 *  - middleware only looked for the access cookie, so protected pages
 *    redirected to sign-in while a valid refresh cookie was still there.
 * Neither weakens anything server-side: the API still checks every token.
 */

/** Auth endpoints that must never trigger a refresh (sign-in steps, refresh, logout). */
const REFRESHABLE_AUTH_ENDPOINTS = ['/auth/me', '/auth/pin/add'];

export function shouldTrySilentRefresh(endpoint: string): boolean {
  const path = endpoint.split('?')[0];
  if (!path.startsWith('/auth/')) return true;
  return REFRESHABLE_AUTH_ENDPOINTS.includes(path);
}

/** Middleware hint only: an access OR refresh cookie means "may be signed in"; the API decides. */
export function hasSessionCookie(has: (name: string) => boolean, prefix = ''): boolean {
  return has(`${prefix}accessToken`) || has(`${prefix}refreshToken`);
}

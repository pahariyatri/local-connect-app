/**
 * Which app-wide chrome a route gets. Pure so it can be unit tested
 * (tests/unit/routeChrome.test.mjs) and shared by RouteChrome.tsx.
 */

/**
 * Service detail, booking-request, payment and checkout screens own the
 * bottom of the viewport (sticky "Choose dates" / Continue / Pay CTA). The
 * fixed mobile tab bar covered that button for signed-in travellers
 * (UX audit M1), so it is hidden there.
 */
export function isTransactionRoute(pathname: string): boolean {
    return (
        /^\/checkout(\/|$)/.test(pathname) ||
        /^\/vendor\/[^/]+\/(service|book)\//.test(pathname) ||
        /^\/bookings\/[^/]+\/(payment|summary)(\/|$)/.test(pathname)
    );
}

/**
 * The traveller booking flow: service detail, booking request, payment,
 * checkout and the traveller's own bookings. The header hides its
 * "Become a Partner" vendor link here (UX audit M7).
 */
export function isTravelerBookingRoute(pathname: string): boolean {
    return isTransactionRoute(pathname) || /^\/bookings(\/|$)/.test(pathname);
}

export function isAuthRoute(pathname: string): boolean {
    return /^\/auth(\/|$)/.test(pathname);
}

export function showBottomNav(pathname: string): boolean {
    return !isAuthRoute(pathname) && !/^\/builder(\/|$)/.test(pathname) && !isTransactionRoute(pathname);
}

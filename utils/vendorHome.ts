/**
 * Where each kind of signed-in user lands, and which tabs a vendor sees
 * (UX audit H1, H5, A1). Pure so it can be unit tested
 * (tests/unit/vendorHome.test.mjs) and shared by the auth pages, the vendor
 * hub, Header, BottomNavigation and AccountMenu.
 *
 *  - Admin            → /admin/dashboard (unchanged)
 *  - Host (stay, taxi, activity) → /vendor/today: requests first, then today's
 *    guests and availability. Tabs: Today, Bookings, Calendar, Services.
 *  - Travel agent (vendor whose only type is "agency") → /vendor/requests.
 *    Tabs: Requests, Partners, Find partners. Never the homestay pieces
 *    ("units left", "Add your first service").
 *  - A return link (booking in progress, protected page) always wins.
 *
 * The role alone cannot tell a host from an agent (both are "Vendor"), so the
 * login sends every vendor to /vendor/dashboard, a small hub that reads the
 * vendor record once and replaces itself with the right home.
 */

export type VendorKind = "host" | "agency";

const VENDOR_ROLE = /vendor|host|broker/i;

export function isVendorRole(role: string | null | undefined): boolean {
  return VENDOR_ROLE.test(role || "");
}

/** Agency = a vendor that only sells trips. A homestay that also sells trips stays a host. */
export function vendorKindOf(types: readonly string[] | null | undefined): VendorKind {
  const t = (types ?? []).map((x) => String(x).toLowerCase());
  return t.length > 0 && t.every((x) => x === "agency") ? "agency" : "host";
}

export function vendorHome(kind: VendorKind | null | undefined): string {
  return kind === "agency" ? "/vendor/requests" : "/vendor/today";
}

/** Same rule the auth pages always used: only a same-site path, else "/". */
export function safeRedirect(raw: string | null | undefined): string {
  if (!raw) return "/";
  let decoded = raw;
  try { decoded = decodeURIComponent(raw); } catch { return "/"; }
  if (!decoded.startsWith("/") || decoded.startsWith("//")) return "/";
  return decoded;
}

/** Where to go after sign-in. An explicit return link wins for every role. */
export function postLoginDestination(role: string | null | undefined, redirectTo: string | null | undefined): string {
  const target = safeRedirect(redirectTo);
  if (target !== "/") return target;
  if (role === "Admin") return "/admin/dashboard";
  if (isVendorRole(role)) return "/vendor/dashboard";
  return "/";
}

export type VendorTab = "today" | "bookings" | "calendar" | "services" | "requests" | "partners" | "find";

export interface VendorNavItem {
  id: VendorTab;
  href: string;
  label: string;
}

export function vendorNav(kind: VendorKind | null | undefined): VendorNavItem[] {
  if (kind === "agency") {
    return [
      { id: "requests", href: "/vendor/requests", label: "Requests" },
      { id: "partners", href: "/vendor/partnerships", label: "Partners" },
      { id: "find", href: "/vendor/partnerships/add", label: "Find partners" },
    ];
  }
  return [
    { id: "today", href: "/vendor/today", label: "Today" },
    { id: "bookings", href: "/vendor/bookings", label: "Bookings" },
    { id: "calendar", href: "/vendor/calendar", label: "Calendar" },
    { id: "services", href: "/vendor/services", label: "Services" },
  ];
}

/** Which tab is lit. `search` is window.location.search ("?view=calendar"). */
export function activeVendorTab(pathname: string, search = ""): VendorTab | null {
  if (/^\/vendor\/(today|dashboard)(\/|$)/.test(pathname)) return "today";
  if (/^\/vendor\/calendar(\/|$)/.test(pathname)) return "calendar";
  if (/^\/vendor\/bookings(\/|$)/.test(pathname)) return /(^|[?&])view=calendar(&|$)/.test(search) ? "calendar" : "bookings";
  if (/^\/vendor\/services(\/|$)/.test(pathname)) return "services";
  if (/^\/vendor\/requests(\/|$)/.test(pathname)) return "requests";
  if (/^\/vendor\/partnerships\/add(\/|$)/.test(pathname)) return "find";
  if (/^\/vendor\/partnerships(\/|$)/.test(pathname)) return "partners";
  return null;
}

/**
 * The three numbers on a travel agent's home (A1, round 2 NEW-5): active
 * partners, requests near you that you have not answered yet ("Waiting for
 * you" — exactly the cards still showing "I can serve this"), and requests
 * you replied "I can serve this" to. Partner invitations waiting for your
 * answer are counted separately (`invites`), shown under Partners. Counts of
 * real rows only; `requests` is the open list GET /service-requests/vendor/open
 * returns, so a closed request is never counted.
 */
export function agentHomeCounts(
  partnerships: Array<{ status?: string; direction?: string }>,
  requests: Array<{ myAnswer?: { canServe?: boolean } | null }>,
): { partners: number; invites: number; waiting: number; replies: number } {
  return {
    partners: partnerships.filter((p) => p.status === "Active").length,
    invites: partnerships.filter((p) => p.status === "Pending" && p.direction === "received").length,
    waiting: requests.filter((r) => !r.myAnswer).length,
    replies: requests.filter((r) => r.myAnswer?.canServe === true).length,
  };
}

/**
 * "Verified" on any page means one thing (founder decision, 1 Jan 2027):
 * the Pahari Yatri team set it by hand in admin after talking to the vendor
 * and agreeing prices. It is never automatic and never hardcoded.
 *
 * The API sends it as:
 *   - verificationStatus ("VERIFIED" only when an admin set it), or
 *   - isVerified on public projections (PublicVendorDto: true only when
 *     isVerified AND verificationStatus = VERIFIED, see the API's
 *     isPublicVendor), or
 *   - vendor.verified on discovery results (same rule).
 * Tests: tests/unit/verified.test.mjs.
 */
export function isAdminVerified(
  v: { verificationStatus?: string | null; isVerified?: boolean | null; verified?: boolean | null } | null | undefined,
): boolean {
  if (!v) return false;
  // verificationStatus is authoritative: only admin paths write it (API public-visibility.ts).
  if (v.verificationStatus) return v.verificationStatus === "VERIFIED";
  return v.isVerified === true || v.verified === true;
}

/**
 * Pre-built profiles carry an honest note in their description, e.g.
 * "…, listed by Pahari Yatri from public information." It must stay visible
 * even where the description is cut to two lines, so it is shown on its own
 * line. Returns that note, or null for an ordinary description.
 */
export function publicInfoNote(description: string | null | undefined): string | null {
  const m = /\b(?:listed|prepared) by Pahari Yatri from ([^.;)]+)/i.exec(String(description ?? ""));
  return m ? `Listed by Pahari Yatri from ${m[1].trim()}.` : null;
}

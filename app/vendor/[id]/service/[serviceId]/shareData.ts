import { API_BASE_URL } from "@/utils/constants";
import { servicePriceUnit } from "@/utils/price";

/** Just what a share card needs; null when the listing is not public. */
export type ShareService = {
  name: string;
  vendor: string;
  city: string;
  category: string;
  summary: string;
  price: number | null;
  unit: string;
  thumbnail: string | null;
  /** Admin-set verification of the vendor (discovery vendor.verified). */
  verified: boolean;
};

/**
 * Server-side read of one public listing for metadata and the share image.
 * Uses the same public discovery endpoint as the page (approved listings of
 * verified partners only), cached for 10 minutes.
 */
export async function getShareService(vendorId: string, serviceId: string): Promise<ShareService | null> {
  try {
    const res = await fetch(
      `${API_BASE_URL}/discovery/services?vendorId=${encodeURIComponent(vendorId)}&limit=50`,
      { next: { revalidate: 600 } },
    );
    if (!res.ok) return null;
    const body = await res.json();
    const list = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : [];
    const s = list.find((x: { id: unknown }) => String(x.id) === String(serviceId));
    if (!s) return null;
    const thumb: string | undefined = s.thumbnail;
    return {
      name: String(s.name ?? ""),
      vendor: String(s.vendor?.publicName ?? ""),
      city: String(s.location?.city ?? ""),
      category: String(s.category ?? ""),
      summary: String(s.shortDescription || s.description || "").replace(/\s+/g, " ").trim(),
      price: typeof s.pricing?.unitPrice === "number" ? s.pricing.unitPrice : null,
      unit: s.pricing ? servicePriceUnit(s.pricing)?.long ?? "" : "",
      thumbnail: thumb && !thumb.endsWith("/images/destination-placeholder.jpg") ? thumb : null,
      verified: s.vendor?.verified === true,
    };
  } catch {
    return null;
  }
}

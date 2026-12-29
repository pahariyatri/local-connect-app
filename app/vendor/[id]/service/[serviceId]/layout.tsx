import type { Metadata } from "next";
import { getShareService } from "./shareData";

/**
 * Per-listing title, description, canonical and share card, so a stay link
 * sent on WhatsApp/X shows that stay's own photo and name instead of the
 * sitewide default. The page itself stays a client component.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string; serviceId: string }>;
}): Promise<Metadata> {
  const { id, serviceId } = await params;
  const s = await getShareService(id, serviceId);
  const path = `/vendor/${id}/service/${serviceId}`;
  if (!s) return { alternates: { canonical: path } };

  const place = s.city ? ` in ${s.city}` : "";
  const title = `${s.name}${s.name.toLowerCase().includes(s.city.toLowerCase()) ? "" : place} | Pahari Yatri`;
  const description = (
    s.summary || `${s.category} by ${s.vendor}${place}, a verified local partner on Pahari Yatri.`
  ).slice(0, 158);

  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default function ServiceLayout({ children }: { children: React.ReactNode }) {
  return children;
}

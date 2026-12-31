import { ImageResponse } from "next/og";
import { getShareService } from "./shareData";

export const alt = "Listing on Pahari Yatri";
export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";
export const runtime = "nodejs";

/**
 * Share card for one listing: its own cover photo, name, place and a
 * "Verified local partner" line. Rendered on our domain, so the card keeps
 * working after the photo's short-lived storage link expires.
 */
export default async function Image({ params }: { params: Promise<{ id: string; serviceId: string }> }) {
  const { id, serviceId } = await params;
  const s = await getShareService(id, serviceId);
  let photo: string | null = null;
  if (s?.thumbnail) {
    try {
      const r = await fetch(s.thumbnail);
      const type = r.headers.get("content-type") || "";
      if (r.ok) {
        let buf: Buffer = Buffer.from(await r.arrayBuffer());
        let mime = type;
        // The image renderer reads png/jpeg only; our covers are webp, so
        // convert (sharp ships with Next). Without it: branded card, no photo.
        if (!/image\/(png|jpe?g)/.test(type)) {
          const sharp = (await import("sharp")).default;
          buf = await sharp(buf).resize(1200, 630, { fit: "cover" }).jpeg({ quality: 80 }).toBuffer();
          mime = "image/jpeg";
        }
        photo = `data:${mime};base64,${buf.toString("base64")}`;
      }
    } catch {
      photo = null;
    }
  }
  const price =
    s?.price != null ? `From ₹${s.price.toLocaleString("en-IN")}${s.unit ? ` ${s.unit}` : ""}` : "Price on request";

  const card = new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: "linear-gradient(135deg, #064e3b 0%, #0f766e 100%)",
          fontFamily: "sans-serif",
        }}
      >
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" width={1200} height={630} style={{ position: "absolute", inset: 0, objectFit: "cover" }} />
        )}
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            background: "linear-gradient(180deg, rgba(0,0,0,0.05) 25%, rgba(0,0,0,0.88) 100%)",
          }}
        />
        <div style={{ position: "absolute", left: 60, right: 60, bottom: 52, display: "flex", flexDirection: "column", color: "white" }}>
          <div style={{ display: "flex", fontSize: 26, fontWeight: 700, color: "#a7f3d0", letterSpacing: 2, textShadow: "0 2px 8px rgba(0,0,0,0.7)" }}>
            {`${s?.vendor ? s.vendor.toUpperCase() : ""}${s?.verified ? `${s?.vendor ? " · " : ""}VERIFIED LOCAL PARTNER` : ""}`}
          </div>
          <div style={{ display: "flex", fontSize: 64, fontWeight: 700, textShadow: "0 2px 12px rgba(0,0,0,0.6)", lineHeight: 1.1, marginTop: 10 }}>
            {s?.name ?? "Local stays, rides and guides"}
          </div>
          <div style={{ display: "flex", fontSize: 30, marginTop: 16, opacity: 0.92 }}>
            {`${price}  ·  app.pahariyatri.com`}
          </div>
        </div>
      </div>
    ),
    { ...size },
  );
  // JPEG keeps the card well under WhatsApp's preview size limit (PNG of a
  // photo is ~1.4 MB). If conversion fails, serve the PNG as is.
  const png = Buffer.from(await card.arrayBuffer());
  try {
    const sharp = (await import("sharp")).default;
    const jpg = await sharp(png).jpeg({ quality: 78, mozjpeg: true }).toBuffer();
    return new Response(new Uint8Array(jpg), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    });
  } catch (e) {
    console.error("[og] jpeg conversion failed", e);
    return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
  }
}

/**
 * Branded cover for a listing that has no real photo yet.
 *
 * Deliberately NOT a stock photo: a picture of some other homestay or taxi
 * would read as this listing's photo (a fabricated claim). Instead it shows
 * the listing's own name and place on a category-tinted mountain backdrop,
 * plus an honest "Photos coming soon" note. Replaced automatically as soon as
 * the owner uploads a real photo (callers render it only when there is none).
 */

/** The API sends this shared placeholder when a listing has no photo. */
const API_PLACEHOLDER = "/images/destination-placeholder.jpg";

/** A real owner photo URL, or null when there is none (empty or the shared placeholder). */
export function realPhoto(src?: string | null): string | null {
  if (!src || src.endsWith(API_PLACEHOLDER)) return null;
  return src;
}

type Tone = { from: string; to: string; ridge: string };

const TONES: Record<string, Tone> = {
  stay: { from: "#064e3b", to: "#0f766e", ridge: "#34d399" },
  adventure: { from: "#1e3a8a", to: "#0369a1", ridge: "#7dd3fc" },
  transport: { from: "#3f3f46", to: "#475569", ridge: "#cbd5e1" },
  food: { from: "#7c2d12", to: "#b45309", ridge: "#fcd34d" },
};

function toneFor(category?: string): Tone {
  const c = (category || "").toLowerCase();
  if (/trek|adventure|guide|raft|camp|activity/.test(c)) return TONES.adventure;
  if (/transport|taxi|cab|vehicle/.test(c)) return TONES.transport;
  if (/food|meal|cafe|restaurant|culinary|dining/.test(c)) return TONES.food;
  return TONES.stay;
}

type Props = {
  name: string;
  place?: string | null;
  category?: string | null;
  className?: string;
  /** compact = card/thumbnail (name only); full = hero (name, place, note). */
  variant?: "compact" | "full";
};

export default function CoverArt({ name, place, category, className, variant = "full" }: Props) {
  const tone = toneFor(category ?? undefined);
  const compact = variant === "compact";
  return (
    <div
      className={`relative isolate flex h-full w-full flex-col justify-end overflow-hidden ${className ?? ""}`}
      style={{ background: `linear-gradient(160deg, ${tone.from}, ${tone.to})` }}
      data-testid="cover-art"
      role="img"
      aria-label={`${name}${place ? `, ${place}` : ""}: photos coming soon`}
    >
      <svg
        viewBox="0 0 400 160"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 w-full"
        aria-hidden="true"
      >
        <path d="M0 160 L0 95 L60 55 L105 85 L170 25 L230 80 L280 50 L340 90 L400 60 L400 160 Z" fill={tone.ridge} opacity="0.18" />
        <path d="M0 160 L0 120 L80 85 L140 115 L210 70 L270 110 L330 85 L400 105 L400 160 Z" fill="#000" opacity="0.18" />
      </svg>
      <div className={`relative z-10 ${compact ? "p-3" : "p-4 sm:p-6"}`}>
        <p className={`font-semibold leading-tight text-white ${compact ? "line-clamp-2 text-sm" : "text-lg sm:text-2xl"}`}>{name}</p>
        {!compact && place && <p className="mt-1 text-sm text-white/80">{place}</p>}
        {!compact && <p className="mt-2 text-[11px] font-medium uppercase tracking-wide text-white/60">Photos coming soon</p>}
      </div>
    </div>
  );
}

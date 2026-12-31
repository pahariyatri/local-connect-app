/**
 * Title-case a place name for display.
 *
 * Destination values reach the UI from several sources — typed input, URL
 * params, and the backend's lower-cased `address.city` — so the trip summary
 * could render "Delhi → manali" (PY-037). Display-only: the underlying value
 * is left untouched so discovery lookups keep matching.
 */
export function toTitleCase(value: string | null | undefined): string {
    if (!value) return "";
    return value
        .toLowerCase()
        .replace(/\b[\p{L}]/gu, (c) => c.toUpperCase());
}

/** True when a display name is a real name, not empty or the "User" placeholder AuthContext uses. */
export function hasRealName(name?: string | null): boolean {
    const trimmed = (name || "").trim();
    return !!trimmed && trimmed.toLowerCase() !== "user" && /\p{L}/u.test(trimmed);
}

function firstGrapheme(word: string): string {
    const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment(s: string): Iterable<{ segment: string }> } }).Segmenter;
    if (Seg) {
        for (const { segment } of new Seg(undefined, { granularity: "grapheme" }).segment(word)) return segment;
    }
    return Array.from(word)[0] ?? "";
}

/**
 * The one avatar rule (UX audit M10): initials of the user's name — first
 * letter of the first and last word ("Pankaj Kumar" -> "PK", "Asha" -> "A")
 * — or "" when there is no real name, in which case callers show a neutral
 * person icon (UserAvatar does this). Never phone digits, never a made-up
 * placeholder such as "US" (from "User") or "YA" (from "Yatri").
 */
export function avatarInitials(name?: string | null): string {
    if (!hasRealName(name)) return "";
    const words = (name || "").trim().split(/\s+/).filter((w) => /\p{L}/u.test(w));
    if (words.length === 0) return "";
    const first = firstGrapheme(words[0]);
    const last = words.length > 1 ? firstGrapheme(words[words.length - 1]) : "";
    return (first + last).toLocaleUpperCase("en-IN");
}

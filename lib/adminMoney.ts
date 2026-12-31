/**
 * Admin money line (UX round 2 NEW-9): booking.totalAmount is the HOST price;
 * the traveller pays host price + reservation fee. Say both, never "Total"
 * alone. `fmt` is utils/price formatINRWithSymbol (passed in so this file has
 * no imports and runs under node --test).
 */
export function bookingMoneyLine(
    hostPrice: number | string | null | undefined,
    fee: number | string | null | undefined,
    fmt: (v: number | string | null | undefined) => string,
): string {
    const host = Number(hostPrice);
    if (hostPrice == null || hostPrice === "" || !Number.isFinite(host)) return "Host price —";
    const f = Number(fee ?? 0);
    if (!Number.isFinite(f) || f <= 0) return `Host price ${fmt(host)} · No online fee`;
    const total = (Math.round(host * 100) + Math.round(f * 100)) / 100;
    return `Host price ${fmt(host)} · Fee ${fmt(f)} · Traveller total ${fmt(total)}`;
}

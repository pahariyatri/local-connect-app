/**
 * Admin review queue (UX audit P6): vendors waiting for verification and
 * services waiting for approval, in one list grouped by vendor.
 */
export type QueueVendor = { id: string; businessName: string; isVerified: boolean; verificationStatus?: string; createdAt: string; type?: string };
export type QueueService = { id: number; name: string; createdAt: string; vendor?: { id: string; businessName: string } };

export type ReviewGroup<V extends QueueVendor, S extends QueueService> = {
    key: string;
    name: string;
    /** The vendor record, when it is in the admin vendor list. */
    vendor: V | null;
    /** The vendor itself is waiting for verification. */
    vendorPending: boolean;
    services: S[];
    /** Oldest wait in this group (ms), for ordering. */
    since: number;
};

const ts = (d?: string) => {
    const t = d ? new Date(d).getTime() : NaN;
    return Number.isFinite(t) ? t : Number.MAX_SAFE_INTEGER;
};

export function buildReviewGroups<V extends QueueVendor, S extends QueueService>(
    pendingVendors: V[],
    pendingServices: S[],
    allVendors: V[],
): ReviewGroup<V, S>[] {
    const groups = new Map<string, ReviewGroup<V, S>>();
    const byId = new Map(allVendors.map((v) => [v.id, v]));
    for (const v of pendingVendors) {
        groups.set(v.id, { key: v.id, name: v.businessName, vendor: v, vendorPending: true, services: [], since: ts(v.createdAt) });
    }
    for (const s of pendingServices) {
        const vid = s.vendor?.id;
        const key = vid || `service-${s.id}`;
        let g = groups.get(key);
        if (!g) {
            const v = vid ? byId.get(vid) ?? null : null;
            g = {
                key,
                name: v?.businessName || s.vendor?.businessName || "Unknown vendor",
                vendor: v,
                vendorPending: false,
                services: [],
                since: Number.MAX_SAFE_INTEGER,
            };
            groups.set(key, g);
        }
        g.services.push(s);
        g.since = Math.min(g.since, ts(s.createdAt));
    }
    return [...groups.values()].sort((a, b) => a.since - b.since || a.name.localeCompare(b.name));
}

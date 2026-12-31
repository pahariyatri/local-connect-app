"use client";

import { useEffect, useState } from "react";
import Modal from "../../components/atoms/Modal";
import Button from "../../components/atoms/Button";
import Select from "../../components/atoms/Select";
import Typography from "../../components/atoms/Typography";
import { getVendorDetail, type VendorDetail } from "@/services/adminService";
import { toApiUiError } from "@/utils/apiErrors";
import { vendorVerificationLabel } from "@/lib/status-labels";

export const VENDOR_REJECT_REASONS = [
    "Documents missing or unreadable",
    "Business details could not be verified",
    "Duplicate or test account",
    "Outside our service area",
    "Other",
];
export const SERVICE_REJECT_REASONS = [
    "Photos missing or unclear",
    "Description or price incomplete",
    "Does not match the vendor's business",
    "Duplicate listing",
    "Other",
];

/** Reason picker shown before any reject; the chosen reason is sent to the API and kept on the record. */
export function RejectReasonModal({
    title,
    reasons,
    busy,
    onCancel,
    onConfirm,
}: {
    title: string;
    reasons: string[];
    busy?: boolean;
    onCancel: () => void;
    onConfirm: (reason: string) => void;
}) {
    const [reason, setReason] = useState("");
    return (
        <Modal isOpen onClose={onCancel}>
            <div className="space-y-4" data-testid="admin-reject-modal">
                <Typography variant="h3" className="text-base font-black text-slate-900 pr-6">{title}</Typography>
                <Select label="Reason" name="reject-reason" value={reason} onChange={(e) => setReason(e.target.value)} options={reasons} />
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                    <Button type="button" onClick={onCancel} className="min-h-[44px] bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-4 rounded-xl text-xs">Cancel</Button>
                    <Button
                        type="button"
                        disabled={!reason || busy}
                        onClick={() => onConfirm(reason)}
                        className="min-h-[44px] bg-red-600 hover:bg-red-500 text-white font-bold px-4 rounded-xl text-xs disabled:opacity-50"
                    >
                        {busy ? "Rejecting…" : "Reject"}
                    </Button>
                </div>
            </div>
        </Modal>
    );
}

/**
 * Everything needed to decide on a vendor before Verify: documents, contact
 * (masked phone) and payout status (masked). Verify/Reject sit at the bottom
 * of the modal so they are always reachable on a phone.
 */
export default function AdminVendorReview({
    vendorId,
    isVerified,
    busy,
    onClose,
    onVerify,
    onReject,
}: {
    vendorId: string;
    isVerified: boolean;
    busy: boolean;
    onClose: () => void;
    onVerify: () => void;
    onReject: () => void;
}) {
    const [detail, setDetail] = useState<VendorDetail | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        getVendorDetail(vendorId)
            .then((d) => { if (!cancelled) setDetail(d); })
            .catch((err) => { if (!cancelled) setError(toApiUiError(err, "Could not load vendor details.").message); });
        return () => { cancelled = true; };
    }, [vendorId]);

    const payout = detail?.payout;
    return (
        <Modal isOpen onClose={onClose}>
            <div className="max-h-[80vh] overflow-y-auto space-y-4 pr-1" data-testid="admin-vendor-detail">
                <Typography variant="h3" className="text-base font-black text-slate-900 pr-6">{detail?.businessName ?? "Vendor review"}</Typography>
                {error && <p role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-3">{error}</p>}
                {!detail && !error && <div className="h-24 rounded-2xl bg-slate-100 animate-pulse" />}
                {detail && (
                    <>
                        <p className="text-xs text-slate-600">{detail.types?.join(", ") || "Local partner"} · {vendorVerificationLabel(detail.verificationStatus)}</p>
                        {detail.description && <p className="text-sm text-slate-700">{detail.description}</p>}
                        {detail.verificationNotes && <p className="text-xs text-slate-600">Last note: {detail.verificationNotes}</p>}

                        <section>
                            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Documents</p>
                            {detail.documents.length === 0 ? (
                                <p className="text-sm text-slate-600">No documents uploaded.</p>
                            ) : (
                                <ul className="space-y-1">
                                    {detail.documents.map((d) => (
                                        <li key={d.label} className="text-sm">
                                            {d.url ? (
                                                <a href={d.url} target="_blank" rel="noopener noreferrer" className="text-emerald-700 underline font-semibold">{d.label}</a>
                                            ) : (
                                                <span>{d.label} (link unavailable)</span>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>

                        <section>
                            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Contact</p>
                            {detail.contacts.length === 0 ? (
                                <p className="text-sm text-slate-600">No point of contact on file.</p>
                            ) : (
                                <ul className="space-y-1">
                                    {detail.contacts.map((c) => (
                                        <li key={c.id} className="text-sm text-slate-800">{c.name} · {c.phoneMasked ?? "no phone"}{c.email ? ` · ${c.email}` : ""}</li>
                                    ))}
                                </ul>
                            )}
                        </section>

                        <section>
                            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Payout details</p>
                            {payout?.status === "PROVIDED" ? (
                                <p className="text-sm text-slate-800" data-testid="admin-vendor-payout">
                                    Provided · {payout.method ?? "method not set"}
                                    {payout.accountHolderName ? ` · ${payout.accountHolderName}` : ""}
                                    {payout.accountNumberMasked ? ` · a/c ${payout.accountNumberMasked}` : ""}
                                    {payout.ifsc ? ` · ${payout.ifsc}` : ""}
                                    {payout.upiIdMasked ? ` · UPI ${payout.upiIdMasked}` : ""}
                                </p>
                            ) : (
                                <p className="text-sm text-slate-600" data-testid="admin-vendor-payout">Not provided yet.</p>
                            )}
                        </section>
                    </>
                )}
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                    <Button type="button" onClick={onClose} className="min-h-[44px] bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-4 rounded-xl text-xs">Close</Button>
                    {!isVerified && (
                        <>
                            <Button type="button" onClick={onReject} disabled={busy || !detail} className="min-h-[44px] bg-slate-100 hover:bg-rose-50 text-rose-700 border border-slate-300 font-bold px-4 rounded-xl text-xs disabled:opacity-50">Reject…</Button>
                            <Button type="button" onClick={onVerify} disabled={busy || !detail} className="min-h-[44px] bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-4 rounded-xl text-xs disabled:opacity-50">{busy ? "…" : "Verify vendor"}</Button>
                        </>
                    )}
                </div>
            </div>
        </Modal>
    );
}

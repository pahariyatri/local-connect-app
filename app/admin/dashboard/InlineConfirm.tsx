"use client";

import Button from "../../components/atoms/Button";

/**
 * Inline "are you sure" for admin actions that move money (refund retry,
 * cancel-and-refund). Shown in place, next to what it acts on, instead of
 * window.confirm (blocked or easy to dismiss on phones).
 */
export default function InlineConfirm({
    message,
    confirmLabel,
    busy,
    busyLabel,
    onConfirm,
    onCancel,
    testId,
}: {
    message: string;
    confirmLabel: string;
    busy?: boolean;
    busyLabel?: string;
    onConfirm: () => void;
    onCancel: () => void;
    testId?: string;
}) {
    return (
        <div role="alertdialog" aria-label={message} className="w-full rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-2" data-testid={testId}>
            <p className="text-sm text-amber-900">{message}</p>
            <div className="flex flex-wrap gap-2">
                <Button type="button" onClick={onConfirm} disabled={busy} className="min-h-[44px] px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold disabled:opacity-50">
                    {busy ? busyLabel || "Working…" : confirmLabel}
                </Button>
                <Button type="button" onClick={onCancel} disabled={busy} className="min-h-[44px] px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold disabled:opacity-50">
                    Keep as is
                </Button>
            </div>
        </div>
    );
}

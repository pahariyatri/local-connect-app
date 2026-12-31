"use client";

import React, { useEffect, useMemo, useState } from "react";
import { toLocalDateString } from "@/lib/travelDate";
import { formatMonthYear, formatWeekdayDayMonth } from "@/utils/date";

/**
 * One calendar for every date choice in the app (Request to Book, the trip
 * builder and the Request-a-trip flow), so travellers and agents learn it once.
 *
 * range  = stays: pick check-in, then check-out (the step being picked is
 *          highlighted at the top, and the summary line counts the nights).
 * single = rides / activities: one travel date.
 *
 * Dates are local YYYY-MM-DD strings (lib/travelDate), never toISOString(),
 * so a late-evening pick in IST never shifts a day.
 */
type Props = {
  mode?: "range" | "single";
  start: string;
  end: string;
  onChange: (start: string, end: string) => void;
  /** Called by the Done button (and after a complete pick, if autoClose). */
  onDone?: () => void;
  autoClose?: boolean;
  startLabel?: string;
  endLabel?: string;
  className?: string;
  /** Hide the built-in check-in/check-out boxes when the page already shows them. */
  showFields?: boolean;
  /** What the range counts: nights for stays, days for a bike rental. */
  spanNoun?: { one: string; many: string };
};

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

function parse(d: string): Date | null {
  if (!d) return null;
  const [y, m, day] = d.split("-").map(Number);
  return y && m && day ? new Date(y, m - 1, day) : null;
}

export function formatShort(d: string): string {
  const date = parse(d);
  return date ? formatWeekdayDayMonth(toLocalDateString(date)) : "";
}

export function nightsBetween(start: string, end: string): number {
  const a = parse(start);
  const b = parse(end);
  if (!a || !b) return 0;
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 86400000));
}

export default function StayCalendar({
  mode = "range",
  start,
  end,
  onChange,
  onDone,
  autoClose = false,
  startLabel = "Check-in",
  endLabel = "Check-out",
  className = "",
  showFields = true,
  spanNoun = { one: "night", many: "nights" },
}: Props) {
  const today = toLocalDateString(new Date());
  const [month, setMonth] = useState(() => {
    const s = parse(start) ?? new Date();
    return new Date(s.getFullYear(), s.getMonth(), 1);
  });
  const [hover, setHover] = useState("");
  // Which end of the range the next tap sets.
  const picking: "start" | "end" = mode === "single" || !start || (start && end) ? "start" : "end";

  useEffect(() => {
    const s = parse(start);
    if (s) setMonth((m) => (m.getFullYear() === s.getFullYear() && m.getMonth() === s.getMonth() ? m : new Date(s.getFullYear(), s.getMonth(), 1)));
    // Only follow an external start change (e.g. a preset), not every render.
  }, [start]);

  const pick = (d: string) => {
    if (mode === "single") {
      onChange(d, "");
      if (autoClose) onDone?.();
      return;
    }
    if (picking === "start") {
      onChange(d, "");
      return;
    }
    if (d <= start) {
      // Tapped on/before check-in: treat it as a new check-in.
      onChange(d, "");
      return;
    }
    onChange(start, d);
    if (autoClose) onDone?.();
  };

  const cells = useMemo(() => {
    const y = month.getFullYear();
    const m = month.getMonth();
    const total = new Date(y, m + 1, 0).getDate();
    const offset = new Date(y, m, 1).getDay();
    const out: (string | null)[] = Array.from({ length: offset }, () => null);
    for (let d = 1; d <= total; d++) out.push(toLocalDateString(new Date(y, m, d)));
    return out;
  }, [month]);

  const rangeEnd = end || (picking === "end" && hover > start ? hover : "");
  const nights = nightsBetween(start, end);
  const canGoBack = month > new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  return (
    <div className={`rounded-2xl border border-slate-200 bg-white p-3 sm:p-4 shadow-sm ${className}`} data-testid="stay-calendar">
      {mode === "range" && showFields ? (
        <div className="grid grid-cols-2 gap-2 mb-3">
          {([
            ["start", startLabel, start],
            ["end", endLabel, end],
          ] as const).map(([key, label, value]) => (
            <div
              key={key}
              className={`rounded-xl border-2 px-3 py-2 transition-colors ${
                picking === key ? "border-emerald-600 bg-emerald-50/60" : "border-slate-200 bg-white"
              }`}
              aria-current={picking === key ? "step" : undefined}
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</p>
              <p className={`text-sm font-bold ${value ? "text-slate-900" : "text-slate-400"}`}>
                {value ? formatShort(value) : "Add date"}
              </p>
            </div>
          ))}
        </div>
      ) : null}

      <p className="text-sm font-medium text-slate-600 mb-2" aria-live="polite">
        {/* R2-NEW-13: once chosen, say what is chosen instead of asking again. */}
        {mode === "single"
          ? start ? `${formatShort(start)} chosen. Tap another date to change it.` : "Choose your travel date"
          : picking === "start" && start && end
            ? `${formatShort(start)} – ${formatShort(end)}${nights > 0 ? ` · ${nights} ${endLabel.toLowerCase() === "return" ? (nights === 1 ? "day" : "days") : nights === 1 ? "night" : "nights"}` : ""}. Tap a date to change.`
            : picking === "start"
              ? `Choose your ${startLabel.toLowerCase()} date`
              : `Now choose your ${endLabel.toLowerCase()} date`}
      </p>

      <div className="flex items-center justify-between mb-2">
        <button
          type="button"
          onClick={() => setMonth((p) => new Date(p.getFullYear(), p.getMonth() - 1, 1))}
          disabled={!canGoBack}
          className="h-11 w-11 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-30 disabled:cursor-not-allowed"
          aria-label="Previous month"
        >
          ←
        </button>
        <h3 className="text-base font-bold text-slate-900">
          {formatMonthYear(toLocalDateString(month))}
        </h3>
        <button
          type="button"
          onClick={() => setMonth((p) => new Date(p.getFullYear(), p.getMonth() + 1, 1))}
          className="h-11 w-11 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50"
          aria-label="Next month"
        >
          →
        </button>
      </div>

      <div className="grid grid-cols-7 text-center mb-1" aria-hidden="true">
        {WEEKDAYS.map((d) => (
          <div key={d} className="text-xs font-semibold text-slate-500 py-1">{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-1 select-none" role="grid" onMouseLeave={() => setHover("")}>
        {cells.map((d, i) => {
          if (!d) return <div key={`e${i}`} className="h-11" />;
          const past = d < today;
          const isStart = d === start;
          const isEnd = d === end;
          const inRange = !!start && !!rangeEnd && d > start && d < rangeEnd;
          const isHoverEnd = !end && d === rangeEnd;
          const day = Number(d.slice(8));
          return (
            <div
              key={d}
              className={`relative h-11 ${inRange || ((isStart && rangeEnd) || isEnd || isHoverEnd) ? "bg-emerald-50" : ""} ${
                isStart && rangeEnd ? "rounded-l-xl" : ""
              } ${isEnd || isHoverEnd ? "rounded-r-xl" : ""}`}
            >
              <button
                type="button"
                disabled={past}
                onClick={() => pick(d)}
                onMouseEnter={() => setHover(d)}
                aria-label={`${formatShort(d)}${isStart ? `, ${startLabel}` : ""}${isEnd ? `, ${endLabel}` : ""}`}
                aria-pressed={isStart || isEnd}
                className={`h-11 w-full rounded-xl text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-600 ${
                  past
                    ? "text-slate-300 line-through cursor-not-allowed"
                    : isStart || isEnd
                      ? "bg-emerald-700 text-white shadow-sm"
                      : inRange
                        ? "text-emerald-900 hover:bg-emerald-100"
                        : "text-slate-800 hover:bg-slate-100"
                } ${d === today && !isStart && !isEnd ? "ring-1 ring-inset ring-emerald-500" : ""}`}
              >
                {day}
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <p className="text-sm text-slate-700">
          {mode === "range"
            ? nights > 0
              ? <><strong>{nights} {nights === 1 ? spanNoun.one : spanNoun.many}</strong> · {formatShort(start)} → {formatShort(end)}</>
              : start
                ? `Pick a ${endLabel.toLowerCase()} date`
                : "No dates yet"
            : start
              ? <strong>{formatShort(start)}</strong>
              : "No date yet"}
        </p>
        <div className="flex items-center gap-1">
          {(start || end) && (
            <button
              type="button"
              onClick={() => onChange("", "")}
              className="min-h-11 px-3 text-sm font-semibold text-slate-600 underline underline-offset-4 hover:text-slate-900"
            >
              Clear
            </button>
          )}
          {onDone && (
            <button
              type="button"
              onClick={onDone}
              disabled={mode === "range" ? !(start && end) : !start}
              className="min-h-11 px-4 rounded-xl bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "./utils";

/* A self-contained month calendar - no external date library. Wall-clock
   dates only (local Date parts), matching utils/dateFormat.ts. Used by
   <DatePicker> and <DateTimePicker>; also fine to drop into a page that
   needs an inline month grid. */

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WEEKDAYS_MON = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
function sameDay(a?: Date, b?: Date): boolean {
  return !!a && !!b &&
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
}
/** 6 rows x 7 days covering the month of `view`, weeks starting Monday. */
function monthGrid(view: Date): Date[] {
  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7; // Mon = 0
  const start = new Date(first);
  start.setDate(first.getDate() - offset);
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

export interface MonthCalendarProps {
  /** Currently selected day. */
  selected?: Date;
  /** Called with a fresh Date (local midnight) when a day is picked. */
  onSelect: (day: Date) => void;
  /** Month to show first; defaults to the selected day or today. */
  defaultMonth?: Date;
  /** Inclusive selectable range. */
  minDate?: Date;
  maxDate?: Date;
  /** Per-day disable predicate, on top of min/max. */
  isDateDisabled?: (day: Date) => boolean;
  className?: string;
}

export function MonthCalendar({
  selected,
  onSelect,
  defaultMonth,
  minDate,
  maxDate,
  isDateDisabled,
  className,
}: MonthCalendarProps) {
  const today = React.useMemo(() => startOfDay(new Date()), []);
  // Which month is on screen. Seeded from the selection (or `defaultMonth`,
  // or today) and then driven purely by the nav arrows / keyboard. Callers
  // that keep the calendar mounted across a selection change from elsewhere
  // can remount it with a `key`, or pass `defaultMonth`; <DatePicker> gets
  // this for free because the popover remounts the grid on each open.
  const [view, setView] = React.useState<Date>(() => {
    const seed = defaultMonth ?? selected ?? today;
    return new Date(seed.getFullYear(), seed.getMonth(), 1);
  });

  const grid = React.useMemo(() => monthGrid(view), [view]);
  const min = minDate ? startOfDay(minDate) : undefined;
  const max = maxDate ? startOfDay(maxDate) : undefined;

  const disabled = React.useCallback(
    (d: Date) => {
      if (min && d < min) return true;
      if (max && d > max) return true;
      return isDateDisabled?.(d) ?? false;
    },
    [min, max, isDateDisabled],
  );

  const shiftMonth = (delta: number) =>
    setView((v) => new Date(v.getFullYear(), v.getMonth() + delta, 1));

  // Roving focus across the grid with the arrow keys.
  const onGridKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const map: Record<string, number> = {
      ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
    };
    const delta = map[e.key];
    if (!delta) return;
    e.preventDefault();
    const focused = (e.target as HTMLElement).dataset.day;
    const base = focused ? new Date(focused) : selected ?? today;
    const next = new Date(base);
    next.setDate(base.getDate() + delta);
    if (next.getMonth() !== view.getMonth() || next.getFullYear() !== view.getFullYear()) {
      setView(new Date(next.getFullYear(), next.getMonth(), 1));
    }
    requestAnimationFrame(() => {
      const iso = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
      const el = e.currentTarget.querySelector<HTMLButtonElement>(`[data-day="${iso}"]`);
      el?.focus();
    });
  };

  return (
    <div className={cn("w-[268px] select-none p-3", className)}>
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="Previous month"
          className="rounded-field p-1.5 text-muted-foreground transition-fast hover:bg-muted hover:text-foreground"
          onClick={() => shiftMonth(-1)}
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="text-label font-semibold">
          {MONTHS[view.getMonth()]} {view.getFullYear()}
        </span>
        <button
          type="button"
          aria-label="Next month"
          className="rounded-field p-1.5 text-muted-foreground transition-fast hover:bg-muted hover:text-foreground"
          onClick={() => shiftMonth(1)}
        >
          <ChevronRight className="size-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-y-0.5 text-center">
        {WEEKDAYS_MON.map((w) => (
          <div key={w} className="text-overline pb-1 font-medium uppercase tracking-wide text-muted-foreground/70">
            {w}
          </div>
        ))}

        <div
          role="grid"
          className="col-span-7 grid grid-cols-7 gap-y-0.5"
          onKeyDown={onGridKeyDown}
        >
          {grid.map((d) => {
            const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
            const inMonth = d.getMonth() === view.getMonth();
            const isSel = sameDay(d, selected);
            const isToday = sameDay(d, today);
            const isOff = disabled(d);
            return (
              <button
                key={iso}
                type="button"
                role="gridcell"
                data-day={iso}
                tabIndex={isSel || (!selected && isToday) ? 0 : -1}
                aria-label={d.toDateString()}
                aria-selected={isSel}
                disabled={isOff}
                onClick={() => onSelect(new Date(d.getFullYear(), d.getMonth(), d.getDate()))}
                className={cn(
                  "mx-auto flex size-9 items-center justify-center rounded-field text-caption transition-fast",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                  !inMonth && "text-muted-foreground/35",
                  inMonth && !isSel && "text-foreground hover:bg-muted",
                  isSel && "bg-primary font-semibold text-primary-foreground hover:bg-primary",
                  !isSel && isToday && "font-semibold text-primary ring-1 ring-inset ring-primary/40",
                  isOff && "pointer-events-none opacity-30",
                )}
              >
                {d.getDate()}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** @deprecated legacy name - use <MonthCalendar>. Kept so old imports resolve. */
export const Calendar = MonthCalendar;

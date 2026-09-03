"use client";

import * as React from "react";
import { CalendarIcon, X, ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "./utils";
import { Button } from "./button";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { isoToDate, dateToIso, formatDisplayDate } from "../../utils/dateFormat";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Days (as Date objects) to fill a 6-row grid starting Monday, for the month
// containing `view`.
function monthGrid(view: Date): Date[] {
  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const startOffset = (first.getDay() + 6) % 7; // Mon = 0
  const start = new Date(first);
  start.setDate(first.getDate() - startOffset);
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

function MiniCalendar({
  selected,
  onSelect,
}: {
  selected?: Date;
  onSelect: (d: Date) => void;
}) {
  const today = new Date();
  const [view, setView] = React.useState(() => selected ?? today);
  const grid = monthGrid(view);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

  return (
    <div className="p-3 w-[248px] select-none">
      <div className="flex items-center justify-between mb-2">
        <button
          type="button"
          aria-label="Previous month"
          className="p-1 rounded-field text-muted-foreground hover:bg-muted hover:text-foreground"
          onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))}
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-label">{MONTH_NAMES[view.getMonth()]} {view.getFullYear()}</span>
        <button
          type="button"
          aria-label="Next month"
          className="p-1 rounded-field text-muted-foreground hover:bg-muted hover:text-foreground"
          onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))}
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {WEEKDAYS.map((w) => (
          <div key={w} className="text-caption text-muted-foreground/70 py-1">{w}</div>
        ))}
        {grid.map((d, i) => {
          const inMonth = d.getMonth() === view.getMonth();
          const isSel = selected && sameDay(d, selected);
          const isToday = sameDay(d, today);
          return (
            <button
              key={i}
              type="button"
              onClick={() => onSelect(d)}
              className={cn(
                "h-8 w-8 mx-auto rounded-field text-caption transition-fast",
                !inMonth && "text-muted-foreground/40",
                inMonth && !isSel && "text-foreground hover:bg-muted",
                isSel && "bg-primary text-primary-foreground font-semibold",
                !isSel && isToday && "ring-1 ring-inset ring-primary/40",
              )}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface DatePickerProps {
  /** ISO "YYYY-MM-DD" */
  value?: string | null;
  onChange: (iso: string | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  clearable?: boolean;
  className?: string;
  size?: "sm" | "default";
  id?: string;
  "aria-label"?: string;
}

/**
 * Calendar + Popover date picker. Controlled on an ISO date string; `onChange`
 * gets the ISO string (or undefined when cleared). Use instead of
 * <input type="date">. Self-contained - no external calendar dependency.
 */
export function DatePicker({
  value,
  onChange,
  placeholder = "Pick a date",
  disabled,
  clearable = true,
  className,
  size = "default",
  id,
  "aria-label": ariaLabel,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const selected = isoToDate(value);
  const label = formatDisplayDate(value);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          size={size}
          disabled={disabled}
          aria-label={ariaLabel ?? placeholder}
          className={cn("justify-start text-left font-normal", !selected && "text-muted-foreground", className)}
        >
          <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
          <span className="flex-1 truncate">{label || placeholder}</span>
          {clearable && selected && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Clear date"
              className="ml-2 rounded-field p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={(e) => {
                e.stopPropagation();
                onChange(undefined);
              }}
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <MiniCalendar
          selected={selected}
          onSelect={(d) => {
            onChange(dateToIso(d));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

"use client";

import * as React from "react";
import { CalendarIcon, X } from "lucide-react";

import { cn } from "./utils";
import { Button } from "./button";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { MonthCalendar } from "./calendar";
import { isoToDate, dateToIso, formatDisplayDate } from "../../utils/dateFormat";

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
function addDays(d: Date, n: number): Date {
  const x = startOfDay(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** ClickUp-style shortcuts. Computed fresh each open so "Today" is always right. */
function quickOptions(): { label: string; date: Date }[] {
  const today = startOfDay(new Date());
  const dow = today.getDay(); // 0 Sun .. 6 Sat
  const daysToSat = (6 - dow + 7) % 7 || 7; // upcoming Saturday (never today)
  const daysToMon = (1 - dow + 7) % 7 || 7; // upcoming Monday (never today)
  return [
    { label: "Today", date: today },
    { label: "Tomorrow", date: addDays(today, 1) },
    { label: "In 2 days", date: addDays(today, 2) },
    { label: "This weekend", date: addDays(today, daysToSat) },
    { label: "Next week", date: addDays(today, daysToMon) },
    { label: "In 2 weeks", date: addDays(today, 14) },
  ];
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
  /** Show the quick-pick shortcut column. Default true. */
  quickPicks?: boolean;
  minDate?: Date;
  maxDate?: Date;
}

/**
 * Calendar + Popover date picker. Controlled on an ISO date string; `onChange`
 * gets the ISO string (or undefined when cleared). Use instead of
 * <input type="date">. No external calendar dependency.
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
  quickPicks = true,
  minDate,
  maxDate,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const selected = isoToDate(value);
  const label = formatDisplayDate(value);
  const quick = React.useMemo(() => (open ? quickOptions() : []), [open]);

  const pick = (d: Date) => {
    onChange(dateToIso(d));
    setOpen(false);
  };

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
      <PopoverContent className="flex w-auto p-0" align="start">
        {quickPicks && (
          <div className="flex w-[132px] shrink-0 flex-col gap-0.5 border-r border-border p-2">
            {quick.map((q) => (
              <button
                key={q.label}
                type="button"
                onClick={() => pick(q.date)}
                className="rounded-field px-2 py-1.5 text-left text-caption text-foreground transition-fast hover:bg-muted"
              >
                {q.label}
              </button>
            ))}
          </div>
        )}
        <MonthCalendar
          selected={selected}
          onSelect={pick}
          minDate={minDate}
          maxDate={maxDate}
        />
      </PopoverContent>
    </Popover>
  );
}

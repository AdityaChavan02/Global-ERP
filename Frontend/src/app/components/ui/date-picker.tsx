"use client";

import * as React from "react";
import { Clock, X } from "lucide-react";

import { cn } from "./utils";
import { DateInput } from "./date-input";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { MonthCalendar } from "./calendar";
import { isoToDate, dateToIso, formatDisplayDate } from "../../utils/dateFormat";
import { parseTime, formatTime, timeOptions, splitDateTime, joinDateTime } from "../../utils/timeFormat";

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

/** The inline time list that sits under the quick-pick column. */
function TimeSection({
  value,
  onChange,
  step = 15,
  hour24 = false,
  className,
}: {
  value?: string;
  onChange: (t: string | undefined) => void;
  step?: number;
  hour24?: boolean;
  className?: string;
}) {
  const [draft, setDraft] = React.useState("");
  const listRef = React.useRef<HTMLDivElement>(null);
  const current = parseTime(value);

  const options = React.useMemo(() => {
    const all = timeOptions(step);
    const q = draft.trim().toLowerCase();
    if (!q) return all;
    const parsed = parseTime(q);
    return all.filter(
      (t) => t.startsWith(q) || formatTime(t, hour24).toLowerCase().includes(q) || t === parsed,
    );
  }, [step, draft, hour24]);

  React.useEffect(() => {
    const id = requestAnimationFrame(() => {
      const el = listRef.current?.querySelector<HTMLElement>('[data-active="true"]')
        ?? listRef.current?.querySelector<HTMLElement>("[data-time]");
      el?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div className={cn("w-full p-2", className)}>
      <div className="mb-1.5 flex items-center gap-2">
        <Clock className="size-3.5 shrink-0 text-muted-foreground" />
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              const t = parseTime(draft);
              if (t) { onChange(t); setDraft(""); }
            }
          }}
          placeholder={current ? formatTime(current, hour24) : "Add a time"}
          className="h-7 min-w-0 flex-1 rounded-field border border-input bg-input-background px-2 text-caption outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        />
        {current && (
          <button
            type="button"
            aria-label="Clear time"
            onClick={() => { onChange(undefined); setDraft(""); }}
            className="rounded-field p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
      <div ref={listRef} className="max-h-[120px] overflow-y-auto">
        {options.length === 0 && (
          <div className="px-2 py-4 text-center text-caption text-muted-foreground">No match</div>
        )}
        {options.map((t) => {
          const active = t === current;
          return (
            <button
              key={t}
              type="button"
              data-time={t}
              data-active={active}
              onClick={() => { onChange(t); setDraft(""); }}
              className={cn(
                "block w-full rounded-field px-2 py-1 text-left text-caption transition-fast",
                active ? "bg-primary font-semibold text-primary-foreground" : "text-foreground hover:bg-muted",
              )}
            >
              {formatTime(t, hour24)}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface DatePickerProps {
  /** ISO "YYYY-MM-DD", or "YYYY-MM-DDTHH:mm" when `withTime`. */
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
  /** Bare trigger for inline table cells - no border or background. */
  plain?: boolean;
  /** Trigger content in `plain` mode. Defaults to the formatted date label. */
  triggerContent?: React.ReactNode;
  /** Add a time section; `value`/`onChange` then carry "YYYY-MM-DDTHH:mm". */
  withTime?: boolean;
  /** Minutes between time options. Default 15. */
  timeStep?: number;
  hour24?: boolean;
  minDate?: Date;
  maxDate?: Date;
}

/**
 * The product's one date (and optionally time) picker. A solid popover: a
 * left column with the ClickUp-style quick picks and - when `withTime` -
 * a time list under a single divider, then the month calendar. Controlled
 * on an ISO string; `onChange` gets the string or undefined when cleared.
 * `plain` gives a bare trigger for inline table cells. Use instead of
 * <input type="date"> / <input type="datetime-local">.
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
  plain = false,
  triggerContent,
  withTime = false,
  timeStep = 15,
  hour24 = false,
  minDate,
  maxDate,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const { date: datePart, time: timePart } = withTime
    ? splitDateTime(value)
    : { date: value ?? undefined, time: undefined };
  const selected = isoToDate(datePart);
  const dateLabel = formatDisplayDate(datePart);
  const label = withTime && timePart
    ? `${dateLabel}, ${formatTime(timePart, hour24)}`
    : dateLabel;
  const quick = React.useMemo(() => (open ? quickOptions() : []), [open]);

  const emit = (nextDateIso: string | undefined, nextTime: string | undefined) => {
    if (!nextDateIso) return onChange(undefined);
    onChange(withTime ? joinDateTime(nextDateIso, nextTime) : nextDateIso);
  };

  const pickDate = (d: Date) => {
    emit(dateToIso(d), timePart);
    if (!withTime) setOpen(false);
  };
  const pickTime = (t: string | undefined) => {
    // Choosing a time before a date defaults the date to today.
    emit(datePart ?? dateToIso(new Date()), t);
  };

  if (!plain && !withTime) {
    return (
      <DateInput
        id={id}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value || undefined)}
        disabled={disabled}
        clearable={clearable}
        aria-label={ariaLabel ?? (placeholder === "Pick a date" ? "Date" : placeholder)}
        shortcuts={quickPicks ? quickOptions() : undefined}
        min={minDate ? dateToIso(minDate) : undefined}
        max={maxDate ? dateToIso(maxDate) : undefined}
        className={cn(size === "sm" && "h-8", className)}
      />
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {plain ? (
          <button
            id={id}
            type="button"
            disabled={disabled}
            aria-label={ariaLabel ?? placeholder}
            className={cn(
              "-mx-1.5 -my-1 flex w-[calc(100%+0.75rem)] min-w-0 items-center gap-1 rounded-sm px-1.5 py-1 text-left text-caption transition-colors hover:bg-primary/[0.05]",
              !selected && "text-muted-foreground",
              className,
            )}
          >
            {triggerContent ?? <span className="truncate">{label || placeholder}</span>}
          </button>
        ) : (
          <button
            id={id}
            type="button"
            disabled={disabled}
            aria-label={ariaLabel ?? placeholder}
            className={cn("flex h-9 items-center gap-2 rounded-field border border-input bg-input-background px-3 text-left text-caption disabled:opacity-50", !selected && "text-muted-foreground", className)}
          >
            <Clock className="h-4 w-4 shrink-0" />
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
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent className="surface-solid w-auto p-0" align="start">
        <div className="flex">
          {(quickPicks || withTime) && (
            <div className="flex w-[150px] shrink-0 flex-col border-r border-border">
              {quickPicks && (
                <div className="flex flex-col p-1.5">
                  {quick.map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      onClick={() => pickDate(q.date)}
                      className="rounded-field px-2 py-1.5 text-left text-caption text-foreground transition-fast hover:bg-muted"
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              )}
              {withTime && (
                <TimeSection
                  value={timePart}
                  onChange={pickTime}
                  step={timeStep}
                  hour24={hour24}
                  className={quickPicks ? "border-t border-border" : undefined}
                />
              )}
            </div>
          )}
          <MonthCalendar
            selected={selected}
            onSelect={pickDate}
            minDate={minDate}
            maxDate={maxDate}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

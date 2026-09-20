"use client";

import * as React from "react";
import { Clock, X } from "lucide-react";

import { cn } from "./utils";
import { Button } from "./button";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { parseTime, formatTime, timeOptions, timeToMinutes } from "../../utils/timeFormat";

export interface TimePickerProps {
  /** 24-hour "HH:mm". */
  value?: string | null;
  onChange: (value: string | undefined) => void;
  /** Minutes between list options. Default 30. */
  step?: number;
  /** Inclusive selectable bounds, as "HH:mm". */
  minTime?: string;
  maxTime?: string;
  /** Show times as "9:30 AM" (default) or "09:30". */
  hour24?: boolean;
  placeholder?: string;
  disabled?: boolean;
  clearable?: boolean;
  className?: string;
  size?: "sm" | "default";
  id?: string;
  "aria-label"?: string;
}

/**
 * Time-of-day picker. Controlled on a "HH:mm" string; `onChange` gets the
 * string (or undefined when cleared). Type a loose time ("9", "930", "9:30pm")
 * and press Enter, or pick from the stepped list. Use instead of
 * <input type="time">.
 */
export function TimePicker({
  value,
  onChange,
  step = 30,
  minTime,
  maxTime,
  hour24 = false,
  placeholder = "Pick a time",
  disabled,
  clearable = true,
  className,
  size = "default",
  id,
  "aria-label": ariaLabel,
}: TimePickerProps) {
  const [open, setOpen] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const listRef = React.useRef<HTMLDivElement>(null);

  const current = parseTime(value);
  const label = formatTime(value, hour24);
  const minM = minTime ? timeToMinutes(minTime) : -Infinity;
  const maxM = maxTime ? timeToMinutes(maxTime) : Infinity;

  const options = React.useMemo(() => {
    const all = timeOptions(step).filter((t) => {
      const m = timeToMinutes(t);
      return m >= minM && m <= maxM;
    });
    const q = draft.trim().toLowerCase();
    if (!q) return all;
    const parsed = parseTime(q);
    return all.filter(
      (t) => t.startsWith(q) || formatTime(t, hour24).toLowerCase().includes(q) || t === parsed,
    );
  }, [step, minM, maxM, draft, hour24]);

  // On open, jump the list to the selected (or nearest) row. Pure DOM sync.
  React.useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => {
      const el = listRef.current?.querySelector<HTMLElement>('[data-active="true"]')
        ?? listRef.current?.querySelector<HTMLElement>("[data-time]");
      el?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(id);
  }, [open]);

  const commit = (t: string | undefined) => {
    onChange(t);
    setOpen(false);
    setDraft("");
  };

  const commitDraft = () => {
    const t = parseTime(draft);
    if (t && timeToMinutes(t) >= minM && timeToMinutes(t) <= maxM) commit(t);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setDraft("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          size={size}
          disabled={disabled}
          aria-label={ariaLabel ?? placeholder}
          className={cn("justify-start text-left font-normal", !current && "text-muted-foreground", className)}
        >
          <Clock className="mr-2 h-4 w-4 shrink-0" />
          <span className="flex-1 truncate">{label || placeholder}</span>
          {clearable && current && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Clear time"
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
      <PopoverContent className="surface-solid w-[176px] p-0" align="start">
        <div className="border-b border-border p-2">
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") { e.preventDefault(); commitDraft(); }
            }}
            placeholder="Type a time"
            className="h-8 w-full rounded-field border border-input bg-input-background px-2 text-caption outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          />
        </div>
        <div ref={listRef} className="max-h-[224px] overflow-y-auto p-1">
          {options.length === 0 && (
            <div className="px-2 py-6 text-center text-caption text-muted-foreground">No match</div>
          )}
          {options.map((t) => {
            const active = t === current;
            return (
              <button
                key={t}
                type="button"
                data-time={t}
                data-active={active}
                onClick={() => commit(t)}
                className={cn(
                  "block w-full rounded-field px-2 py-1.5 text-left text-caption transition-fast",
                  active
                    ? "bg-primary font-semibold text-primary-foreground"
                    : "text-foreground hover:bg-muted",
                )}
              >
                {formatTime(t, hour24)}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

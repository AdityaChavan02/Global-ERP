"use client";

import * as React from "react";
import { CalendarIcon, X } from "lucide-react";

import { cn } from "./utils";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "./popover";
import { MonthCalendar } from "./calendar";
import { notify } from "./notify";
import { isoToDate, dateToIso, formatDisplayDate, parseIndianDate } from "../../utils/dateFormat";

type DateChange = { target: { value: string; name: string } };

export interface DateInputProps {
  /** ISO "YYYY-MM-DD" (a time part, if present, is ignored). */
  value?: string | number | readonly string[] | null;
  /** Same shape as a native input's change event; `target.value` is ISO or "". */
  onChange?: (e: any) => void;
  min?: string | number;
  max?: string | number;
  name?: string;
  id?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  "aria-label"?: string;
  "aria-invalid"?: React.AriaAttributes["aria-invalid"];
  /** Extra shortcuts shown beside the calendar. */
  shortcuts?: { label: string; date: Date }[];
  clearable?: boolean;
}

/** Puts the slashes in as the digits are typed, so a phone's number pad is enough. */
function withSlashes(next: string, prev: string): string {
  if (next.length <= prev.length) return next;
  if (/^\d{8}$/.test(next)) return `${next.slice(0, 2)}/${next.slice(2, 4)}/${next.slice(4)}`;
  if (/^\d{3,4}$/.test(next)) return `${next.slice(0, 2)}/${next.slice(2)}`;
  if (/^\d{2}\/\d{3,}$/.test(next)) return `${next.slice(0, 5)}/${next.slice(5)}`;
  if (/^\d{2}$/.test(next) || /^\d{2}\/\d{2}$/.test(next)) return `${next}/`;
  return next;
}

/**
 * The product's date field: typed as DD/MM/YYYY, or picked from the calendar button.
 * Use instead of <input type="date">, which shows whatever format the browser is set to.
 */
export function DateInput({
  value,
  onChange,
  min,
  max,
  name = "",
  id,
  disabled,
  readOnly,
  required,
  placeholder = "DD/MM/YYYY",
  className,
  style,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  shortcuts,
  clearable = false,
}: DateInputProps) {
  const iso = String(value ?? "").slice(0, 10);
  const minIso = min ? String(min).slice(0, 10) : "";
  const maxIso = max ? String(max).slice(0, 10) : "";
  const [text, setText] = React.useState(() => formatDisplayDate(iso));
  const [open, setOpen] = React.useState(false);

  // A value set from outside (loading a record, a shortcut button) replaces what is typed.
  React.useEffect(() => {
    setText((t) => (parseIndianDate(t) === iso && iso ? t : formatDisplayDate(iso)));
  }, [iso]);

  const emit = (next: string) => {
    if (next !== iso) onChange?.({ target: { value: next, name } } satisfies DateChange);
  };
  const allowed = (d: string) => (!minIso || d >= minIso) && (!maxIso || d <= maxIso);

  const type = (raw: string) => {
    const next = withSlashes(raw, text);
    setText(next);
    if (!next.trim()) return emit("");
    // Only a complete four-digit year is taken while typing.
    if (!/\d{4}\s*$/.test(next)) return;
    const parsed = parseIndianDate(next);
    if (parsed && allowed(parsed)) emit(parsed);
  };

  const leave = () => {
    if (!text.trim()) return;
    const parsed = parseIndianDate(text);
    if (parsed && allowed(parsed)) {
      setText(formatDisplayDate(parsed));
      emit(parsed);
      return;
    }
    notify.error(
      !parsed
        ? `"${text}" is not a date. Type it as DD/MM/YYYY.`
        : minIso && parsed < minIso
          ? `The date must be ${formatDisplayDate(minIso)} or later.`
          : `The date must be ${formatDisplayDate(maxIso)} or earlier.`,
    );
    setText(formatDisplayDate(iso));
  };

  const pick = (d: Date) => {
    const next = dateToIso(d) ?? "";
    setText(formatDisplayDate(next));
    emit(next);
    setOpen(false);
  };

  const locked = disabled || readOnly;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div
          data-slot="date-input"
          style={style}
          className={cn(
            "border-input flex h-9 w-full min-w-[8.5rem] items-center gap-1 rounded-md border bg-input-background pl-3 pr-1.5 text-base md:text-sm",
            disabled && "opacity-50",
            ariaInvalid && "border-destructive",
            className,
          )}
        >
          <input
            id={id}
            name={name || undefined}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={10}
            value={text}
            disabled={disabled}
            readOnly={readOnly}
            required={required}
            placeholder={placeholder}
            aria-label={ariaLabel}
            aria-invalid={ariaInvalid}
            onChange={(e) => type(e.target.value)}
            onBlur={leave}
            onKeyDown={(e) => { if (e.key === "Enter") leave(); }}
            className="min-w-0 flex-1 border-0 bg-transparent p-0 text-inherit outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed"
          />
          {clearable && text && !locked && (
            <button
              type="button"
              aria-label="Clear date"
              onClick={() => { setText(""); emit(""); }}
              className="shrink-0 rounded-field p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <PopoverTrigger asChild>
            <button
              type="button"
              disabled={locked}
              aria-label="Open calendar"
              className="shrink-0 rounded-field p-1 text-muted-foreground hover:bg-muted hover:text-foreground disabled:pointer-events-none"
            >
              <CalendarIcon className="h-4 w-4" />
            </button>
          </PopoverTrigger>
        </div>
      </PopoverAnchor>
      <PopoverContent className="surface-solid w-auto p-0" align="start">
        <div className="flex">
          {shortcuts && (
            <div className="flex w-[130px] shrink-0 flex-col border-r border-border p-1.5">
              {shortcuts.map((q) => (
                <button key={q.label} type="button" onClick={() => pick(q.date)} className="rounded-field px-2 py-1.5 text-left text-caption text-foreground transition-fast hover:bg-muted">
                  {q.label}
                </button>
              ))}
            </div>
          )}
          <MonthCalendar selected={isoToDate(iso)} onSelect={pick} minDate={isoToDate(minIso)} maxDate={isoToDate(maxIso)} />
        </div>
      </PopoverContent>
    </Popover>
  );
}

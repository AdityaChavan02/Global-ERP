"use client";

import * as React from "react";
import { CalendarIcon, X } from "lucide-react";

import { cn } from "./utils";
import { Button } from "./button";
import { Calendar } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { isoToDate, dateToIso, formatDisplayDate } from "../../utils/dateFormat";

export interface DatePickerProps {
  /** ISO "YYYY-MM-DD" */
  value?: string | null;
  onChange: (iso: string | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  /** show an inline clear (x) button when a date is set */
  clearable?: boolean;
  className?: string;
  /** size of the trigger button */
  size?: "sm" | "default";
  id?: string;
  "aria-label"?: string;
}

/**
 * Calendar + Popover date picker. Controlled: `value` is an ISO date string,
 * `onChange` receives the ISO string (or undefined when cleared). Use this
 * everywhere instead of <input type="date">.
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
          className={cn(
            "justify-start text-left font-normal",
            !selected && "text-muted-foreground",
            className,
          )}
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
        <Calendar
          mode="single"
          selected={selected}
          defaultMonth={selected}
          onSelect={(d) => {
            onChange(dateToIso(d));
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

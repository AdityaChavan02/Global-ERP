"use client";

import * as React from "react";

import { cn } from "./utils";
import { DatePicker } from "./date-picker";
import { TimePicker } from "./time-picker";
import { splitDateTime, joinDateTime } from "../../utils/timeFormat";

export interface DateTimePickerProps {
  /** ISO local datetime "YYYY-MM-DDTHH:mm" (time optional). */
  value?: string | null;
  onChange: (value: string | undefined) => void;
  /** Minutes between time options. Default 30. */
  step?: number;
  hour24?: boolean;
  disabled?: boolean;
  clearable?: boolean;
  size?: "sm" | "default";
  className?: string;
  datePlaceholder?: string;
  timePlaceholder?: string;
  /** Default time applied when a date is picked with no time yet. "HH:mm". */
  defaultTime?: string;
}

/**
 * Date + time as one value. Renders a <DatePicker> and a <TimePicker> side by
 * side, bound to a single ISO local-datetime string. Clearing the date clears
 * the whole value; clearing the time keeps the date.
 */
export function DateTimePicker({
  value,
  onChange,
  step = 30,
  hour24 = false,
  disabled,
  clearable = true,
  size = "default",
  className,
  datePlaceholder = "Pick a date",
  timePlaceholder = "Add time",
  defaultTime,
}: DateTimePickerProps) {
  const { date, time } = splitDateTime(value);

  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      <DatePicker
        value={date ?? null}
        onChange={(d) => onChange(d ? joinDateTime(d, time ?? defaultTime) : undefined)}
        disabled={disabled}
        clearable={clearable}
        size={size}
        placeholder={datePlaceholder}
        className="min-w-[9rem] flex-1"
      />
      <TimePicker
        value={time ?? null}
        onChange={(t) => onChange(joinDateTime(date, t))}
        step={step}
        hour24={hour24}
        disabled={disabled || !date}
        clearable={clearable}
        size={size}
        placeholder={timePlaceholder}
        className="min-w-[7.5rem]"
      />
    </div>
  );
}

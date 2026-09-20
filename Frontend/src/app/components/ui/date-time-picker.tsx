"use client";

import { DatePicker } from "./date-picker";

export interface DateTimePickerProps {
  /** ISO local datetime "YYYY-MM-DDTHH:mm" (time optional). */
  value?: string | null;
  onChange: (value: string | undefined) => void;
  /** Minutes between time options. Default 15. */
  step?: number;
  hour24?: boolean;
  disabled?: boolean;
  clearable?: boolean;
  size?: "sm" | "default";
  className?: string;
  placeholder?: string;
  id?: string;
  "aria-label"?: string;
}

/**
 * Date + time in one popover. Thin wrapper over <DatePicker withTime> so the
 * whole product shares a single picker implementation; kept as a named
 * component for call sites that read better as "date and time".
 */
export function DateTimePicker({
  value,
  onChange,
  step = 15,
  hour24 = false,
  disabled,
  clearable = true,
  size = "default",
  className,
  placeholder = "Pick date & time",
  id,
  "aria-label": ariaLabel,
}: DateTimePickerProps) {
  return (
    <DatePicker
      withTime
      timeStep={step}
      hour24={hour24}
      value={value}
      onChange={onChange}
      disabled={disabled}
      clearable={clearable}
      size={size}
      className={className}
      placeholder={placeholder}
      id={id}
      aria-label={ariaLabel}
    />
  );
}

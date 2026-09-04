import * as React from "react";
import { CalendarIcon, X, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { cn } from "./utils";
import { Button } from "./button";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

function monthGrid(view: Date): Date[] {
  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const startOffset = (first.getDay() + 6) % 7;
  const start = new Date(first);
  start.setDate(first.getDate() - startOffset);
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
}

function generateTimeOptions() {
  const options = [];
  for (let i = 0; i < 24; i++) {
    for (let j = 0; j < 60; j += 30) {
      options.push({
        label: `${String(i).padStart(2, "0")}:${String(j).padStart(2, "0")}`,
        hours: i,
        minutes: j,
      });
    }
  }
  return options;
}

const TIME_OPTIONS = generateTimeOptions();

export interface AdvancedDateTimePickerProps {
  value?: string | null;
  onChange: (value: string | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  size?: "sm" | "default";
}

export function AdvancedDateTimePicker({
  value,
  onChange,
  placeholder = "Pick a date & time",
  disabled,
  className,
  size = "default",
}: AdvancedDateTimePickerProps) {
  const [open, setOpen] = React.useState(false);
  
  const selectedDate = value ? new Date(value) : undefined;
  const validSelected = selectedDate && !isNaN(selectedDate.getTime()) ? selectedDate : undefined;

  const today = new Date();
  const [view, setView] = React.useState(() => validSelected ?? today);
  
  const [selectedTime, setSelectedTime] = React.useState<{ hours: number, minutes: number } | undefined>(() => {
    if (validSelected) {
      return { hours: validSelected.getHours(), minutes: validSelected.getMinutes() };
    }
    return undefined;
  });

  const grid = monthGrid(view);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

  const handleDateSelect = (d: Date) => {
    const newDate = new Date(d);
    if (selectedTime) {
      newDate.setHours(selectedTime.hours, selectedTime.minutes, 0, 0);
    } else {
      newDate.setHours(12, 0, 0, 0); // Default to noon if no time selected
      setSelectedTime({ hours: 12, minutes: 0 });
    }
    onChange(newDate.toISOString());
  };

  const handleTimeSelect = (h: number, m: number) => {
    setSelectedTime({ hours: h, minutes: m });
    if (validSelected) {
      const newDate = new Date(validSelected);
      newDate.setHours(h, m, 0, 0);
      onChange(newDate.toISOString());
    }
  };

  const setQuickDate = (daysOffset: number) => {
    const d = new Date();
    d.setDate(d.getDate() + daysOffset);
    d.setHours(12, 0, 0, 0);
    setSelectedTime({ hours: 12, minutes: 0 });
    onChange(d.toISOString());
    setOpen(false);
  };

  const formatDisplayDate = (date?: Date) => {
    if (!date) return "";
    const p = (n: number) => String(n).padStart(2, "0");
    const dStr = `${p(date.getDate())} ${MONTH_NAMES[date.getMonth()].substring(0, 3)} ${date.getFullYear()}`;
    const h = date.getHours();
    const m = date.getMinutes();
    const tStr = `${p(h)}:${p(m)}`;
    return `${dStr} ${tStr}`;
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size={size}
          disabled={disabled}
          className={cn("justify-start text-left font-normal", !validSelected && "text-muted-foreground", className)}
        >
          <CalendarIcon className="mr-2 h-4 w-4 shrink-0" />
          <span className="flex-1 truncate">{validSelected ? formatDisplayDate(validSelected) : placeholder}</span>
          {validSelected && !disabled && (
            <span
              role="button"
              tabIndex={-1}
              aria-label="Clear date"
              className="ml-2 rounded-field p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              onClick={(e) => {
                e.stopPropagation();
                onChange(undefined);
                setSelectedTime(undefined);
              }}
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0 flex" align="start">
        {/* Left Panel: Quick Selections */}
        <div className="w-32 border-r border-border p-2 flex flex-col gap-1 bg-muted/20">
          <Button variant="ghost" size="sm" className="justify-start text-sm" onClick={() => setQuickDate(0)}>Today</Button>
          <Button variant="ghost" size="sm" className="justify-start text-sm" onClick={() => setQuickDate(1)}>Tomorrow</Button>
          <Button variant="ghost" size="sm" className="justify-start text-sm" onClick={() => setQuickDate(7)}>Next Week</Button>
          <Button variant="ghost" size="sm" className="justify-start text-sm text-muted-foreground" onClick={() => { onChange(undefined); setSelectedTime(undefined); setOpen(false); }}>No Date</Button>
        </div>

        {/* Right Panel: Calendar & Time */}
        <div className="p-3 w-[260px] select-none flex flex-col">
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
          
          <div className="grid grid-cols-7 gap-0.5 text-center mb-4">
            {WEEKDAYS.map((w) => (
              <div key={w} className="text-caption text-muted-foreground/70 py-1">{w}</div>
            ))}
            {grid.map((d, i) => {
              const inMonth = d.getMonth() === view.getMonth();
              const isSel = validSelected && sameDay(d, validSelected);
              const isToday = sameDay(d, today);
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleDateSelect(d)}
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

          {/* Time Picker */}
          <div className="border-t border-border pt-3">
            <div className="flex items-center gap-2 mb-2 text-sm text-muted-foreground px-1">
              <Clock className="w-4 h-4" /> Time
            </div>
            <div className="flex gap-1 overflow-x-auto pb-2 scrollbar-thin">
              {TIME_OPTIONS.map((opt) => (
                <button
                  key={opt.label}
                  onClick={() => handleTimeSelect(opt.hours, opt.minutes)}
                  className={cn(
                    "px-3 py-1.5 rounded-field text-sm shrink-0 border border-transparent transition-colors",
                    selectedTime?.hours === opt.hours && selectedTime?.minutes === opt.minutes
                      ? "bg-primary/10 text-primary font-medium border-primary/20"
                      : "hover:bg-muted text-foreground"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}

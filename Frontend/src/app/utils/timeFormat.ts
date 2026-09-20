// Time-of-day helpers for <TimePicker> / <DateTimePicker>. A time value is a
// 24-hour "HH:mm" string ("09:30", "18:00"). Display is 12-hour ("9:30 AM")
// unless the caller asks for 24-hour. Nothing here touches timezones - a
// "HH:mm" is a wall-clock time, the same way register dates are wall-clock
// dates (see dateFormat.ts).

/** Loose user input -> "HH:mm", or undefined if it cannot be read.
 *  Accepts "9", "9:5", "0930", "9.30", "9 30", "9:30am", "9:30 PM", "21:30". */
export function parseTime(input?: string | null): string | undefined {
  if (input == null) return undefined;
  const raw = String(input).trim().toLowerCase();
  if (!raw) return undefined;

  const ampm = /(a|p)m?\b/.exec(raw)?.[1];
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return undefined;

  let h: number;
  let m: number;
  if (digits.length <= 2) {
    h = Number(digits);
    m = 0;
  } else if (digits.length === 3) {
    h = Number(digits.slice(0, 1));
    m = Number(digits.slice(1));
  } else {
    h = Number(digits.slice(0, digits.length - 2));
    m = Number(digits.slice(-2));
  }
  if (!Number.isFinite(h) || !Number.isFinite(m) || m > 59) return undefined;

  if (ampm === "p" && h < 12) h += 12;
  if (ampm === "a" && h === 12) h = 0;
  if (h > 23) return undefined;

  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(h)}:${p(m)}`;
}

/** "HH:mm" -> "9:30 AM" (or "09:30" when hour24). Bad input -> "". */
export function formatTime(value?: string | null, hour24 = false): string {
  const hhmm = parseTime(value);
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  if (hour24) return hhmm;
  const period = h < 12 ? "AM" : "PM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

/** Every "HH:mm" from 00:00 to 23:59 at `stepMinutes` spacing. */
export function timeOptions(stepMinutes = 30): string[] {
  const step = Math.max(1, Math.min(720, Math.round(stepMinutes)));
  const out: string[] = [];
  const p = (n: number) => String(n).padStart(2, "0");
  for (let mins = 0; mins < 24 * 60; mins += step) {
    out.push(`${p(Math.floor(mins / 60))}:${p(mins % 60)}`);
  }
  return out;
}

/** Minutes since midnight for an "HH:mm" (for range compares). NaN if bad. */
export function timeToMinutes(value?: string | null): number {
  const hhmm = parseTime(value);
  if (!hhmm) return NaN;
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

/** Split an ISO "YYYY-MM-DDTHH:mm[...]" into its date and time parts. */
export function splitDateTime(iso?: string | null): { date?: string; time?: string } {
  if (!iso) return {};
  const [datePart, timePart] = String(iso).split("T");
  const date = /^\d{4}-\d{2}-\d{2}$/.test(datePart ?? "") ? datePart : undefined;
  const time = timePart ? parseTime(timePart.slice(0, 5)) : undefined;
  return { date, time };
}

/** Join a "YYYY-MM-DD" and an optional "HH:mm" into an ISO local datetime
 *  ("YYYY-MM-DDTHH:mm"), or just the date when no time is given. */
export function joinDateTime(date?: string | null, time?: string | null): string | undefined {
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const t = parseTime(time);
  return t ? `${date}T${t}` : date;
}

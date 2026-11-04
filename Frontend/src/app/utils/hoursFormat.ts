/**
 * Hours are shown as H.MM: the digits after the point are minutes, so 9.03 is
 * 9 hours 3 minutes and 9.57 is 9 hours 57 minutes. Sums are done in whole
 * minutes, and every 60 minutes carries into the hours (9.45 + 0.42 = 10.27).
 */

/** Whole minutes for a decimal-hours value, rounded to the nearest minute. */
export function toMinutes(hours: number): number {
  return Math.round(hours * 60);
}

/** H.MM text for decimal hours, e.g. 9.0583 -> "9.05". Empty input gives "-". */
export function formatHM(hours: number | null | undefined): string {
  if (hours == null || !Number.isFinite(hours)) return "-";
  const total = toMinutes(hours);
  const sign = total < 0 ? "-" : "";
  const abs = Math.abs(total);
  return `${sign}${Math.floor(abs / 60)}.${String(abs % 60).padStart(2, "0")}`;
}

/** Sum of several decimal-hours values, done in minutes. Returns decimal hours. */
export function sumHM(values: Array<number | null | undefined>): number {
  const minutes = values.reduce<number>((acc, v) => acc + (v != null && Number.isFinite(v) ? toMinutes(v) : 0), 0);
  return minutes / 60;
}

/**
 * Parse typed H.MM text back to decimal hours: "10.27" -> 10.45 (10 h 27 min).
 * Minutes above 59 carry into the hours. Returns null for text that is not a time.
 */
export function parseHM(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "") return 0;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = match[2] ? Number(match[2].padEnd(2, "0")) : 0;
  return (hours * 60 + minutes) / 60;
}

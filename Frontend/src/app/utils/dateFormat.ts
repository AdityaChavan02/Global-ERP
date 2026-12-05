// Shared date helpers for the Calendar/Popover date picker and anywhere the
// register renders a stored date string. Register dates are stored as ISO
// "YYYY-MM-DD" strings; this module converts to/from Date without any timezone
// shift (Date parts are read/written in local time).

/** ISO "YYYY-MM-DD" → Date (local, no timezone shift). Empty / invalid → undefined. */
export function isoToDate(iso?: string | null): Date | undefined {
  if (!iso) return undefined;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return undefined;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return isNaN(d.getTime()) ? undefined : d;
}

/** Date → ISO "YYYY-MM-DD" (local date parts, no UTC conversion). */
export function dateToIso(d?: Date): string | undefined {
  if (!d || isNaN(d.getTime())) return undefined;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** ISO or any parseable date string → "DD/MM/YYYY" (the Indian format used across the product). */
export function formatDisplayDate(value?: string | null): string {
  const d = isoToDate(value) ?? (value ? new Date(value) : undefined);
  if (!d || isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** What a person typed (day first; "/", "-", "." or eight digits; or ISO) → ISO "YYYY-MM-DD". Not a real date → "". */
export function parseIndianDate(text: string): string {
  const t = text.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  const dmy = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4})$/.exec(t) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(t);
  const [y, m, d] = iso ? [+iso[1], +iso[2], +iso[3]] : dmy ? [+dmy[3], +dmy[2], +dmy[1]] : [0, 0, 0];
  if (y < 1900 || y > 2100) return "";
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? dateToIso(date)! : "";
}

/** ISO or parseable date string → "DD.MM.YYYY" (the drawing-register cell format). */
export function formatRegisterDate(value?: string | null): string {
  const d = isoToDate(value) ?? (value ? new Date(value) : undefined);
  if (!d || isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}

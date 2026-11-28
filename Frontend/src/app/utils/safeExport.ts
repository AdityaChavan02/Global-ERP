/** For text placed into HTML that the app builds itself (print and Word views): it must never be read as markup. */
export const escapeHtml = (v: unknown): string =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** A spreadsheet treats a cell starting with = + - @ as a formula. A leading apostrophe keeps it as text. */
export const safeCell = (v: unknown): string => {
  const s = String(v ?? "");
  return /^[=@\t\r]/.test(s) || (/^[+-]/.test(s) && !/^[+-]?[\d,]*\.?\d+%?$/.test(s)) ? `'${s}` : s;
};

/** One quoted CSV field, formula-safe. */
export const csvField = (v: unknown): string => `"${safeCell(v).replace(/"/g, '""')}"`;

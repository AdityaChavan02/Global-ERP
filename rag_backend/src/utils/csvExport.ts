/**
 * Shared CSV export helper for every HRMS report (Employee Master 5.1,
 * Timesheet 5.15, Document Center listings, etc). Centralized here so the
 * formula-injection fix only has to be correct once, not re-derived per
 * feature.
 *
 * CSV formula injection (OWASP): a cell value that STARTS with =, +, -, or @
 * is interpreted as a formula by Excel/Sheets/LibreOffice when the file is
 * opened, which can be abused for remote code execution or data
 * exfiltration if the value came from unsanitized user input (e.g. an
 * employee's "name" or "designation" field). We neutralize this by
 * prefixing a leading apostrophe, which every major spreadsheet app treats
 * as "force text" and strips from the visible value.
 */

const FORMULA_TRIGGER_CHARS = ["=", "+", "-", "@", "\t", "\r"];

export function sanitizeCsvCell(raw: unknown): string {
    if (raw === null || raw === undefined) return "";
    let value = typeof raw === "string" ? raw : String(raw);

    if (value.length > 0 && FORMULA_TRIGGER_CHARS.includes(value[0])) {
        value = `'${value}`;
    }

    // Standard CSV quoting: wrap in quotes and escape embedded quotes if the
    // value contains a comma, quote, or newline.
    if (/[",\n\r]/.test(value)) {
        value = `"${value.replace(/"/g, '""')}"`;
    }
    return value;
}

export function toCsv<T extends Record<string, any>>(
    rows: T[],
    columns: { key: keyof T; header: string }[]
): string {
    const headerLine = columns.map((c) => sanitizeCsvCell(c.header)).join(",");
    const lines = rows.map((row) =>
        columns.map((c) => sanitizeCsvCell(row[c.key])).join(",")
    );
    return [headerLine, ...lines].join("\r\n");
}

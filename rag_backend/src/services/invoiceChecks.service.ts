/**
 * Checks on what was read from an invoice. They catch most reading mistakes without any training: a GSTIN has a fixed
 * shape and a check character, and the tax lines must add up to the total. Pure functions, no I/O.
 */

const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** True when the 15 characters have the GSTIN shape, a state code from 01 to 38 (or 97/99) and the right check character. */
export function gstinValid(g: string | null | undefined): boolean {
    if (!g || !/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false;
    const state = Number(g.slice(0, 2));
    if (!((state >= 1 && state <= 38) || state === 97 || state === 99)) return false;
    let sum = 0;
    for (let i = 0; i < 14; i++) {
        const v = CHARS.indexOf(g[i]) * (i % 2 === 0 ? 1 : 2);
        sum += Math.floor(v / 36) + (v % 36);
    }
    return CHARS[(36 - (sum % 36)) % 36] === g[14];
}

const TO_DIGIT: Record<string, string> = { O: "0", Q: "0", D: "0", I: "1", L: "1", Z: "2", S: "5", B: "8", G: "6" };
const TO_LETTER: Record<string, string> = { "0": "O", "1": "I", "2": "Z", "5": "S", "8": "B", "6": "G" };
// What each of the 15 places must be: D digit, L letter, A either.
const SHAPE = "DDLLLLLDDDDLAZA";

/** Fixes the look-alike mix-ups a reader makes (O for 0, I for 1, S for 5, B for 8) and keeps the result only if it passes the check character. */
export function repairGstin(raw: string | null | undefined): string | null {
    const t = (raw ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "");
    if (t.length !== 15) return null;
    if (gstinValid(t)) return t;
    const fixed = [...t].map((c, i) => (SHAPE[i] === "D" && /[A-Z]/.test(c) ? TO_DIGIT[c] ?? c : SHAPE[i] === "L" && /\d/.test(c) ? TO_LETTER[c] ?? c : SHAPE[i] === "Z" ? "Z" : c)).join("");
    if (gstinValid(fixed)) return fixed;
    // The 13th place may be a digit or a letter, so a look-alike there has to be tried both ways.
    const swap13 = TO_DIGIT[fixed[12]] ?? TO_LETTER[fixed[12]];
    if (swap13 && gstinValid(fixed.slice(0, 12) + swap13 + fixed.slice(13))) return fixed.slice(0, 12) + swap13 + fixed.slice(13);
    // The check character itself may be the misread one: try each look-alike for it.
    const alt = fixed.slice(0, 14);
    for (const c of CHARS) if (gstinValid(alt + c) && (c === fixed[14] || TO_DIGIT[fixed[14]] === c || TO_LETTER[fixed[14]] === c)) return alt + c;
    return null;
}

/** Finds a GSTIN anywhere in the text, tolerating look-alike mix-ups. Returns it only when the check character agrees. */
export function findGstin(text: string): string | null {
    const exact = text.match(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/g) ?? [];
    for (const g of exact) if (gstinValid(g)) return g;
    for (const m of text.matchAll(/\b[0-9A-Z]{15}\b/gi)) { const r = repairGstin(m[0]); if (r) return r; }
    return exact[0] ?? null;
}

const nums = (l: string) => (l.match(/\d[\d,]*\.?\d*/g) ?? []).map((s) => Number(s.replace(/,/g, ""))).filter((n) => Number.isFinite(n) && n > 0);
const lastOn = (lines: string[], re: RegExp, not?: RegExp) => {
    for (const l of [...lines].reverse()) if (re.test(l) && !(not && not.test(l))) { const n = nums(l); if (n.length) return n[n.length - 1]; }
    return null;
};

export interface Totals { taxable: number | null; tax: number; total: number | null; adds: boolean | null }

/** Reads the taxable value, the taxes and the total off the invoice's lines and says whether they add up (within a rupee). */
export function totalsOf(text: string): Totals {
    const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
    const taxable = lastOn(lines, /(taxable|sub ?total|total before tax|net amount)/i);
    const cgst = lastOn(lines, /\bcgst\b/i, /%\s*$/) ?? 0, sgst = lastOn(lines, /\b(sgst|utgst)\b/i) ?? 0, igst = lastOn(lines, /\bigst\b/i) ?? 0;
    const total = lastOn(lines, /(grand total|total amount|net payable|amount payable|total payable|invoice total|balance due|\btotal\b)/i, /(sub ?total|taxable|tax|gst|before)/i);
    const tax = cgst + sgst + igst;
    // A percentage ("CGST 9%") on its own is not an amount; only trust tax amounts that are not just the rate.
    const adds = taxable != null && total != null && tax > 0 ? Math.abs(taxable + tax - total) <= Math.max(1, total * 0.001) : null;
    return { taxable, tax, total, adds };
}

/** Plain-language warnings for the person confirming the form. Empty means nothing looked wrong. */
export function warningsFor(r: { vendorGstin: string | null; purchaseCost: number | null; purchaseDate: string | null }, text: string): string[] {
    const out: string[] = [];
    if (r.vendorGstin && !gstinValid(r.vendorGstin)) out.push("The GST number does not pass its check, so one character may be misread.");
    const t = totalsOf(text);
    if (t.adds === false) out.push("The amount and taxes on the invoice do not add up, so check the price.");
    if (r.purchaseCost != null && t.total != null && Math.abs(t.total - r.purchaseCost) > 1) out.push("The price may be not quite right: check it against the invoice total.");
    if (r.purchaseDate && r.purchaseDate > new Date().toLocaleDateString("en-CA")) out.push("The date is in the future, so check it.");
    return out;
}

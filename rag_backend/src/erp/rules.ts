// Pure ERP rules (no database): numbering patterns, GSTIN/PAN checks, unit conversion, Indian money words.
// Specs: docs/erp F02, F10, F11, F06.

/** Financial year label for a date: 1 Apr 2026 .. 31 Mar 2027 -> "2627". */
export function fyLabel(d: Date, startMonth = 4): string {
  const y = d.getFullYear(), m = d.getMonth() + 1;
  const start = m >= startMonth ? y : y - 1;
  return `${String(start).slice(2)}${String(start + 1).slice(2)}`;
}

export interface PatternCtx { n: number; site?: string; fy: string; date: Date; entity?: string }

/** Tokens: {N} {N:5} {SITE} {FY} {YYYY} {YY} {MM} {ENTITY}. Unknown tokens are an error, never silently kept. */
export function renderNumber(pattern: string, c: PatternCtx): string {
  return pattern.replace(/\{([A-Z]+)(?::(\d+))?\}/g, (_m, tok: string, pad?: string) => {
    switch (tok) {
      case "N": return String(c.n).padStart(pad ? +pad : 0, "0");
      case "SITE": return c.site ?? "";
      case "FY": return c.fy;
      case "YYYY": return String(c.date.getFullYear());
      case "YY": return String(c.date.getFullYear()).slice(2);
      case "MM": return String(c.date.getMonth() + 1).padStart(2, "0");
      case "ENTITY": return c.entity ?? "";
      default: throw new Error(`Unknown numbering token {${tok}}`);
    }
  });
}

/** GST rule 46: invoice number is at most 16 characters of letters, digits, / and -. */
export function checkInvoiceNumber(s: string, max = 16): string | null {
  if (s.length > max) return `Number "${s}" is ${s.length} characters; the limit is ${max}.`;
  if (!/^[A-Za-z0-9/-]+$/.test(s)) return `Number "${s}" may only use letters, digits, "/" and "-".`;
  return null;
}

const GST_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
/** GSTIN: 15 chars, state code, PAN, entity no, Z, mod-36 check character. */
export function validGstin(g: string): boolean {
  if (!/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(g)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const p = GST_CHARS.indexOf(g[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return GST_CHARS[(36 - (sum % 36)) % 36] === g[14];
}
/** PAN inside a GSTIN must equal the party's PAN. */
export const panOfGstin = (g: string) => g.slice(2, 12);
export const stateOfGstin = (g: string) => g.slice(0, 2);

export interface Unit { dimension: string; to_base: number }
/** Convert only inside one dimension (kg<->g yes, kg<->nos no). Item-specific factors are handled by the caller. */
export function convert(qty: number, from: Unit, to: Unit): number {
  if (from.dimension !== to.dimension) throw new Error(`Cannot convert ${from.dimension} to ${to.dimension} without an item-specific factor.`);
  return (qty * from.to_base) / to.to_base;
}

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const below100 = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? " " + ONES[n % 10] : ""}`);
const below1000 = (n: number) => (n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred${n % 100 ? " " + below100(n % 100) : ""}` : below100(n));
/** Amount in words with lakh/crore grouping, from integer paise. 12345678 paise -> "One Lakh Twenty Three Thousand Four Hundred Fifty Six Rupees and Seventy Eight Paise Only". */
export function rupeesInWords(paise: number): string {
  if (!Number.isInteger(paise) || paise < 0) throw new Error("Amount must be whole paise, not negative.");
  let r = Math.floor(paise / 100); const p = paise % 100;
  const parts: string[] = [];
  for (const [div, name] of [[10000000, "Crore"], [100000, "Lakh"], [1000, "Thousand"]] as const) {
    const q = Math.floor(r / div); if (q) parts.push(`${below100(q)} ${name}`); r %= div;
  }
  if (r) parts.push(below1000(r));
  const rs = parts.join(" ") || "Zero";
  return `${rs} Rupees${p ? ` and ${below100(p)} Paise` : ""} Only`;
}

/** Split an amount in paise across weights without losing a paisa (largest remainder). */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!sum) throw new Error("Weights must not all be zero.");
  const raw = weights.map((w) => (total * w) / sum), out = raw.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).forEach(([, i]) => { if (left-- > 0) out[i]++; });
  return out;
}

// ---- W1: GST core (F45) and weighted-average cost (F46) ----
export type Supply = "intra" | "inter" | "export" | "sez";
/** Goods: where the movement ends. Only the state codes matter here; SEZ and export are flags from the party/document. */
export function placeOfSupply(supplierState: string, deliveryState: string | null, o: { export?: boolean; sez?: boolean } = {}): Supply {
  if (o.export) return "export";
  if (o.sez) return "sez";
  return deliveryState && deliveryState !== supplierState ? "inter" : "intra";
}
const half = (n: number) => Math.round(n); // Math.round is half-up for the positive paise we deal in
/** Tax on one line, in paise. intra -> CGST+SGST (each half the rate), inter/sez -> IGST, export -> none (zero-rated, LUT). */
export function gstOnLine(taxable: number, rateBp: number, supply: Supply, cessBp = 0): { head: "cgst" | "sgst" | "igst" | "cess"; bp: number; tax: number }[] {
  if (taxable < 0 || !Number.isInteger(taxable)) throw new Error("taxable value must be whole paise, not negative");
  const out: { head: "cgst" | "sgst" | "igst" | "cess"; bp: number; tax: number }[] = [];
  if (supply === "intra") { const t = half((taxable * rateBp) / 20000); out.push({ head: "cgst", bp: rateBp / 2, tax: t }, { head: "sgst", bp: rateBp / 2, tax: t }); }
  else if (supply !== "export") out.push({ head: "igst", bp: rateBp, tax: half((taxable * rateBp) / 10000) });
  if (cessBp && supply !== "export") out.push({ head: "cess", bp: cessBp, tax: half((taxable * cessBp) / 10000) });
  return out;
}
/** Rate row for an HSN on a date: effective-dated, longest matching prefix wins. */
export function pickRate<T extends { hsn_prefix: string; effective_from: string; effective_to: string | null }>(rows: T[], hsn: string, onDate: string): T | undefined {
  return rows.filter((r) => hsn.startsWith(r.hsn_prefix) && r.effective_from <= onDate && (!r.effective_to || r.effective_to >= onDate))
    .sort((a, b) => b.hsn_prefix.length - a.hsn_prefix.length || (a.effective_from < b.effective_from ? 1 : -1))[0];
}
/** Weighted average: an issue takes its share of the stock value; emptying the bucket takes all of it, so no paisa is left behind. */
export function issueValue(onHandQty: number, onHandValue: number, issueQty: number): number {
  if (issueQty > onHandQty || onHandQty <= 0) throw new Error("issue is larger than stock on hand");
  return issueQty === onHandQty ? onHandValue : Math.round((onHandValue * issueQty) / onHandQty);
}

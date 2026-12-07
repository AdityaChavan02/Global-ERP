import os from "os";
import { createWorker } from "tesseract.js";

/**
 * Reads a purchase invoice and proposes the asset's details, so nobody types them. It only proposes: the person
 * looks at the filled form and confirms (COMPLIANCE-REGISTER R2: document reading with human confirmation).
 * Reading happens on our own server (Tesseract for pictures, the text layer for PDFs); no invoice leaves the system
 * unless the organisation has switched outside AI on, and then it only fills what the local reading missed.
 */
export interface ReadInvoice {
    name: string | null; category: string | null; vendorName: string | null; vendorGstin: string | null; invoiceNumber: string | null;
    purchaseDate: string | null; purchaseCost: number | null; serial: string | null; warrantyUntil: string | null; readWith: "pdf-text" | "ocr" | "none";
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const iso = (y: number, m: number, d: number) => (y > 1990 && m >= 1 && m <= 12 && d >= 1 && d <= 31 ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null);

export function findDate(s: string): string | null {
    let m = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
    if (m) return iso(+m[1], +m[2], +m[3]);
    m = s.match(/\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})\b/);
    if (m) return iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
    m = s.match(/\b(\d{1,2})(?:st|nd|rd|th)?[\s\-]+([A-Za-z]{3})[a-z]*[\s,\-]+(\d{2,4})\b/);
    if (m && MONTHS.includes(m[2].toLowerCase())) return iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
    return null;
}

const num = (s: string) => { const n = Number(s.replace(/[^0-9.]/g, "")); return Number.isFinite(n) && n > 0 ? n : null; };

const KINDS: [RegExp, string][] = [
    [/\b(laptop|notebook|desktop|computer|\bpc\b|macbook|thinkpad)\b/i, "COMPUTER"],
    [/\b(ssd|hdd|hard (disk|drive)|pen ?drive|usb drive|flash drive)\b/i, "STORAGE_DRIVE"],
    [/\b(phone|mobile|iphone|smartphone|tablet|ipad)\b/i, "PHONE"],
    [/\b(printer|monitor|keyboard|mouse|scanner|projector|router|ups|webcam|headset)\b/i, "PERIPHERAL"],
    [/\b(chair|table|desk|cabinet|almirah|rack|sofa|locker)\b/i, "FURNITURE"],
    [/\b(vernier|caliper|micrometer|gauge|drill|grinder|wrench|multimeter|torque|tool)\b/i, "TOOL"],
    [/\b(cnc|vmc|lathe|milling|compressor|welding|press)\b/i, "LARGE_MACHINE"],
    [/\b(machine)\b/i, "MACHINE"],
    [/\b(car|bike|scooter|truck|tempo|vehicle)\b/i, "VEHICLE"],
];

/** Pure: turns the words on an invoice into the proposed fields. */
export function parseInvoiceText(text: string): Omit<ReadInvoice, "readWith"> {
    const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
    const flat = lines.join("\n");

    const gstin = flat.match(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/)?.[0] ?? null;

    const invoiceNumber = [...flat.matchAll(/(?:invoice|inv|bill)[ 	]*(?:no|number|#|num)?\.?[ 	]*[:\-#]?[ 	]*([A-Z0-9][A-Z0-9/\-]{2,24})/gi)].map((m) => m[1]).find((v) => /\d/.test(v)) ?? null;

    const dateLine = lines.find((l) => /\b(invoice\s*)?date\b/i.test(l) && findDate(l));
    const purchaseDate = (dateLine ? findDate(dateLine) : null) ?? findDate(flat);

    let purchaseCost: number | null = null;
    for (const l of [...lines].reverse()) {
        if (/(grand total|total amount|net payable|amount payable|total payable|invoice total|balance due|\btotal\b)/i.test(l) && !/sub ?total|tax|gst|cgst|sgst|igst/i.test(l)) {
            const nums = (l.match(/\d[\d,]*\.?\d*/g) ?? []).map(num).filter((n): n is number => n !== null);
            if (nums.length) { purchaseCost = nums[nums.length - 1]; break; }
        }
    }
    if (purchaseCost === null) {
        const nums = (flat.match(/(?:₹|rs\.?|inr)\s*([\d,]+\.?\d*)/gi) ?? []).map(num).filter((n): n is number => n !== null);
        if (nums.length) purchaseCost = Math.max(...nums);
    }

    const vendorName = lines.slice(0, 8).find((l) => /(pvt|ltd|llp|enterprises|traders|solutions|systems|stores|agency|industries|computers|electronics|corporation|infotech|technologies)\b/i.test(l) && l.length < 70)
        ?? lines.slice(0, 4).find((l) => !/invoice|bill|gst|date|^\W*$|^\d/i.test(l) && l.length > 3 && l.length < 60) ?? null;

    const serial = flat.match(/(?:serial|s\/n|sr\.?\s*no|imei)\s*(?:no|number|#)?\.?\s*[:\-#]?\s*([A-Z0-9][A-Z0-9\-]{5,30})/i)?.[1] ?? null;

    let name: string | null = null;
    const head = lines.findIndex((l) => /(description|particulars|item|product)/i.test(l) && /(qty|quantity|rate|amount|hsn|price)/i.test(l));
    if (head >= 0) {
        const row = lines.slice(head + 1, head + 5).find((l) => /[A-Za-z]{3}/.test(l) && !/total|tax|gst/i.test(l));
        if (row) name = row.replace(/^\s*\d+[.)]?\s+/, "").replace(/\s+(\d{4,8}\s+)?[\d,]+(\.\d+)?(\s+[\d,]+(\.\d+)?)*\s*$/, "").trim().slice(0, 80) || null;
    }
    const category = KINDS.find(([re]) => re.test(name ?? "") || re.test(flat))?.[1] ?? null;

    let warrantyUntil: string | null = null;
    const w = flat.match(/warranty[^0-9\n]{0,25}(\d{1,2})\s*(year|yr|month)/i);
    if (w && purchaseDate) {
        const d = new Date(`${purchaseDate}T12:00:00Z`);
        if (/month/i.test(w[2])) d.setUTCMonth(d.getUTCMonth() + +w[1]); else d.setUTCFullYear(d.getUTCFullYear() + +w[1]);
        warrantyUntil = d.toISOString().slice(0, 10);
    }
    return { name, category, vendorName, vendorGstin: gstin, invoiceNumber, purchaseDate, purchaseCost, serial, warrantyUntil };
}

async function textOf(buffer: Buffer, mime: string): Promise<{ text: string; how: ReadInvoice["readWith"] }> {
    if (mime === "application/pdf") {
        const pdf = ((await import("pdf-parse" as string)) as { default: (b: Buffer) => Promise<{ text?: string }> }).default;
        const out = await pdf(buffer).catch(() => null);
        const t = out?.text?.trim() ?? "";
        return t.length > 30 ? { text: t, how: "pdf-text" } : { text: "", how: "none" };
    }
    if (!/^image\/(png|jpe?g|webp|bmp|tiff)$/i.test(mime)) return { text: "", how: "none" };
    const worker = await createWorker("eng", 1, { cachePath: os.tmpdir() });
    try {
        const r = await worker.recognize(buffer);
        return { text: r.data.text ?? "", how: "ocr" };
    } finally { await worker.terminate().catch(() => undefined); }
}

export async function readAssetInvoice(buffer: Buffer, mime: string): Promise<ReadInvoice> {
    const { text, how } = await textOf(buffer, mime);
    const found = parseInvoiceText(text);
    // Outside AI is off unless the organisation opted in (plan §2.5); then it only fills what the local reading missed.
    if (process.env.ALLOW_EXTERNAL_AI === "true" && process.env.OPENROUTER_API_KEY && (!found.purchaseCost || !found.invoiceNumber || !found.name)) {
        try {
            const { extractInvoiceFields } = await import("./invoiceOcr.service");
            const x = await extractInvoiceFields(buffer, mime);
            found.purchaseCost ??= x.amount; found.invoiceNumber ??= x.invoiceNumber; found.purchaseDate ??= x.date; found.name ??= x.particulars?.slice(0, 80) ?? null;
        } catch { /* the local reading stands */ }
    }
    return { ...found, readWith: how };
}

import { companyName } from "../config/companyName";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { ENGINEERING_CLUSTER_LOGO } from "../config/companyLogos";

/** Training certificate, A4 landscape, on the Engineering Cluster Pune letterhead. */

const INK = rgb(0.12, 0.14, 0.2);
const MUTED = rgb(0.42, 0.45, 0.52);
const ACCENT = rgb(0.1, 0.27, 0.55);
const safe = (s: unknown) => String(s ?? "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[^\x20-\x7E -ÿ]/g, "").trim();

export async function renderCertificate(d: { name: string; training: string; certificateNo: string; date: Date; hours?: number | null; trainer?: string | null }): Promise<Buffer> {
    const doc = await PDFDocument.create();
    doc.setTitle(`Certificate - ${safe(d.name)}`);
    doc.setAuthor(`${companyName}`);
    const reg = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const ital = await doc.embedFont(StandardFonts.HelveticaOblique);
    const W = 841.89, H = 595.28;
    const page = doc.addPage([W, H]);
    page.drawRectangle({ x: 24, y: 24, width: W - 48, height: H - 48, borderColor: ACCENT, borderWidth: 3 });
    page.drawRectangle({ x: 34, y: 34, width: W - 68, height: H - 68, borderColor: rgb(0.78, 0.84, 0.94), borderWidth: 1 });
    const center = (t: string, y: number, size: number, font: typeof reg, color = INK) => page.drawText(safe(t), { x: (W - font.widthOfTextAtSize(safe(t), size)) / 2, y, size, font, color });
    try {
        const m = /^data:image\/png;base64,(.+)$/.exec(ENGINEERING_CLUSTER_LOGO);
        if (m) { const img = await doc.embedPng(Uint8Array.from(Buffer.from(m[1], "base64"))); const h = 50, w = Math.min((img.width / img.height) * h, 170); page.drawImage(img, { x: (W - w) / 2, y: H - 100, width: w, height: h }); }
    } catch { /* decoration only */ }
    center(`${companyName.toUpperCase()}`, H - 122, 13, bold);
    center("CERTIFICATE OF COMPLETION", H - 170, 26, bold, ACCENT);
    center("This is to certify that", H - 215, 12, ital, MUTED);
    center(d.name, H - 258, 28, bold);
    page.drawLine({ start: { x: W / 2 - 170, y: H - 268 }, end: { x: W / 2 + 170, y: H - 268 }, thickness: 0.8, color: MUTED });
    center("has successfully completed the training", H - 300, 12, ital, MUTED);
    center(d.training, H - 335, 19, bold, ACCENT);
    const meta = [d.hours ? `${d.hours} hours` : "", d.trainer ? `Trainer: ${safe(d.trainer)}` : "", `Date: ${d.date.toLocaleDateString("en-GB")}`].filter(Boolean).join("   |   ");
    center(meta, H - 365, 10.5, reg, INK);
    page.drawText("Authorised signatory", { x: W - 220, y: 92, size: 9.5, font: reg, color: MUTED });
    page.drawLine({ start: { x: W - 240, y: 108 }, end: { x: W - 80, y: 108 }, thickness: 0.7, color: MUTED });
    page.drawText(`Certificate no. ${safe(d.certificateNo)}`, { x: 80, y: 92, size: 9.5, font: reg, color: MUTED });
    return Buffer.from(await doc.save());
}

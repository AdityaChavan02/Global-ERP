import { companyName } from "../config/companyName";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { ENGINEERING_CLUSTER_LOGO } from "../config/companyLogos";

/** Employee ID card, standard card size (85.6 x 54 mm), front and back, with the Engineering Cluster Pune logo. */

export interface IdCardData {
    name: string;
    empNo: string;
    designation?: string | null;
    department?: string | null;
    bloodGroup?: string | null;
    photoDataUrl?: string | null;
    cardNo: string;
    issuedOn: string;
    validTo?: string | null;
    emergencyContact?: string | null;
    emergencyMobile?: string | null;
}

const W = 242.6, H = 153;
const INK = rgb(0.12, 0.14, 0.2);
const MUTED = rgb(0.42, 0.45, 0.52);
const ACCENT = rgb(0.1, 0.27, 0.55);
const safe = (s: unknown) => String(s ?? "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[^\x20-\x7E -ÿ]/g, "").trim();
const dmy = (k?: string | null) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(k ?? ""); return m ? `${m[3]}/${m[2]}/${m[1]}` : ""; };
const imgBytes = (url?: string | null) => { const m = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(url ?? ""); return m ? { png: /png/i.test(m[1]), bytes: Uint8Array.from(Buffer.from(m[2], "base64")) } : null; };

export async function renderIdCard(d: IdCardData): Promise<Buffer> {
    const doc = await PDFDocument.create();
    doc.setTitle(`ID card - ${safe(d.name)}`);
    doc.setAuthor(`${companyName}`);
    const reg = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    let logo: any = null;
    try { const l = imgBytes(ENGINEERING_CLUSTER_LOGO); if (l) logo = l.png ? await doc.embedPng(l.bytes) : await doc.embedJpg(l.bytes); } catch { /* optional */ }

    // front
    const f = doc.addPage([W, H]);
    f.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(1, 1, 1) });
    f.drawRectangle({ x: 0, y: H - 38, width: W, height: 38, color: ACCENT });
    if (logo) { const h = 26, w = Math.min((logo.width / logo.height) * h, 90); f.drawRectangle({ x: 8, y: H - 33, width: w + 8, height: 28, color: rgb(1, 1, 1) }); f.drawImage(logo, { x: 12, y: H - 32, width: w, height: h }); }
    f.drawText(`${companyName.toUpperCase()}`, { x: W - 8 - bold.widthOfTextAtSize(`${companyName.toUpperCase()}`, 7.5), y: H - 22, size: 7.5, font: bold, color: rgb(1, 1, 1) });
    // photo
    f.drawRectangle({ x: 12, y: 22, width: 64, height: 78, borderColor: rgb(0.8, 0.83, 0.9), borderWidth: 0.8, color: rgb(0.96, 0.97, 0.99) });
    try {
        const p = imgBytes(d.photoDataUrl);
        if (p) { const img = p.png ? await doc.embedPng(p.bytes) : await doc.embedJpg(p.bytes); f.drawImage(img, { x: 12.5, y: 22.5, width: 63, height: 77 }); }
        else f.drawText("PHOTO", { x: 30, y: 58, size: 7, font: reg, color: MUTED });
    } catch { f.drawText("PHOTO", { x: 30, y: 58, size: 7, font: reg, color: MUTED }); }
    const line = (label: string, value: string, y: number, big = false) => {
        f.drawText(label, { x: 86, y: y + (big ? 11 : 9), size: 5.8, font: reg, color: MUTED });
        let v = safe(value); const size = big ? 10 : 7.6;
        while (v.length > 3 && bold.widthOfTextAtSize(v, size) > W - 94) v = v.slice(0, -2);
        f.drawText(v, { x: 86, y, size, font: bold, color: INK });
    };
    line("NAME", d.name, 80, true);
    line("DESIGNATION", d.designation || "-", 62);
    line("DEPARTMENT", d.department || "-", 46);
    line("EMPLOYEE ID", d.empNo, 30);
    if (d.bloodGroup) f.drawText(`Blood group ${safe(d.bloodGroup)}`, { x: 86, y: 14, size: 6.5, font: bold, color: ACCENT });
    f.drawRectangle({ x: 0, y: 0, width: W, height: 5, color: ACCENT });

    // back
    const b = doc.addPage([W, H]);
    b.drawRectangle({ x: 0, y: H - 20, width: W, height: 20, color: ACCENT });
    b.drawText("IF FOUND, PLEASE RETURN TO", { x: 10, y: H - 14, size: 7, font: bold, color: rgb(1, 1, 1) });
    const t = (s: string, y: number, size = 6.8, font = reg, color = INK) => b.drawText(safe(s), { x: 10, y, size, font, color });
    t(`${companyName}`, H - 36, 8, bold);
    t("J535, Near Gavali Matha, MIDC, Bhosari, Pune 411026", H - 47, 6.3, reg, MUTED);
    t("training@enggclusterpune.com  |  www.enggclusterpune.com", H - 56, 6.3, reg, MUTED);
    if (d.emergencyContact || d.emergencyMobile) { t("Emergency contact", H - 76, 6, reg, MUTED); t(`${d.emergencyContact ?? ""} ${d.emergencyMobile ?? ""}`, H - 86, 7.4, bold); }
    t(`Card no. ${d.cardNo}`, 34, 6.5, bold);
    t(`Issued ${dmy(d.issuedOn)}${d.validTo ? `   Valid till ${dmy(d.validTo)}` : ""}`, 24, 6.3, reg, MUTED);
    t("This card is the property of the company. Lost cards need to be reported to HR.", 12, 5.6, reg, MUTED);
    return Buffer.from(await doc.save());
}

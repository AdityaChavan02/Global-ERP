import { companyName } from "../config/companyName";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { ENGINEERING_CLUSTER_LOGO } from "../config/companyLogos";

/** Salary revision and promotion letters on the Engineering Cluster Pune letterhead. Drawn directly, no browser needed. */

export interface SalaryLetterData {
    kind: "REVISION" | "PROMOTION";
    name: string;
    designation: string;
    department?: string | null;
    effectiveDate?: string | null; // yyyy-mm-dd
    annualCtc: number;
    letterNo?: string | null;
}

const INK = rgb(0.12, 0.14, 0.2);
const MUTED = rgb(0.42, 0.45, 0.52);
const ACCENT = rgb(0.1, 0.27, 0.55);
const safe = (s: unknown) => String(s ?? "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/[^\x20-\x7E -ÿ]/g, "").trim();
const inr = (n: number) => `INR ${Math.round(n).toLocaleString("en-IN")}`;
const dmy = (k?: string | null) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(k ?? ""); return m ? `${m[3]}/${m[2]}/${m[1]}` : "the date of this letter"; };

export async function renderSalaryLetter(d: SalaryLetterData): Promise<Buffer> {
    const doc = await PDFDocument.create();
    doc.setTitle(`${d.kind === "PROMOTION" ? "Promotion" : "Salary revision"} letter - ${safe(d.name)}`);
    doc.setAuthor(`${companyName}`);
    const reg = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const page = doc.addPage([595.28, 841.89]);
    const W = 595.28, H = 841.89, M = 56, CW = W - M * 2;
    try {
        const m = /^data:image\/png;base64,(.+)$/.exec(ENGINEERING_CLUSTER_LOGO);
        if (m) { const img = await doc.embedPng(Uint8Array.from(Buffer.from(m[1], "base64"))); const h = 36; page.drawImage(img, { x: M, y: H - 80, width: Math.min((img.width / img.height) * h, 130), height: h }); }
    } catch { /* decoration only */ }
    const title = `${companyName.toUpperCase()}`;
    page.drawText(title, { x: (W - bold.widthOfTextAtSize(title, 12)) / 2, y: H - 56, size: 12, font: bold, color: INK });
    const addr = "J535, Near Gavali Matha, MIDC, Bhosari, Pune, Maharashtra 411026";
    page.drawText(addr, { x: (W - reg.widthOfTextAtSize(addr, 7.5)) / 2, y: H - 70, size: 7.5, font: reg, color: MUTED });
    page.drawLine({ start: { x: M, y: H - 94 }, end: { x: W - M, y: H - 94 }, thickness: 1.4, color: ACCENT });

    let y = H - 130;
    page.drawText(`Ref: ${d.letterNo || "-"}`, { x: M, y, size: 9.5, font: reg, color: MUTED });
    const today = `Date: ${new Date().toLocaleDateString("en-GB")}`;
    page.drawText(today, { x: W - M - reg.widthOfTextAtSize(today, 9.5), y, size: 9.5, font: reg, color: INK });
    y -= 34;
    page.drawText(`To,`, { x: M, y, size: 10.5, font: reg, color: INK }); y -= 15;
    page.drawText(safe(d.name), { x: M, y, size: 10.5, font: bold, color: INK }); y -= 15;
    if (d.department) { page.drawText(safe(d.department), { x: M, y, size: 10, font: reg, color: MUTED }); y -= 15; }
    y -= 16;
    const heading = d.kind === "PROMOTION" ? "LETTER OF PROMOTION" : "REVISION OF REMUNERATION";
    page.drawText(heading, { x: (W - bold.widthOfTextAtSize(heading, 13)) / 2, y, size: 13, font: bold, color: ACCENT }); y -= 30;

    const wrap = (t: string, size: number, width: number) => {
        const lines: string[] = []; let line = "";
        for (const w of safe(t).split(/\s+/)) { const test = line ? `${line} ${w}` : w; if (reg.widthOfTextAtSize(test, size) > width && line) { lines.push(line); line = w; } else line = test; }
        lines.push(line); return lines;
    };
    const para = (t: string) => { for (const l of wrap(t, 10.5, CW)) { page.drawText(l, { x: M, y, size: 10.5, font: reg, color: INK }); y -= 15; } y -= 8; };
    para(`Dear ${safe(d.name).split(" ")[0]},`);
    para(d.kind === "PROMOTION"
        ? `We are pleased to inform you that, in recognition of your work and contribution, you are promoted to ${safe(d.designation)} with effect from ${dmy(d.effectiveDate)}.`
        : `We are pleased to inform you that your remuneration has been revised with effect from ${dmy(d.effectiveDate)}, in recognition of your work and contribution.`);

    const rows: [string, string][] = [["Designation", safe(d.designation)], ["Effective from", dmy(d.effectiveDate)], ["Annual CTC", inr(d.annualCtc)], ["Monthly (CTC / 12)", inr(d.annualCtc / 12)]];
    const boxH = rows.length * 19 + 14;
    page.drawRectangle({ x: M, y: y - boxH + 8, width: CW, height: boxH, color: rgb(0.955, 0.965, 0.985), borderColor: rgb(0.86, 0.88, 0.92), borderWidth: 0.6 });
    let by = y - 10;
    for (const [k, v] of rows) { page.drawText(k, { x: M + 14, y: by, size: 9, font: reg, color: MUTED }); page.drawText(v, { x: M + 150, y: by, size: 10.5, font: bold, color: INK }); by -= 19; }
    y -= boxH + 18;
    para("All other terms and conditions of your employment remain the same. Your salary is subject to statutory deductions. This revision is confidential: please do not share it.");
    para("We wish you continued success with us.");
    y -= 18;
    page.drawText(`For ${companyName}`, { x: M, y, size: 10.5, font: bold, color: INK }); y -= 40;
    page.drawLine({ start: { x: M, y: y + 14 }, end: { x: M + 150, y: y + 14 }, thickness: 0.7, color: MUTED });
    page.drawText("Authorised signatory, Human Resources", { x: M, y, size: 9.5, font: reg, color: INK });
    const foot = "This is a computer-generated letter. Email: training@enggclusterpune.com  |  www.enggclusterpune.com";
    page.drawText(foot, { x: (W - reg.widthOfTextAtSize(foot, 7)) / 2, y: 30, size: 7, font: reg, color: MUTED });
    return Buffer.from(await doc.save());
}

import { companyName } from "../config/companyName";
import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage } from "pdf-lib";
import { ENGINEERING_CLUSTER_LOGO } from "../config/companyLogos";

/**
 * Appointment letter on the company letterhead, drawn directly (no browser needed).
 * The terms follow the kind of hiring: an intern gets a fixed-period contract, a junior gets a
 * probation period after which they become permanent, anyone else a permanent appointment.
 * The wording is a standard template: the company's lawyer should confirm it before general use.
 */

export interface AppointmentLetterData {
    candidateName: string;
    designation: string;
    department?: string | null;
    joiningDate: string; // dd/mm/yyyy
    annualCtc?: number | null;
    hiringType?: string | null; // INTERN | JUNIOR | MANAGER | PERMANENT
    contractMonths?: number | null;
    probationMonths?: number | null;
    reportingTo?: string | null;
    workLocation?: string | null;
    issueDate?: string; // dd/mm/yyyy, today when missing
    signatoryName?: string | null;
    signatoryTitle?: string | null;
    /** Number from the letter register (ECP/HR/APPT/2026-27/001). Missing on a preview. */
    letterNo?: string | null;
}

const INK = rgb(0.12, 0.14, 0.2);
const MUTED = rgb(0.42, 0.45, 0.52);
const ACCENT = rgb(0.1, 0.27, 0.55);
const RULE = rgb(0.86, 0.88, 0.92);

const safe = (s: unknown) =>
    String(s ?? "")
        .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-")
        .replace(/[^\x20-\x7E -ÿ]/g, "").trim();
const inr = (n: number) => `INR ${Math.round(n).toLocaleString("en-IN")}`;
const dataUrlBytes = (url: string) => {
    const m = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(url);
    return m ? Uint8Array.from(Buffer.from(m[2], "base64")) : null;
};

/** Clauses that depend on the kind of hiring. */
export function appointmentTerms(d: AppointmentLetterData): { heading: string; intro: string; clauses: [string, string][] } {
    const prob = d.probationMonths && d.probationMonths > 0 ? d.probationMonths : 6;
    const months = d.contractMonths && d.contractMonths > 0 ? d.contractMonths : 6;
    const pay = d.annualCtc && d.annualCtc > 0
        ? `a consolidated remuneration of ${inr(d.annualCtc)} per annum (${inr(d.annualCtc / 12)} per month), subject to statutory deductions`
        : "the remuneration communicated to you in your offer";
    const common: [string, string][] = [
        ["Working hours and leave", "Your working hours, weekly off, holidays and leave will follow the company's policies in force from time to time."],
        ["Confidentiality", "You will keep confidential all business, technical, financial and personal information you receive during your engagement, during and after it."],
        ["Conduct and compliance", "You will follow the company's code of conduct, safety rules and policies, and carry out the lawful instructions given to you."],
        ["Documents", "This appointment is subject to the verification of the documents and details you have given. Please complete the joining forms sent to you before or on your joining date."],
    ];
    if (d.hiringType === "APPRENTICE") {
        return {
            heading: "LETTER OF APPOINTMENT - APPRENTICESHIP",
            intro: `We are pleased to engage you as ${safe(d.designation)} (Apprentice) for a fixed period of training.`,
            clauses: [
                ["Period", `Your apprenticeship is for ${months} month${months === 1 ? "" : "s"} from ${safe(d.joiningDate)}. It ends on its own on the last day of this period without any further notice. It may be extended only in writing.`],
                ["Stipend", `You will receive ${pay}.`],
                ["Training", "You will be trained on the job under a named supervisor and your progress will be reviewed during the period."],
                ["Nature of engagement", "This is a training engagement for a fixed period. It does not promise permanent employment unless the company says so in writing."],
                ["Ending early", "Either side may end the apprenticeship earlier by giving 7 days' written notice."],
                ...common,
            ],
        };
    }
    if (d.hiringType === "INTERN") {
        return {
            heading: "LETTER OF APPOINTMENT - INTERNSHIP",
            intro: `We are pleased to appoint you as ${safe(d.designation)} (Intern) on a fixed-term contract.`,
            clauses: [
                ["Period", `Your internship is for ${months} month${months === 1 ? "" : "s"} from ${safe(d.joiningDate)}. It ends on its own on the last day of this period without any further notice. It may be extended only in writing.`],
                ["Remuneration", `You will receive ${pay}.`],
                ["Nature of engagement", "This is a fixed-term engagement. It does not promise permanent employment, and the period is not counted as probation or service for any later appointment unless the company says so in writing."],
                ["Ending early", "Either side may end the internship earlier by giving 7 days' written notice."],
                ...common,
            ],
        };
    }
    if (d.hiringType === "JUNIOR") {
        return {
            heading: "LETTER OF APPOINTMENT",
            intro: `We are pleased to appoint you as ${safe(d.designation)}, with a probation period, after which you will be made a permanent employee of the company.`,
            clauses: [
                ["Probation", `You will be on probation for ${prob} month${prob === 1 ? "" : "s"} from ${safe(d.joiningDate)}. Your work and conduct will be reviewed during this time.`],
                ["Confirmation", "If your performance is satisfactory, you will be confirmed as a permanent employee in writing at the end of probation. The company may extend probation once, in writing, if a review is still pending."],
                ["Remuneration", `You will receive ${pay}.`],
                ["Notice", "During probation either side may end the employment by giving 15 days' written notice. After confirmation the notice period is 30 days."],
                ...common,
            ],
        };
    }
    return {
        heading: "LETTER OF APPOINTMENT",
        intro: `We are pleased to appoint you as ${safe(d.designation)}${d.hiringType === "MANAGER" ? " (Manager)" : ""} on a permanent basis.`,
        clauses: [
            ["Probation", d.probationMonths ? `You will be on probation for ${prob} month${prob === 1 ? "" : "s"} from ${safe(d.joiningDate)}, after which you will be confirmed in writing.` : `Your employment starts on ${safe(d.joiningDate)} and will be confirmed in writing after a satisfactory review.`],
            ["Remuneration", `You will receive ${pay}.`],
            ["Notice", "Either side may end the employment by giving 30 days' written notice (15 days during probation)."],
            ...common,
        ],
    };
}

export async function renderAppointmentLetter(d: AppointmentLetterData): Promise<Buffer> {
    const doc = await PDFDocument.create();
    doc.setTitle(`Appointment letter - ${safe(d.candidateName)}`);
    doc.setAuthor(`${companyName}`);
    const reg = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const W = 595.28, H = 841.89, M = 56, CW = W - M * 2;
    const logos: { left: any; right: any } = { left: null, right: null };
    try {
        const l = dataUrlBytes(ENGINEERING_CLUSTER_LOGO); if (l) logos.left = await doc.embedPng(l);
    } catch { /* decoration only */ }

    let page: PDFPage = doc.addPage([W, H]);
    let y = H - 50;

    const letterhead = (p: PDFPage) => {
        if (logos.left) { const h = 34, w = Math.min((logos.left.width / logos.left.height) * h, 120); p.drawImage(logos.left, { x: M, y: H - 78, width: w, height: h }); }
        if (logos.right) { const h = 30, w = Math.min((logos.right.width / logos.right.height) * h, 110); p.drawImage(logos.right, { x: W - M - w, y: H - 76, width: w, height: h }); }
        const t = `${companyName.toUpperCase()}`;
        p.drawText(t, { x: (W - bold.widthOfTextAtSize(t, 11)) / 2, y: H - 56, size: 11, font: bold, color: INK });
        const a = "J535, Near Gavali Matha, MIDC, Bhosari, Pune, Pimpri-Chinchwad, Maharashtra 411026";
        p.drawText(a, { x: (W - reg.widthOfTextAtSize(a, 7.5)) / 2, y: H - 70, size: 7.5, font: reg, color: MUTED });
        p.drawLine({ start: { x: M, y: H - 92 }, end: { x: W - M, y: H - 92 }, thickness: 1.4, color: ACCENT });
    };
    const footer = (p: PDFPage, n: number) => {
        const f = "This is a computer-generated letter. Email: training@enggclusterpune.com  |  www.enggclusterpune.com";
        p.drawText(f, { x: (W - reg.widthOfTextAtSize(f, 7)) / 2, y: 30, size: 7, font: reg, color: MUTED });
        p.drawText(`Page ${n}`, { x: W - M - 30, y: 30, size: 7, font: reg, color: MUTED });
    };
    letterhead(page);
    y = H - 122;
    let pageNo = 1;
    const ensure = (need: number) => {
        if (y - need < 70) {
            footer(page, pageNo);
            page = doc.addPage([W, H]); pageNo++;
            letterhead(page);
            y = H - 122;
        }
    };
    const wrap = (text: string, font: PDFFont, size: number, width: number): string[] => {
        const out: string[] = [];
        for (const para of safe(text).split(/\n/)) {
            let line = "";
            for (const word of para.split(/\s+/)) {
                const test = line ? `${line} ${word}` : word;
                if (font.widthOfTextAtSize(test, size) > width && line) { out.push(line); line = word; } else line = test;
            }
            out.push(line);
        }
        return out;
    };
    const para = (text: string, size = 10, font = reg, color = INK, gap = 7, indent = 0) => {
        for (const ln of wrap(text, font, size, CW - indent)) {
            ensure(size + 4);
            page.drawText(ln, { x: M + indent, y, size, font, color });
            y -= size + 4;
        }
        y -= gap;
    };

    const issue = d.issueDate || new Date().toLocaleDateString("en-GB");
    page.drawText(`Date: ${safe(issue)}`, { x: W - M - reg.widthOfTextAtSize(`Date: ${safe(issue)}`, 9.5), y, size: 9.5, font: reg, color: INK });
    page.drawText(`Ref: ${d.letterNo || "assigned when the letter is sent"}`, { x: M, y, size: 9.5, font: reg, color: MUTED });
    y -= 30;
    para(`To,\n${safe(d.candidateName)}`, 10.5, bold, INK, 12);

    const terms = appointmentTerms(d);
    const title = terms.heading;
    ensure(30);
    page.drawText(title, { x: (W - bold.widthOfTextAtSize(title, 12.5)) / 2, y, size: 12.5, font: bold, color: ACCENT });
    y -= 26;

    para(`Dear ${safe(d.candidateName).split(" ")[0] || "Candidate"},`, 10, reg, INK, 8);
    para(terms.intro, 10, reg, INK, 10);

    // key details box
    const details: [string, string][] = [
        ["Designation", safe(d.designation)],
        ["Department", safe(d.department) || "-"],
        ["Date of joining", safe(d.joiningDate)],
        ["Reporting to", safe(d.reportingTo) || "As informed on joining"],
        ["Place of work", safe(d.workLocation) || "Pune"],
    ];
    const boxH = details.length * 17 + 14;
    ensure(boxH + 14);
    page.drawRectangle({ x: M, y: y - boxH + 6, width: CW, height: boxH, color: rgb(0.955, 0.965, 0.985), borderColor: RULE, borderWidth: 0.6 });
    let by = y - 8;
    for (const [k, v] of details) {
        page.drawText(k, { x: M + 14, y: by, size: 8.5, font: reg, color: MUTED });
        page.drawText(v, { x: M + 130, y: by, size: 9.5, font: bold, color: INK });
        by -= 17;
    }
    y -= boxH + 16;

    terms.clauses.forEach(([head, body], i) => {
        ensure(34);
        page.drawText(`${i + 1}. ${safe(head)}`, { x: M, y, size: 10, font: bold, color: ACCENT });
        y -= 14;
        para(body, 10, reg, INK, 7, 14);
    });

    para("Please sign and return a copy of this letter as your acceptance of the terms above. We look forward to working with you.", 10, reg, INK, 16);
    ensure(90);
    para(`For ${companyName}`, 10, bold, INK, 36);
    page.drawLine({ start: { x: M, y: y + 22 }, end: { x: M + 150, y: y + 22 }, thickness: 0.7, color: MUTED });
    para(`${safe(d.signatoryName) || "Authorised signatory"}${d.signatoryTitle ? "\n" + safe(d.signatoryTitle) : "\nHuman Resources"}`, 9.5, reg, INK, 14);
    ensure(50);
    page.drawLine({ start: { x: W - M - 170, y: y }, end: { x: W - M, y: y }, thickness: 0.7, color: MUTED });
    page.drawText("Accepted: signature and date", { x: W - M - 170, y: y - 12, size: 8.5, font: reg, color: MUTED });
    footer(page, pageNo);
    return Buffer.from(await doc.save());
}

import prisma from "../prisma/client";
import { advanceAccount } from "./advanceAccount.service";
import { companyName } from "../config/companyName";
import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage } from "pdf-lib";
import { ENGINEERING_CLUSTER_LOGO } from "../config/companyLogos";

/**
 * Payslip PDF, drawn directly (no browser needed). A4 portrait, content centred with generous margins:
 * letterhead, employee details, a strip of day counts, earnings and deductions side by side, the net pay,
 * the leave account, and a signature line. Light rules and soft shading instead of heavy table borders.
 * Amounts are shown as INR because the standard PDF fonts have no rupee sign.
 */

export interface PayslipPdfData {
    employeeName: string;
    empNo: string;
    designation?: string | null;
    department?: string | null;
    dateOfJoining?: string | null;
    bankName?: string | null;
    bankAccount?: string | null;
    pan?: string | null;
    uan?: string | null;
    payMonth: number;
    payYear: number;
    totalDays: number;
    paidDays: number;
    lopDays: number;
    workedDays?: number | null;
    holidayDays?: number | null;
    weeklyOffDays?: number | null;
    arrearDays?: number | null;
    arrearAdjusted?: number | null;
    arrearBalance?: number | null;
    leaveAdjusted?: number | null;
    clEarned?: number | null;
    clTaken?: number | null;
    clBalance?: number | null;
    basicSalary: number;
    hra: number;
    conveyance: number;
    medicalAllowance: number;
    flexiAllowance: number;
    overtime?: number | null;
    otHours?: number | null;
    grossEarnings: number;
    epf: number;
    esi: number;
    pt: number;
    tds?: number | null;
    advance?: number | null;
    emi?: number | null;
    totalDeductions: number;
    netPayable: number;
    /** Full monthly earnings before loss of pay, and the loss-of-pay amount. When set, earnings are shown in full and loss of pay is a deduction. */
    fullBasic?: number | null;
    fullHra?: number | null;
    fullConveyance?: number | null;
    fullMedical?: number | null;
    fullFlexi?: number | null;
    lopAmount?: number | null;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const INK = rgb(0.12, 0.14, 0.2);
const MUTED = rgb(0.42, 0.45, 0.52);
const ACCENT = rgb(0.1, 0.27, 0.55);
const SOFT = rgb(0.955, 0.965, 0.985);
const RULE = rgb(0.86, 0.88, 0.92);

const money = (n: number | null | undefined) =>
    (Number.isFinite(Number(n)) ? Number(n) : 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (n: number | null | undefined) => (Number.isFinite(Number(n)) ? Math.round(Number(n) * 100) / 100 : 0);

function words(amount: number): string {
    const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
    const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
    const w = (n: number): string => {
        if (n < 20) return a[n];
        if (n < 100) return b[Math.floor(n / 10)] + (n % 10 ? " " + a[n % 10] : "");
        if (n < 1000) return a[Math.floor(n / 100)] + " Hundred" + (n % 100 ? " " + w(n % 100) : "");
        if (n < 100000) return w(Math.floor(n / 1000)) + " Thousand" + (n % 1000 ? " " + w(n % 1000) : "");
        if (n < 10000000) return w(Math.floor(n / 100000)) + " Lakh" + (n % 100000 ? " " + w(n % 100000) : "");
        return w(Math.floor(n / 10000000)) + " Crore" + (n % 10000000 ? " " + w(n % 10000000) : "");
    };
    const r = Math.round(Math.abs(amount));
    return r === 0 ? "INR Zero Only" : `INR ${w(r).trim()} Only`;
}

/** Keeps only characters the standard PDF font can draw. */
const safe = (s: unknown) =>
    String(s ?? "")
        .replace(/[‘’]/g, "'")
        .replace(/[“”]/g, '"')
        .replace(/[–—]/g, "-")
        .replace(/[^\x20-\x7E -ÿ]/g, "")
        .trim();

function dataUrlBytes(url: string): Uint8Array | null {
    const m = /^data:image\/(png|jpe?g);base64,(.+)$/i.exec(url);
    return m ? Uint8Array.from(Buffer.from(m[2], "base64")) : null;
}

/** The advance record to print, when payroll ticked "show on payslip" for that month. */
async function advanceLine(d: PayslipPdfData): Promise<string | null> {
    const month = `${d.payYear}-${String(d.payMonth).padStart(2, "0")}`;
    const entry = await prisma.salaryAdvanceDeduction.findUnique({ where: { employeeId_month: { employeeId: String(d.empNo), month } } });
    if (!entry?.showOnPayslip) return null;
    const upTo = (await advanceAccount(String(d.empNo))).history.filter((l) => l.date <= `${month}-31`);
    const sum = (k: "GIVEN" | "REPAID") => upTo.filter((l) => l.kind === k).reduce((a, l) => a + l.amount, 0);
    const rs = (n: number) => `Rs ${Math.round(n).toLocaleString("en-IN")}`;
    return `Salary advance: given ${rs(sum("GIVEN"))}, taken from this salary ${rs(entry.deductFromPayslip ? entry.deductAmount : 0)}, paid back so far ${rs(sum("REPAID"))}, still to pay ${rs(Math.max(0, sum("GIVEN") - sum("REPAID")))}.`;
}

export async function renderPayslipPdf(d: PayslipPdfData): Promise<Buffer> {
    const doc = await PDFDocument.create();
    const monthName = MONTHS[Math.min(11, Math.max(0, (d.payMonth || 1) - 1))];
    doc.setTitle(`Payslip ${safe(d.employeeName)} ${monthName} ${d.payYear}`);
    doc.setAuthor(`${companyName}`);
    doc.setSubject(`Payslip for ${monthName} ${d.payYear}`);
    const page = doc.addPage([595.28, 841.89]);
    const reg = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);

    const W = page.getWidth();
    const M = 46; // side margin: content is centred
    const CW = W - M * 2;
    let y = page.getHeight() - 52; // comfortable top margin

    const text = (p: PDFPage, s: string, x: number, yy: number, size: number, font: PDFFont, color = INK) =>
        p.drawText(safe(s), { x, y: yy, size, font, color });
    const textRight = (s: string, xr: number, yy: number, size: number, font: PDFFont, color = INK) => {
        const t = safe(s);
        text(page, t, xr - font.widthOfTextAtSize(t, size), yy, size, font, color);
    };
    const textCenter = (s: string, cx: number, yy: number, size: number, font: PDFFont, color = INK) => {
        const t = safe(s);
        text(page, t, cx - font.widthOfTextAtSize(t, size) / 2, yy, size, font, color);
    };
    const rule = (yy: number, x1 = M, x2 = W - M, color = RULE, thick = 0.7) =>
        page.drawLine({ start: { x: x1, y: yy }, end: { x: x2, y: yy }, thickness: thick, color });

    // ── Letterhead ──────────────────────────────────────────────
    try {
        const left = dataUrlBytes(ENGINEERING_CLUSTER_LOGO);
        if (left) {
            const img = /image\/png/i.test(ENGINEERING_CLUSTER_LOGO) ? await doc.embedPng(left) : await doc.embedJpg(left);
            const h = 34, w = (img.width / img.height) * h;
            page.drawImage(img, { x: M, y: y - 26, width: Math.min(w, 120), height: h });
        }
    } catch { /* logos are decoration only */ }
    textCenter(`${companyName.toUpperCase()}`, W / 2, y - 6, 11, bold, INK);
    textCenter("J535, Near Gavali Matha, MIDC, Bhosari, Pune, Pimpri-Chinchwad, Maharashtra 411026", W / 2, y - 20, 7.5, reg, MUTED);
    y -= 44;
    rule(y, M, W - M, ACCENT, 1.4);
    y -= 26;
    textCenter(`PAYSLIP  |  ${monthName.toUpperCase()} ${d.payYear}`, W / 2, y, 11, bold, ACCENT);
    y -= 22;

    // ── Employee details (two columns, no boxes) ────────────────
    const detail: [string, string][] = [
        ["Employee", d.employeeName],
        ["Employee ID", d.empNo],
        ["Designation", d.designation || "-"],
        ["Department", d.department || "-"],
        ["Date of joining", d.dateOfJoining || "-"],
        ["PAN", d.pan || "-"],
        ["UAN", d.uan || "-"],
    ];
    const bankText = d.bankName ? `${d.bankName}${d.bankAccount ? "  |  A/c " + d.bankAccount : ""}` : (d.bankAccount ? `A/c ${d.bankAccount}` : "-");
    const colW = CW / 2;
    detail.forEach(([k, v], i) => {
        const col = i % 2, row = Math.floor(i / 2);
        const x = M + col * colW;
        const yy = y - row * 17;
        text(page, k, x, yy, 7.8, reg, MUTED);
        let val = safe(v);
        while (val.length > 2 && bold.widthOfTextAtSize(val, 9.2) > colW - 84) val = val.slice(0, -2);
        text(page, val, x + 76, yy, 9.2, bold, INK);
    });
    const bankY = y - Math.ceil(detail.length / 2) * 17;
    text(page, "Bank", M, bankY, 7.8, reg, MUTED);
    let bank = safe(bankText);
    while (bank.length > 2 && bold.widthOfTextAtSize(bank, 9.2) > CW - 84) bank = bank.slice(0, -2);
    text(page, bank, M + 76, bankY, 9.2, bold, INK);
    y -= Math.ceil(detail.length / 2) * 17 + 26;

    // ── Day counts: a soft strip of figures ─────────────────────
    const stripH = 46;
    page.drawRectangle({ x: M, y: y - stripH, width: CW, height: stripH, color: SOFT, borderColor: RULE, borderWidth: 0.6 });
    const total = num(d.totalDays) || 30;
    const cells: [string, string, string?][] = [
        ["Days worked", `${num(d.workedDays)} / ${total}`],
        ["Paid holidays", `${num(d.holidayDays)}`],
        ["Weekly offs", `${num(d.weeklyOffDays)}`],
        ["Arrears", `${num(d.arrearDays)}`, `used ${num(d.arrearAdjusted)}, left ${num(d.arrearBalance)}`],
        ["Loss of pay", `${num(d.lopDays)}`],
        ["Paid days", `${num(d.paidDays)} / ${total}`],
    ];
    const cellW = CW / cells.length;
    cells.forEach(([label, value, sub], i) => {
        const cx = M + cellW * i + cellW / 2;
        textCenter(label, cx, y - 14, 7.3, reg, MUTED);
        textCenter(value, cx, y - 28, 11, bold, i === cells.length - 1 ? ACCENT : INK);
        if (sub) textCenter(sub, cx, y - 38.5, 6.3, reg, MUTED);
        if (i > 0) page.drawLine({ start: { x: M + cellW * i, y: y - 8 }, end: { x: M + cellW * i, y: y - stripH + 8 }, thickness: 0.5, color: RULE });
    });
    y -= stripH + 22;

    // ── Earnings and deductions side by side ────────────────────
    const gap = 26;
    const half = (CW - gap) / 2;
    const xL = M, xR = M + half + gap;
    const section = (title: string, x: number) => {
        text(page, title, x, y, 8.2, bold, ACCENT);
        rule(y - 6, x, x + half, ACCENT, 1);
    };
    section("EARNINGS", xL);
    section("DEDUCTIONS", xR);

    // Loss of pay is a deduction: earnings are shown in full and the amount lost is taken off below.
    const lop = num(d.lopAmount);
    const showFull = lop > 0 && d.fullBasic != null;
    const earnings: [string, number][] = showFull ? [
        ["Basic salary", num(d.fullBasic)],
        ["House rent allowance", num(d.fullHra)],
        ["Special / flexi allowance", num(d.fullFlexi)],
        ["Conveyance allowance", num(d.fullConveyance)],
        ["Medical allowance", num(d.fullMedical)],
    ] : [
        ["Basic salary", d.basicSalary],
        ["House rent allowance", d.hra],
        ["Special / flexi allowance", d.flexiAllowance],
        ["Conveyance allowance", d.conveyance],
        ["Medical allowance", d.medicalAllowance],
    ];
    if (num(d.overtime) > 0) earnings.push([`Overtime${num(d.otHours) ? ` (${num(d.otHours)} h)` : ""}`, num(d.overtime)]);
    const grossShown = showFull ? earnings.reduce((s, e) => s + num(e[1]), 0) : d.grossEarnings;
    const deductionsShown = showFull ? num(d.totalDeductions) + lop : d.totalDeductions;
    const deductions: [string, number][] = [];
    if (showFull) deductions.push([`Loss of pay (${num(d.lopDays)} ${num(d.lopDays) === 1 ? "day" : "days"})`, lop]);
    deductions.push(["Provident fund (PF)", d.epf], ["ESI", d.esi], ["Professional tax", d.pt]);
    if (num(d.tds) > 0) deductions.push(["Income tax (TDS)", num(d.tds)]);
    if (num(d.advance) > 0) deductions.push(["Salary advance", num(d.advance)]);
    if (num(d.emi) > 0) deductions.push(["Bank EMI (paid by company)", num(d.emi)]);

    const rows = Math.max(earnings.length, deductions.length);
    const rowH = 19;
    let ry = y - 24;
    for (let i = 0; i < rows; i++) {
        if (i % 2 === 0) {
            page.drawRectangle({ x: xL, y: ry - 5, width: half, height: rowH, color: SOFT });
            page.drawRectangle({ x: xR, y: ry - 5, width: half, height: rowH, color: SOFT });
        }
        const e = earnings[i], de = deductions[i];
        if (e) { text(page, e[0], xL + 6, ry, 9, reg); textRight(money(e[1]), xL + half - 6, ry, 9, reg); }
        if (de) { text(page, de[0], xR + 6, ry, 9, reg); textRight(money(de[1]), xR + half - 6, ry, 9, reg); }
        ry -= rowH;
    }
    ry += 2;
    rule(ry, xL, xL + half, INK, 0.9);
    rule(ry, xR, xR + half, INK, 0.9);
    ry -= 15;
    text(page, "Gross earnings", xL + 6, ry, 9.5, bold);
    textRight(money(grossShown), xL + half - 6, ry, 9.5, bold);
    text(page, "Total deductions", xR + 6, ry, 9.5, bold);
    textRight(money(deductionsShown), xR + half - 6, ry, 9.5, bold);
    y = ry - 30;

    // ── Net pay ─────────────────────────────────────────────────
    const netH = 58;
    page.drawRectangle({ x: M, y: y - netH, width: CW, height: netH, color: ACCENT });
    text(page, "NET PAYABLE", M + 18, y - 22, 8.5, bold, rgb(0.8, 0.86, 0.96));
    text(page, `INR ${money(d.netPayable)}`, M + 18, y - 44, 19, bold, rgb(1, 1, 1));
    const netWords = words(d.netPayable);
    textRight(netWords, W - M - 18, y - 33, 8.2, reg, rgb(0.9, 0.93, 0.98));
    y -= netH + 22;

    // ── Leave account ───────────────────────────────────────────
    text(page, "LEAVE ACCOUNT", M, y, 8.2, bold, ACCENT);
    rule(y - 6, M, W - M, ACCENT, 1);
    y -= 24;
    const leaveCells: [string, string][] = [
        ["Leave earned", `${num(d.clEarned)}`],
        ["Taken this month", `${num(d.clTaken)}`],
        ["Used against lost days", `${num(d.leaveAdjusted)}`],
        ["Balance", `${num(d.clBalance)}`],
    ];
    const lw = CW / leaveCells.length;
    leaveCells.forEach(([label, value], i) => {
        const cx = M + lw * i + lw / 2;
        textCenter(label, cx, y, 7.5, reg, MUTED);
        textCenter(value, cx, y - 15, 11, bold, INK);
    });
    y -= 44;

    // ── Advance record, when payroll ticked "show in payslip" ───
    const note = await advanceLine(d);
    if (note) {
        text(page, "SALARY ADVANCE", M, y, 8.2, bold, ACCENT);
        rule(y - 6, M, W - M, ACCENT, 1);
        textCenter(note.replace(/^Salary advance: /, ""), W / 2, y - 22, 8.4, reg, INK);
        y -= 44;
    }

    // ── Footer ──────────────────────────────────────────────────
    textCenter("This is a computer-generated payslip and does not require a physical signature.", W / 2, 46, 7.2, reg, MUTED);
    textCenter(`Generated ${new Date().toLocaleDateString("en-GB")} | ${safe(d.employeeName)} | ${safe(d.empNo)}`, W / 2, 35, 6.8, reg, MUTED);

    return Buffer.from(await doc.save());
}

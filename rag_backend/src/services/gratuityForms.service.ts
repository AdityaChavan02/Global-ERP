import fs from "fs";
import path from "path";
import JSZip from "jszip";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import prisma from "../prisma/client";
import { amount, gratuityRules, roundYears, testEmpnos } from "./gratuity.service";
import { PolicyConfigService } from "./policyConfig.service";

/**
 * The two LIC claim forms, filled for one person. The Word templates and blank PDFs in assets/gratuity were made from
 * the company's own forms, so the layout is theirs. Nothing typed for a form is stored.
 */
export type FormKind = "gg" | "death";
export const FORM_NAMES: Record<FormKind, string> = { gg: "Retirement / Resignation intimation (GG CA-2)", death: "Death claim (Part I and II)" };
const DIR = path.join(__dirname, "../../assets/gratuity");
const LEAVE_ROWS = 6;
/** The company's LIC number, the same for every member. */
const LIC_NUMBER = "709005468";
const LEAVE_COLS = ["from", "to", "nature", "reason", "resumed"] as const;

export interface Field { key: string; label: string; value: string; type: "text" | "date" | "select"; options?: string[] }

const iso = (d: Date | null | undefined) => (d ? d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : "");
const shown = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split("-").reverse().join("-") : v);
const f = (key: string, label: string, value: string, type: Field["type"] = "text", options?: string[]): Field => ({ key, label, value, type, options });

/** What the system already knows. `exit` recalculates the years and amount for a chosen last day. */
/** Last day of the month in which the person reaches the retirement age; blank without a date of birth. */
export function retirementDate(born: string, age: number): string {
    if (!born || !age) return "";
    const [y, m] = born.split("-").map(Number);
    return new Date(Date.UTC(y + age, m, 0)).toISOString().slice(0, 10);
}

export async function formFields(empNo: string, kind: FormKind, exit?: string): Promise<{ name: string; fields: Field[]; note: string } | null> {
    const e = await prisma.employee.findUnique({ where: { EMPNO: empNo }, select: { EMPNO: true, name: true, dateOfJoining: true, dateOfBirth: true, exitDate: true } });
    if (!e) return null;
    const joined = iso(e.dateOfJoining), today = iso(new Date());
    const born = e.dateOfBirth && !Number.isNaN(new Date(e.dateOfBirth).getTime()) ? iso(new Date(e.dateOfBirth)) : "";
    if (kind === "gg") {
        const [structs, rules, age, exitCase] = await Promise.all([
            prisma.salaryStructure.findMany({ where: { employeeId: empNo }, orderBy: { effectiveFrom: "desc" }, select: { grossAnnual: true, effectiveTo: true } }),
            gratuityRules(),
            PolicyConfigService.get<number>("gratuity.retirement_age"),
            prisma.exitCase.findUnique({ where: { employeeId: empNo }, select: { lastWorkingDay: true, status: true } }),
        ]);
        const test = (await testEmpnos()).has(empNo);
        const gross = Math.round(((structs.find((s) => !s.effectiveTo) ?? structs[0])?.grossAnnual ?? 0) / 12);
        // The exit date HR recorded, or the last working day planned on the exit case.
        const planned = exitCase?.lastWorkingDay && !Number.isNaN(new Date(exitCase.lastWorkingDay).getTime()) ? iso(new Date(exitCase.lastWorkingDay)) : "";
        const last = exit || iso(e.exitDate) || planned;
        const note = !e.exitDate && planned ? (["Cleared", "Settled", "Closed"].includes(exitCase!.status) ? "Date of exit is from the completed exit checklist." : "Date of exit is the planned one; the exit checklist is not complete yet.") : "";
        const served = e.dateOfJoining ? (new Date(last || today).getTime() - e.dateOfJoining.getTime()) / (365.25 * 24 * 3600_000) : 0;
        const years = test ? Math.max(served, rules.companyMin) : served;
        const counted = !!e.dateOfJoining || test;
        return { name: e.name, note, fields: [
            f("name", "Name of the member", e.name), f("rollNo", "Employment / salary roll no.", e.EMPNO), f("joined", "Date of joining service", joined, "date"),
            f("retirement", "Date of normal retirement", retirementDate(born, Number(age)), "date"), f("exit", "Date of exit", last, "date"),
            f("cause", "Cause of exit", "", "select", ["RESIGNATION", "RETIREMENT", "DEATH", "TERMINATION", "CESSATION (SHORT SERVICE)"]),
            f("deathCause", "In case of death, cause of death", "NA"), f("salary", "Salary for the scheme on the date of exit", gross ? String(gross) : ""),
            f("years", "Years of service qualifying", counted ? `${roundYears(years)} YEARS` : ""), f("rate", "Rate for calculation", `${rules.daysPerYear} days per year`),
            f("total", "Total gratuity payable", gross && counted ? `${amount(gross, years, rules)}/-` : ""),
        ] };
    }
    const since = new Date(); since.setFullYear(since.getFullYear() - 3);
    const [lastDay, leaves] = await Promise.all([
        prisma.attendanceRecord.findFirst({ where: { employeeId: empNo, punchIn: { not: null } }, orderBy: { date: "desc" }, select: { date: true } }),
        prisma.leaveApplication.findMany({ where: { employeeId: empNo, status: "APPROVED", endDate: { gte: since } }, orderBy: { startDate: "desc" }, select: { startDate: true, endDate: true, leaveType: true, reason: true } }),
    ]);
    const rows = leaves.slice(0, LEAVE_ROWS).reverse();
    const fields: Field[] = [
        f("name", "Full name of the deceased member", e.name), f("srNo", "LIC Sr. No.", LIC_NUMBER), f("entry", "Date of entry into the scheme", joined, "date"),
        f("dob", "Date of birth as per service record", born, "date"), f("lastAttended", "Date last attended duty", iso(lastDay?.date), "date"),
        f("deathDate", "Date of death", "", "date"), f("deathCause", "Cause of death", ""), f("deathPlace", "Place of death", ""),
        f("inService", "Was in service on the date of death?", "", "select", ["YES", "NO"]), f("proof", "Proof enclosed", "Death Certificate"),
        f("place", "Place (signing)", "Pune"), f("date", "Date (signing)", today, "date"),
    ];
    for (let i = 0; i < LEAVE_ROWS; i++) {
        const l = rows[i];
        const back = l ? new Date(l.endDate.getTime() + 24 * 3600_000) : null;
        const v: Record<string, string> = l ? { from: iso(l.startDate), to: iso(l.endDate), nature: String(l.leaveType), reason: l.reason ?? "", resumed: iso(back) } : {};
        const label: Record<string, string> = { from: "from", to: "to", nature: "nature", reason: "reason", resumed: "resumed on" };
        for (const c of LEAVE_COLS) fields.push(f(`l${i}_${c}`, `Leave ${i + 1}: ${label[c]}`, v[c] ?? "", c === "nature" || c === "reason" ? "text" : "date"));
    }
    return { name: e.name, note: leaves.length > LEAVE_ROWS ? `The form has ${LEAVE_ROWS} lines for leave; the latest ${LEAVE_ROWS} of ${leaves.length} are filled in.` : "", fields };
}

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The filled form. Blank answers keep the form's own dotted line. */
export async function renderForm(kind: FormKind, values: Record<string, string>, format: "docx" | "pdf"): Promise<Buffer> {
    const v: Record<string, string> = {};
    for (const [k, raw] of Object.entries(values)) v[k] = shown(String(raw ?? "").slice(0, 200).trim());
    v.nameSr = [v.name, v.srNo].filter(Boolean).join(", ");
    const defaultsFile = path.join(DIR, `${kind}.defaults.json`);
    const defaults: Record<string, string> = fs.existsSync(defaultsFile) ? JSON.parse(fs.readFileSync(defaultsFile, "utf8")) : {};
    if (format === "docx") {
        const zip = await JSZip.loadAsync(fs.readFileSync(path.join(DIR, `${kind}.docx`)));
        const doc = await zip.file("word/document.xml")!.async("string");
        zip.file("word/document.xml", doc.replace(/\{\{(\w+)\}\}/g, (_m, token: string) => {
            const value = v[token.replace(/_\d+$/, "")];
            // These two are followed by printed words with only the dotted line between them.
            return xml(value ? value + (token === "name_17" || token === "proof_31" ? "   " : "") : defaults[token] || "");
        }));
        return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
    }
    const pdf = await PDFDocument.load(fs.readFileSync(path.join(DIR, `${kind}.pdf`)));
    const font = await pdf.embedFont(kind === "gg" ? StandardFonts.TimesRoman : StandardFonts.Helvetica);
    const spots: Record<string, { page: number; x: number; y: number; w: number; size: number; cover?: number[] }[]> = JSON.parse(fs.readFileSync(path.join(DIR, `${kind}.json`), "utf8"));
    for (const [key, list] of Object.entries(spots)) {
        const text = (v[key] ?? "").replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "");
        if (!text) continue;
        for (const s of list) {
            const page = pdf.getPage(s.page);
            if (s.cover) page.drawRectangle({ x: s.cover[0], y: s.cover[1], width: s.cover[2], height: s.cover[3], color: rgb(1, 1, 1) });
            let size = s.size, t = text;
            while (size > 6 && font.widthOfTextAtSize(t, size) > s.w) size -= 0.5;
            while (t.length > 1 && font.widthOfTextAtSize(t, size) > s.w) t = t.slice(0, -1);
            page.drawText(t, { x: s.x, y: s.y, size, font });
        }
    }
    return Buffer.from(await pdf.save());
}

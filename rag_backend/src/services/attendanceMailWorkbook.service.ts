import { companyName } from "../config/companyName";
import { ARREAR_REQUESTS_FROM } from "../utils/weeklyOffWork";
import { onePerDay } from "../utils/dayRows";
import ExcelJS from "exceljs";
import prisma from "../prisma/client";
import { buildMonthlyRegister } from "./attendanceRegister.service";
import { officeRules } from "./attendancePenalty.service";
import { CODE_STYLE, DayCode } from "../utils/attendanceRegisterCore";
import { istMinutesOf } from "../utils/attendancePenaltyRules";

/**
 * The attendance workbook that travels with a payslip email.
 *   - One person: a single sheet with every day of the month (status, punch in, punch out, hours), late days in
 *     dark yellow, and on its right a plain-words explanation of how the salary was worked out.
 *   - A department: the same workbook, with a summary sheet first and one sheet for each person.
 * Everything is read from the stored attendance and payslip, nothing is recalculated here.
 */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const LATE_FILL = "D4A017"; // dark yellow: a late that cost half a day
const GRACE_FILL = "FFF2B3"; // pale yellow: a free (grace) late, nothing cut
const SHORT_FILL = "B7E4DC"; // pale teal: a short leave, paid as a full day
const solid = (rgb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb: `FF${rgb}` } });
const thin: Partial<ExcelJS.Borders> = { top: { style: "thin", color: { argb: "FFD0D5DD" } }, left: { style: "thin", color: { argb: "FFD0D5DD" } }, bottom: { style: "thin", color: { argb: "FFD0D5DD" } }, right: { style: "thin", color: { argb: "FFD0D5DD" } } };
const HEAD = "1A448C";

const STATUS_LABEL: Record<Exclude<DayCode, "">, string> = { P: "Present", A: "Absent", HA: "Half day", WO: "Weekly off", PH: "Paid holiday", LV: "Leave" };
const money = (n: number) => `INR ${(Number.isFinite(n) ? n : 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const r2 = (n: number) => Math.round(n * 100) / 100;

const hhmm = (d: Date | null | undefined) =>
    d ? d.toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hour12: false }) : "";
const ordinal = (n: number) => `${n}${["th", "st", "nd", "rd"][(n % 100 >> 3) ^ 1 && n % 10 < 4 ? n % 10 : 0]}`;

const sheetNameFor = (used: Set<string>, base: string) => {
    let n = base.replace(/[\\/?*[\]:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 28) || "Employee";
    let k = 2;
    const original = n;
    while (used.has(n.toLowerCase())) n = `${original.slice(0, 26)} ${k++}`;
    used.add(n.toLowerCase());
    return n;
};

interface Rules {
    graceEnd: number; // minutes after midnight; arrival up to here is on time
    cutoff: number; // minutes; arrival after this costs a half day at once
    freeDays: number;
    freeAfterCutoff: boolean; // lates after the cut-off also use the free lates
    shortLeaveAt: number; // minutes; leaving at or after this on a short day is a short leave
    minFull: number;
    shortAllowance: number;
}
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

const penaltyWords = (p: string) => (p === "FULL_DAY" ? "a full day's pay is cut" : p === "HALF_DAY" ? "half a day's pay is cut" : "nothing is cut");

interface PayFigures {
    paidDays: number; totalDays: number; lopDays: number; arrearDays: number; arrearAdjusted: number; arrearBalance: number;
    grossEarnings: number; basicSalary: number; epf: number; esi: number; pt: number; tds: number; advance: number; emi?: number; overtime: number; otHours: number;
    totalDeductions: number; netPayable: number; holidayDays: number; weeklyOffDays: number; workedDays: number;
}

function addEmployeeSheet(
    wb: ExcelJS.Workbook,
    used: Set<string>,
    row: any,
    days: any[],
    recs: Map<number, any>,
    pay: PayFigures | null,
    rules: Rules,
    month: number,
    year: number,
) {
    const ws = wb.addWorksheet(sheetNameFor(used, row.name), { views: [{ state: "frozen", ySplit: 6 }] });
    ws.columns = [
        { width: 12 }, { width: 8 }, { width: 14 }, { width: 11 }, { width: 11 }, { width: 8 }, { width: 38 }, // A-G daily table
        { width: 3 },
        { width: 34 }, { width: 58 }, { width: 22 }, // I-K explanation
    ];

    ws.mergeCells("A1:K1");
    const title = ws.getCell("A1");
    title.value = `Attendance and salary explanation - ${MONTHS[month - 1]} ${year}`;
    title.font = { bold: true, size: 15, color: { argb: "FFFFFFFF" } };
    title.fill = solid(HEAD);
    title.alignment = { vertical: "middle", indent: 1 };
    ws.getRow(1).height = 28;
    ws.mergeCells("A2:K2");
    ws.getCell("A2").value = `${row.name}   |   ${row.empNo}   |   ${row.department || "-"}   |   ${row.designation || "-"}`;
    ws.getCell("A2").font = { bold: true, size: 11 };
    ws.getCell("A2").alignment = { indent: 1 };
    ws.mergeCells("A3:K3");
    ws.getCell("A3").value = "Pale yellow = free (grace) late, nothing cut.   Dark yellow = late, half day cut.   Pale teal = short leave (full day).   Red = absent.   Yellow = weekly off.   Orange = holiday.   Blue = leave.   Navy = half day.";
    ws.getCell("A3").font = { italic: true, size: 9, color: { argb: "FF6B7280" } };
    ws.getCell("A3").alignment = { indent: 1 };

    // ── Daily table (A-G) ───────────────────────────────────────
    const head = ["Date", "Day", "Status", "Punch in", "Punch out", "Hours", "Note"];
    head.forEach((h, i) => {
        const c = ws.getCell(6, i + 1);
        c.value = h; c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = solid(HEAD);
        c.alignment = { horizontal: "center", vertical: "middle" }; c.border = thin;
    });
    ws.getRow(6).height = 22;
    const lateDays: { day: number; time: string; penalty: string; why: string; major: boolean }[] = [];
    let minorSeen = 0;
    const absentDays: number[] = [];
    const halfDays: number[] = [];
    const lostOffs: number[] = [];
    const workedOffs: { day: number; hours: number }[] = [];
    let lateCount = 0;
    days.forEach((d, i) => {
        const cell = row.cells[i];
        const rec = recs.get(d.day);
        const r = 7 + i;
        const code = (cell?.code || "") as DayCode;
        const inTime = rec?.punchIn ? hhmm(rec.punchIn) : "";
        const outTime = rec?.punchOut2 ? hhmm(rec.punchOut2) : rec?.punchOut ? hhmm(rec.punchOut) : "";
        const hours = rec?.hoursWorked != null ? r2(rec.hoursWorked) : null;
        const late = !!rec?.punchIn && code !== "WO" && code !== "PH" && code !== "LV" && !!rec.isLate;
        const arrival = rec?.punchIn ? istMinutesOf(rec.punchIn) : 0;
        const notes: string[] = [];
        if (d.holidayName) notes.push(d.holidayName);
        if (late) {
            lateCount++;
            const major = arrival > rules.cutoff;
            const countsFree = !major || rules.freeAfterCutoff;
            if (countsFree) minorSeen++;
            const why = !countsFree ? `after ${clock(rules.cutoff)}` : `late no. ${minorSeen} this month`;
            const cut = rec?.penalty && rec.penalty !== "NONE" ? penaltyWords(rec.penalty) : `no cut (free late ${minorSeen} of ${rules.freeDays})`;
            notes.push(`Late (came at ${inTime}, ${why}) - ${cut}`);
            lateDays.push({ day: d.day, time: inTime, penalty: rec?.penalty ?? "NONE", why, major });
        }
        const shortLeaveUsed = !!rec?.isShortHours && !!rec.punchIn && rec.penalty === "NONE";
        if (rec?.isShortHours && rec.punchIn) notes.push(shortLeaveUsed ? `Short leave (left at ${outTime}, ${hours ?? 0} h) - paid as a full day` : `Short day (${hours ?? 0} h, under ${rules.minFull} h) - half day cut`);
        if (cell?.unpaidOff) { notes.push("Not paid: absent the day before and after."); lostOffs.push(d.day); }
        if (cell?.weeklyOffDay && (code === "P" || code === "HA")) {
            const h = hours ?? 0;
            notes.push(`${year}-${String(month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}` >= ARREAR_REQUESTS_FROM ? `Worked on weekly off, arrear request approved - ${(cell.arrearCredit ?? 0) >= 1 ? "1 arrear day" : "half an arrear day"} earned` : year * 12 + month < 2026 * 12 + 11 ? "Worked on weekly off - arrear earned" : h > 6 ? "Worked on weekly off (over 6 hours) - 1 arrear day earned" : h > 4 ? "Worked on weekly off (4 to 6 hours) - half an arrear day earned" : "Worked on weekly off but 4 hours or less - no arrear");
            workedOffs.push({ day: d.day, hours: h });
        }
        if (code === "A") absentDays.push(d.day);
        if (code === "HA") halfDays.push(d.day);
        if (rec?.needsReview) notes.push("Punch under review");
        const values = [
            `${String(d.day).padStart(2, "0")}-${String(month).padStart(2, "0")}-${year}`, d.dowName,
            code ? STATUS_LABEL[code as Exclude<DayCode, "">] : "", inTime, outTime, hours ?? "", notes.join("; "),
        ];
        values.forEach((v, ci) => {
            const c = ws.getCell(r, ci + 1);
            c.value = v as any; c.border = thin; c.font = { size: 10 };
            c.alignment = { horizontal: ci === 6 ? "left" : "center", vertical: "middle", wrapText: ci === 6 };
        });
        const styleCode = code && code !== "P" ? CODE_STYLE[code as Exclude<DayCode, "">] : null;
        if (styleCode) {
            const c = ws.getCell(r, 3);
            c.fill = solid(styleCode.fill); c.font = { size: 10, bold: true, color: { argb: `FF${styleCode.font}` } };
        }
        if (late) {
            // A free (grace) late is pale yellow; a late that cost half a day is dark yellow.
            const fill = rec?.penalty && rec.penalty !== "NONE" ? LATE_FILL : GRACE_FILL;
            for (const ci of [1, 2, 4, 7]) { const c = ws.getCell(r, ci); c.fill = solid(fill); c.font = { size: 10, bold: true }; }
        } else if (shortLeaveUsed) {
            for (const ci of [1, 2, 5, 6, 7]) { const c = ws.getCell(r, ci); c.fill = solid(SHORT_FILL); c.font = { size: 10, bold: true }; }
        }
    });
    const endRow = 7 + days.length;
    const t = row.totals;
    const totals: [string, number | string][] = [
        ["Days present", r2(t.pr)], ["Weekly offs worked (arrear)", r2(t.weeklyOffWorked)], ["Away days (not paid)", r2(t.ab)], ["Half days", t.ha], ["Late arrivals", lateCount],
        ["Approved leave", r2(t.lv)], ["Weekly offs paid", t.wo], ["Holidays paid", t.ph], ["Arrear days earned", r2(t.arrearsEarned)],
    ];
    ws.mergeCells(endRow + 1, 1, endRow + 1, 7);
    const th = ws.getCell(endRow + 1, 1);
    th.value = "Month totals"; th.font = { bold: true, color: { argb: "FFFFFFFF" } }; th.fill = solid(HEAD); th.alignment = { indent: 1 };
    totals.forEach(([k, v], i) => {
        const r = endRow + 2 + i;
        ws.mergeCells(r, 1, r, 3);
        ws.getCell(r, 1).value = k; ws.getCell(r, 1).font = { size: 10 };
        ws.getCell(r, 1).alignment = { indent: 1 };
        ws.getCell(r, 4).value = v as any; ws.getCell(r, 4).font = { bold: true, size: 10 };
        ws.getCell(r, 4).alignment = { horizontal: "center" };
        for (let c = 1; c <= 4; c++) ws.getCell(r, c).border = thin;
    });

    // ── Explanation (I-K) ───────────────────────────────────────
    let er = 6;
    const hcell = (r: number, a: string, b: string, c: string) => {
        [a, b, c].forEach((v, i) => {
            const x = ws.getCell(r, 9 + i);
            x.value = v; x.font = { bold: true, color: { argb: "FFFFFFFF" } }; x.fill = solid(HEAD);
            x.alignment = { vertical: "middle", horizontal: i === 2 ? "center" : "left", indent: i === 2 ? 0 : 1 }; x.border = thin;
        });
        ws.getRow(r).height = 22;
    };
    const line = (what: string, why: string, detail: string, tone: "" | "cut" | "good" = "") => {
        er++;
        [what, why, detail].forEach((v, i) => {
            const x = ws.getCell(er, 9 + i);
            x.value = v; x.border = thin; x.font = { size: 10, bold: i === 0, color: { argb: tone === "cut" && i === 2 ? "FFB42318" : "FF1F2937" } };
            x.alignment = { vertical: "top", wrapText: true, horizontal: i === 2 ? "center" : "left", indent: i === 2 ? 0 : 1 };
            if (tone === "cut" && i === 2) x.fill = solid("FEE4E2");
            if (tone === "good" && i === 2) x.fill = solid("E7F6EC");
        });
        ws.getRow(er).height = Math.max(20, Math.ceil(why.length / 62) * 15);
    };
    hcell(er, "How your salary was worked out", "In short", "Result");
    if (!pay) {
        line("Salary details", "The payslip for this month was not found, so only attendance is shown.", "");
    } else {
        const T = pay.totalDays || 30;
        const paid = r2(pay.paidDays);
        const monthlyGross = paid > 0 ? r2((pay.grossEarnings * T) / paid) : 0;
        line("1. Days in the month", `The month has ${T} days. Every day is paid unless it falls under the rules below.`, `${T} days`);
        line("2. Days you are paid for", `Days worked, weekly offs, holidays and approved leave are paid. You are paid for ${paid} of ${T} days.`, `${paid} days`, paid >= T ? "good" : "");
        if (absentDays.length) line("Absent", `Absent on ${absentDays.map((d) => ordinal(d)).join(", ")}. Each absent day is not paid.`, `${absentDays.length} day(s)`, "cut");
        if (halfDays.length) line("Half days", `Half day on ${halfDays.map((d) => ordinal(d)).join(", ")}. Half a day is paid and half is not.`, `${halfDays.length * 0.5} day(s)`, "cut");
        if (lostOffs.length) line("Weekly off / holiday not paid", `${lostOffs.map((d) => ordinal(d)).join(", ")}: you were absent the working day before and after, so the day off in between is not paid (sandwich rule).`, `${lostOffs.length} day(s)`, "cut");
        if (lateDays.length) {
            line("Late arrivals", `On time is up to ${clock(rules.graceEnd)}. Coming after that is late. The first ${rules.freeDays} lates in a month are free (grace): nothing is cut and they are shown in pale yellow. From the next late on, each one costs half a day (dark yellow).${rules.freeAfterCutoff ? "" : ` Coming after ${clock(rules.cutoff)} always costs half a day and does not use up a free late.`} You were late ${lateDays.length} time(s).`, `${lateDays.length} late`);
            lateDays.forEach((l) => line(`   Late - ${ordinal(l.day)} ${MONTHS[month - 1].slice(0, 3)}`, `Came at ${l.time} (${l.why}). ${l.penalty === "NONE" ? "This is one of the free lates of the month, so nothing is cut." : `So ${penaltyWords(l.penalty)}.`}`, l.penalty === "FULL_DAY" ? "-1 day" : l.penalty === "HALF_DAY" ? "-0.5 day" : "No cut", l.penalty === "NONE" ? "good" : "cut"));
        }
        if (workedOffs.length || pay.arrearDays || pay.arrearAdjusted) {
            line("Arrears (weekly offs you worked)", `A weekly off you work earns arrear: from 19 December 2026 send an arrear request (6 hours or more is a full day, 3 hours or more is half a day) and it counts once your department head and Finance & HR approve it. Before that date it was read from the punches. Arrears are used first to cover lost days, before any leave balance. Earned this month: ${r2(pay.arrearDays)}. Used to cover lost days this month: ${r2(pay.arrearAdjusted)}. Left to use later: ${r2(pay.arrearBalance)}.`, `${r2(pay.arrearAdjusted)} used`, pay.arrearAdjusted > 0 ? "good" : "");
        }
        line("Days not paid (loss of pay)", pay.lopDays > 0 ? `${r2(pay.lopDays)} day(s) are not paid after the rules above.` : "No days were lost this month.", `${r2(pay.lopDays)} day(s)`, pay.lopDays > 0 ? "cut" : "good");
        line("3. Your fixed monthly salary", `Your fixed monthly salary before any cuts is about ${money(monthlyGross)}. It is paid in proportion to the days you are paid for: ${money(monthlyGross)} x ${paid} / ${T}.`, money(pay.grossEarnings));
        if (monthlyGross > pay.grossEarnings + 0.5) line("Salary not paid for lost days", `${money(monthlyGross)} less ${money(pay.grossEarnings)}.`, `- ${money(monthlyGross - pay.grossEarnings)}`, "cut");
        if (pay.overtime > 0) line("Overtime", `${r2(pay.otHours)} hours of overtime are paid at your hourly rate.`, `+ ${money(pay.overtime)}`, "good");
        line("4. Provident fund (PF)", `${pctText(EXPLAIN_POLICY.pfRate)} of basic salary (${money(pay.basicSalary)}), or a fixed ${money(EXPLAIN_POLICY.pfCap)} when basic is ${money(EXPLAIN_POLICY.pfCeiling)} or more.`, pay.epf ? `- ${money(pay.epf)}` : "None", pay.epf ? "cut" : "");
        line("5. ESI", `${pctText(EXPLAIN_POLICY.esiRate)} of earned gross when your monthly gross is ${money(EXPLAIN_POLICY.esiCeiling)} or less. Otherwise no ESI.`, pay.esi ? `- ${money(pay.esi)}` : "None", pay.esi ? "cut" : "");
        line("6. Professional tax", `State tax of ${money(EXPLAIN_POLICY.ptMonthly)} a month (${money(EXPLAIN_POLICY.ptFebruary)} in February).`, pay.pt ? `- ${money(pay.pt)}` : "None", pay.pt ? "cut" : "");
        if (pay.tds > 0) line("Income tax (TDS)", "Tax deducted at source for the month.", `- ${money(pay.tds)}`, "cut");
        if (pay.advance > 0) line("Salary advance", "An advance you took, recovered from this month's salary.", `- ${money(pay.advance)}`, "cut");
        if ((pay.emi ?? 0) > 0) line("Bank EMI", "Your bank EMI, paid by the company and taken from this month's salary.", `- ${money(pay.emi ?? 0)}`, "cut");
        line("7. Total deductions", "PF + ESI + professional tax + any tax or advance.", `- ${money(pay.totalDeductions)}`, "cut");
        line("8. Salary paid to you", `Earned gross ${money(pay.grossEarnings)} less deductions ${money(pay.totalDeductions)}.`, money(pay.netPayable), "good");
    }
}

// The statutory rules quoted in the salary explanation, read from Policy Configuration when a workbook is built.
let EXPLAIN_POLICY = { pfRate: 0.12, pfCap: 1800, pfCeiling: 15000, esiRate: 0.0075, esiCeiling: 21000, ptMonthly: 200, ptFebruary: 300 };
async function loadExplainPolicy() {
    const [{ loadCtcPolicy }, { PolicyConfigService }] = await Promise.all([import("./payrollPolicy.service"), import("./policyConfig.service")]);
    const p = await loadCtcPolicy();
    const ptM = Number(await PolicyConfigService.get<number>("payroll.pt.monthly_amount")), ptF = Number(await PolicyConfigService.get<number>("payroll.pt.february_amount"));
    EXPLAIN_POLICY = { pfRate: p.pf.rate, pfCap: p.pf.capMonthly, pfCeiling: p.pf.wageCeilingMonthly, esiRate: p.esiEmployeePercent, esiCeiling: p.esiCeilingMonthly, ptMonthly: Number.isFinite(ptM) ? ptM : 200, ptFebruary: Number.isFinite(ptF) ? ptF : 300 };
}
const pctText = (f: number) => `${Math.round(f * 10000) / 100}%`;
/** One workbook for the listed people (a single sheet each, with a summary sheet first when there are several). */
export async function buildAttendanceWorkbook(
    empNos: string[],
    month: number,
    year: number,
    payFor: (empNo: string) => Promise<PayFigures | null>,
    heading?: string,
): Promise<Buffer> {
    await loadExplainPolicy();
    const reg = await buildMonthlyRegister({ year, month, empnos: empNos, today: new Date() });
    const o = await officeRules();
    const rules: Rules = { graceEnd: o.graceEndMinutes, cutoff: o.lateCutoffMinutes, freeDays: o.freeMinorLateDays, freeAfterCutoff: o.freeLatesApplyAfterCutoff !== false, shortLeaveAt: o.shortLeaveCutoffMinutes ?? 15 * 60, minFull: o.minFullHours, shortAllowance: o.shortDayAllowance };
    const records = await prisma.attendanceRecord.findMany({
        where: { employeeId: { in: empNos }, date: { gte: new Date(year, month - 1, 1), lte: new Date(year, month, 0, 23, 59, 59, 999) } },
        select: { employeeId: true, date: true, punchIn: true, punchOut: true, punchIn2: true, punchOut2: true, hoursWorked: true, isLate: true, isShortHours: true, penalty: true, needsReview: true },
    });
    const byEmp = new Map<string, Map<number, any>>();
    for (const r of onePerDay(records)) {
        const m = byEmp.get(r.employeeId) ?? new Map<number, any>();
        m.set(new Date(r.date).getDate(), r);
        byEmp.set(r.employeeId, m);
    }

    const wb = new ExcelJS.Workbook();
    wb.creator = `${companyName}`;
    const used = new Set<string>();
    const rows = empNos.map((e) => reg.rows.find((r) => r.empNo === e)).filter(Boolean) as any[];

    if (rows.length > 1) {
        const ws = wb.addWorksheet(sheetNameFor(used, "Summary"));
        ws.columns = [{ width: 8 }, { width: 28 }, { width: 12 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 10 }, { width: 12 }];
        ws.mergeCells("A1:I1");
        ws.getCell("A1").value = `${heading ? heading + " - " : ""}Attendance summary - ${MONTHS[month - 1]} ${year}`;
        ws.getCell("A1").font = { bold: true, size: 14, color: { argb: "FFFFFFFF" } };
        ws.getCell("A1").fill = solid(HEAD);
        ws.getCell("A1").alignment = { indent: 1, vertical: "middle" };
        ws.getRow(1).height = 28;
        ["Sr", "Name", "Emp ID", "Present", "Absent", "Half days", "Leave", "Late", "Paid days"].forEach((h, i) => {
            const c = ws.getCell(3, i + 1);
            c.value = h; c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = solid(HEAD);
            c.alignment = { horizontal: "center" }; c.border = thin;
        });
        for (const [i, r] of rows.entries()) {
            const recs = byEmp.get(r.empNo) ?? new Map();
            const late = r.cells.reduce((n: number, c: any, di: number) => {
                const rec = recs.get(di + 1);
                return n + (rec?.punchIn && c.code !== "WO" && c.code !== "PH" && rec.isLate ? 1 : 0);
            }, 0);
            const pay = await payFor(r.empNo);
            const vals = [i + 1, r.name, r.empNo, r2(r.totals.pr), r2(r.totals.ab), r.totals.ha, r2(r.totals.lv), late, pay ? r2(pay.paidDays) : ""];
            vals.forEach((v, ci) => {
                const c = ws.getCell(4 + i, ci + 1);
                c.value = v as any; c.border = thin; c.alignment = { horizontal: ci === 1 ? "left" : "center" };
                if (ci === 7 && late > 0) c.fill = solid(LATE_FILL);
                if (ci === 4 && r.totals.ab > 0) { c.fill = solid("FEE4E2"); }
            });
        }
        ws.getCell(5 + rows.length, 1).value = "Each person's day-by-day record and salary explanation is on their own sheet.";
        ws.getCell(5 + rows.length, 1).font = { italic: true, size: 9, color: { argb: "FF6B7280" } };
    }

    for (const r of rows) {
        addEmployeeSheet(wb, used, r, reg.days, byEmp.get(r.empNo) ?? new Map(), await payFor(r.empNo), rules, month, year);
    }
    return Buffer.from(await wb.xlsx.writeBuffer());
}

export type { PayFigures };

import { companyName } from "../config/companyName";
import ExcelJS from "exceljs";
import prisma from "../prisma/client";
import { buildMonthlyRegister, MonthlyRegister, RegisterRow } from "./attendanceRegister.service";
import { addSheet, addLedgerSheets, AWAY_FILL, excelStyle, shownCode } from "./attendanceRegisterExcel";
import { onePerDay } from "../utils/dayRows";
import { contractorPaidHoliday, isDiwaliHoliday } from "../utils/contractorHolidays";
import { CODE_STYLE, DayCode } from "../utils/attendanceRegisterCore";
import { withArrears } from "./arrears.service";
import { countedOvertime } from "../utils/payrollRules";
import { overtimeMinimumMinutes } from "./policyConfig.service";
import { istDateKey } from "./attendancePenalty.service";

/**
 * One workbook per download. Company staff: the monthly register, the punch record
 * and the overtime sheet. Each contractor firm: its own punch record, plus one
 * overtime sheet for all contractors. Punch records show way in, way out and hours
 * for every day. Contractors are paid for days worked, their own paid holidays and
 * overtime beyond 8 hours a day.
 */

export type WorkbookCompany = "sukhakarta" | "swami" | "shivanya";

const CONTRACTOR_OT_AFTER_HOURS = 8; // contractor overtime = hours beyond 8 on a day worked
const FIRST_DAY_COL = 4;

const solid = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb: `FF${argb}` } });
const thin: Partial<ExcelJS.Borders> = {
    top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" },
};
const center: Partial<ExcelJS.Alignment> = { horizontal: "center", vertical: "middle" };

/** Hours as H.MM: 9.03 is 9 hours 3 minutes; 60 minutes carry into the hour. */
export function hoursToHM(hours: number): string {
    const total = Math.round(hours * 60);
    return `${Math.floor(total / 60)}.${String(total % 60).padStart(2, "0")}`;
}

function safeName(name: string): string {
    return name.replace(/[\\/?*[\]:]/g, " ").replace(/\s+/g, " ").slice(0, 31).trim() || "Sheet";
}

const COMPANY_TITLE: Record<WorkbookCompany, string> = {
    sukhakarta: `${companyName.toUpperCase()}`,
    swami: "SWAMI MANPOWER",
    shivanya: "SHIVANYA ENTERPRISES",
};

export interface DayPunch {
    punchIn: Date | null;
    punchOut: Date | null;
    punchIn2: Date | null;
    punchOut2: Date | null;
    hours: number | null;
    overtime: number;
    /** Any scan that day: a missed way in or way out is still a day attended. */
    worked: boolean;
}

const IST_MS = 5.5 * 3600 * 1000;

/** India time as HH:MM, with "+1" when it falls on the day after the sheet's day (night shift). */
export function clockOn(at: Date, dayKey: string): string {
    const ist = new Date(at.getTime() + IST_MS).toISOString();
    return `${ist.slice(11, 16)}${ist.slice(0, 10) > dayKey ? " +1" : ""}`;
}

/** The way-in, way-out and total lines of one attended day. A double shift stacks both pairs in the cell. */
export function punchLines(p: DayPunch, dayKey: string): [string, string, string] {
    const pairs = [[p.punchIn, p.punchOut], [p.punchIn2, p.punchOut2]].filter(([i, o], n) => n === 0 || i || o);
    const line = (side: 0 | 1) => pairs.map((pair) => (pair[side] ? clockOn(pair[side]!, dayKey) : side === 0 ? "No in" : "No out")).join("\n");
    return [line(0), line(1), p.hours != null && p.hours > 0 ? hoursToHM(p.hours) : "-"];
}

interface GridRow {
    empCode: string | number;
    name: string;
    /** Per day: the register code that sets the colour, and the lines of an attended day (null if not attended). */
    cells: Array<{ code: DayCode; lines: string[] | null }>;
    summary: Array<string | number>;
}

const LABEL_COL = FIRST_DAY_COL;
const GRID_DAY_COL = FIRST_DAY_COL + 1;

/**
 * Punch record grid: each person takes one block of rows (In, Out, Total, and OT for contractors), days across.
 * A day not attended is one merged cell with its letter.
 */
function writePunchGrid(
    ws: ExcelJS.Worksheet,
    reg: MonthlyRegister,
    heading: string,
    labels: string[],
    holidayDays: Set<string>,
    summaryHeaders: string[],
    rows: GridRow[],
    notes: string[],
) {
    const lastDayCol = GRID_DAY_COL + reg.daysInMonth - 1;
    const sumStart = lastDayCol + 1;
    const lastCol = sumStart + summaryHeaders.length - 1;
    const white = { argb: "FFFFFFFF" };

    ws.mergeCells(1, 1, 1, lastCol);
    const title = ws.getCell(1, 1);
    title.value = heading;
    title.font = { bold: true, size: 14 };
    ws.getRow(1).height = 24;

    const headCell = (col: number, value: string) => {
        ws.mergeCells(3, col, 4, col);
        const c = ws.getCell(3, col);
        c.value = value;
        c.font = { bold: true };
        c.alignment = { ...center, wrapText: true };
        c.fill = solid("DCE6F1");
        c.border = thin;
    };
    ["Sr.No.", "Emp code", "Name", ""].forEach((h, i) => headCell(i + 1, h));
    reg.days.forEach((d, i) => {
        const col = GRID_DAY_COL + i;
        const holiday = holidayDays.has(d.key);
        const top = ws.getCell(3, col);
        top.value = d.dowName;
        const bottom = ws.getCell(4, col);
        bottom.value = d.day;
        for (const c of [top, bottom]) {
            c.font = { bold: true, size: 9 };
            c.alignment = center;
            c.fill = solid(holiday ? AWAY_FILL : d.isWeeklyOff ? CODE_STYLE.WO.fill : "DCE6F1");
            c.border = thin;
        }
    });
    summaryHeaders.forEach((h, i) => headCell(sumStart + i, h));

    const n = labels.length;
    rows.forEach((r, idx) => {
        const first = 5 + idx * n;
        const last = first + n - 1;
        const block = (col: number, value: string | number, bold = false, left = false) => {
            ws.mergeCells(first, col, last, col);
            const c = ws.getCell(first, col);
            c.value = value;
            c.alignment = left ? { vertical: "middle" } : center;
            c.font = { bold };
            c.border = { ...thin, bottom: { style: "medium" } };
        };
        block(1, idx + 1);
        block(2, r.empCode);
        block(3, r.name, true, true);
        const double = r.cells.some((cell) => cell.lines?.some((l) => l.includes("\n")));
        labels.forEach((label, li) => {
            const c = ws.getCell(first + li, LABEL_COL);
            c.value = label;
            c.font = { size: 8, bold: true };
            c.alignment = center;
            c.fill = solid("F2F2F2");
            c.border = li === n - 1 ? { ...thin, bottom: { style: "medium" } } : thin;
            if (double && li < 2) ws.getRow(first + li).height = 24;
        });
        r.cells.forEach((cell, i) => {
            const col = GRID_DAY_COL + i;
            const shown = shownCode(cell);
            const style = shown ? excelStyle(shown as Exclude<DayCode, ""> | "AR" | "UL") : null;
            const paint = (c: ExcelJS.Cell, value: string, isLast: boolean) => {
                c.value = value;
                c.alignment = { ...center, wrapText: true };
                c.border = isLast ? { ...thin, bottom: { style: "medium" } } : thin;
                c.font = { size: 8, ...(style ? { color: { argb: `FF${style.font}` } } : {}), ...(/^No /.test(value) ? { bold: true, italic: true } : {}) };
                if (style && cell.code !== "P") c.fill = solid(style.fill);
            };
            if (!cell.lines) {
                ws.mergeCells(first, col, last, col);
                paint(ws.getCell(first, col), shown, true);
                ws.getCell(first, col).font = { bold: true, size: 10, ...(style ? { color: { argb: `FF${style.font}` } } : {}) };
            } else {
                cell.lines.forEach((value, li) => paint(ws.getCell(first + li, col), value, li === n - 1));
            }
        });
        r.summary.forEach((v, i) => block(sumStart + i, v, true));
    });

    let noteRow = 5 + rows.length * n + 1;
    notes.forEach((note) => {
        ws.getCell(noteRow, 3).value = note;
        ws.getCell(noteRow, 3).font = { italic: true, size: 9 };
        noteRow++;
    });

    ws.getColumn(1).width = 7;
    ws.getColumn(2).width = 9;
    ws.getColumn(3).width = 28;
    ws.getColumn(LABEL_COL).width = 6;
    for (let c = GRID_DAY_COL; c <= lastDayCol; c++) ws.getColumn(c).width = 8;
    summaryHeaders.forEach((_, i) => { ws.getColumn(sumStart + i).width = 11; });
    ws.views = [{ state: "frozen", xSplit: LABEL_COL, ySplit: 4 }];
    ws.pageSetup = { orientation: "landscape", paperSize: 8 as ExcelJS.PaperSize, fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: "3:4" };
}

const PUNCH_NOTES = [
    "Times are India time, 24-hour. +1 means the next morning (night shift). Total and OT are hours.minutes (9.30 = 9 hours 30 minutes).",
    "No in / No out: that punch was not made, so no hours are counted for it until it is corrected.",
    "Red: A = absent, PH = paid holiday, WO = weekly off, LV = leave. A red day with times is a holiday that was worked.",
];

/** Punches and worked hours for every employee in the register, keyed by empNo and IST day. */
async function punchMap(empnos: string[], year: number, month: number) {
    const minimum = await overtimeMinimumMinutes();
    const monthStart = new Date(Date.UTC(year, month - 1, 1) - IST_MS);
    const monthEnd = new Date(Date.UTC(year, month, 1) - 1);
    const records = await prisma.attendanceRecord.findMany({
        where: { employeeId: { in: empnos }, date: { gte: monthStart, lte: monthEnd } },
        select: { employeeId: true, date: true, punchIn: true, punchOut: true, punchIn2: true, punchOut2: true, hoursWorked: true, overtimeHours: true },
    });
    const map = new Map<string, DayPunch>();
    for (const r of onePerDay(records)) {
        map.set(`${r.employeeId}|${istDateKey(r.date)}`, {
            punchIn: r.punchIn,
            punchOut: r.punchOut,
            punchIn2: r.punchIn2,
            punchOut2: r.punchOut2,
            hours: r.hoursWorked,
            overtime: countedOvertime(r.overtimeHours ?? 0, minimum),
            worked: !!(r.punchIn || r.punchOut),
        });
    }
    return map;
}

function minutesSum(values: number[]): number {
    return values.reduce((a, v) => a + Math.round(v * 60), 0) / 60;
}

const missingSide = (p: DayPunch | undefined) =>
    !!p?.worked && (!p.punchIn || !p.punchOut || (!!p.punchIn2 !== !!p.punchOut2));

/** One contractor's month: attendance cells and the figures pay is worked out from. */
function contractorMonth(reg: MonthlyRegister, r: RegisterRow, punches: Map<string, DayPunch>, minimum: number) {
    const days = reg.days.map((d) => punches.get(`${r.empNo}|${d.key}`));
    const worked = days.filter((p) => p?.worked).length;
    const paidHolidays = r.cells.filter((c) => c.code === "PH" && !c.noPay).length;
    const holidaysWorked = r.cells.filter((c) => c.holidayWorked).length;
    return {
        days,
        worked,
        paidHolidays,
        holidaysWorked,
        // A paid holiday that was also worked is paid as the holiday and as a day worked.
        payable: worked + paidHolidays,
        hours: minutesSum(days.map((p) => p?.hours ?? 0)),
        ot: minutesSum(days.map((p) => contractorOt(p?.hours ?? null, minimum))),
        incomplete: days.filter(missingSide).length,
    };
}

export async function renderAttendanceWorkbook(params: { year: number; month: number; companies: WorkbookCompany[]; extra?: (wb: ExcelJS.Workbook) => Promise<void> }): Promise<Buffer> {
    const { year, month, companies } = params;
    const wb = new ExcelJS.Workbook();
    wb.creator = "ClusterHR";
    wb.created = new Date();
    const minimum = await overtimeMinimumMinutes();
    const monthLabel = new Date(year, month - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" });

    for (const company of companies) {
        const reg = await withArrears(await buildMonthlyRegister({ year, month, companies: [company], today: new Date() }));
        const punches = await punchMap(reg.rows.map((r) => r.empNo), year, month);
        const title = COMPANY_TITLE[company];

        if (company === "sukhakarta") {
            // 1. Monthly register, exactly as the HR sheet.
            addSheet(wb, reg, reg.rows, `${title} REGISTER`, `${title} - MONTHLY REGISTER ${monthLabel}`);
            if (reg.rows.some((r) => r.arrears)) addLedgerSheets(wb, reg, reg.rows, `${title} LEAVE`, `${title} ARREARS`);

            // 2. Punch record: way in, way out and hours for every day.
            const otAllowed = new Set((await prisma.employee.findMany({ where: { EMPNO: { in: reg.rows.map((r) => r.empNo) }, OR: [{ overtimeEligible: true }, { shiftPattern: "DOUBLE" }] }, select: { EMPNO: true } })).map((e) => e.EMPNO));
            const rows: GridRow[] = reg.rows.map((r) => {
                const days = reg.days.map((d) => punches.get(`${r.empNo}|${d.key}`));
                const cells = r.cells.map((cell, i) => ({ code: cell.code, lines: days[i]?.worked ? punchLines(days[i]!, reg.days[i].key) : null }));
                const worked = r.cells.filter((c) => c.code === "P" || c.code === "HA").length;
                const hours = minutesSum(days.map((p) => p?.hours ?? 0));
                // Staff overtime only for people switched on for it in Employee Master.
                const ot = minutesSum(days.map((p) => (otAllowed.has(r.empNo) ? p?.overtime ?? 0 : 0)));
                const a = r.arrears;
                return { empCode: r.empCode, name: r.name, cells, summary: [worked, hoursToHM(hours), hoursToHM(ot), a?.earned ?? 0, a?.adjusted ?? 0, a?.closing ?? 0, days.filter(missingSide).length] };
            });
            const holidays = new Set(reg.days.filter((d) => d.holidayName).map((d) => d.key));
            writePunchGrid(wb.addWorksheet(safeName(`${title} PUNCHES`)), reg, `${title} - PUNCH RECORD ${monthLabel}`, ["In", "Out", "Total"], holidays, ["Days worked", "Hours", "OT hours", "Arrears earned", "Arrears used", "Arrears left", "Days with a punch not added yet."], rows, [
                ...PUNCH_NOTES,
                "Arrears: a Thursday worked earns one day (from November 2026: over 6 hours a full day, over 4 hours half a day; from 19 December 2026: 6 hours or more a full day, 3 hours or more half a day, once the arrear request is approved). Arrears are used first against lost days.",
            ]);

            // 3. Overtime for the employees flagged for it.
            const otStaff = await prisma.employee.findMany({
                where: { EMPNO: { in: reg.rows.map((r) => r.empNo) }, overtimeEligible: true },
                select: { EMPNO: true, name: true, overtimeThresholdHours: true },
                orderBy: { name: "asc" },
            });
            const ot = wb.addWorksheet(safeName(`${title} OT`));
            ot.mergeCells(1, 1, 1, 6);
            ot.getCell(1, 1).value = `${title} - OVERTIME ${monthLabel}`;
            ot.getCell(1, 1).font = { bold: true, size: 14 };
            ["Sr.No.", "Emp code", "Name", "Overtime after (hours a day)", "Days with overtime", "Total OT hours"].forEach((h, i) => {
                const c = ot.getRow(3).getCell(i + 1);
                c.value = h;
                c.font = { bold: true };
                c.alignment = { ...center, wrapText: true };
                c.fill = solid("DCE6F1");
                c.border = thin;
            });
            let total = 0;
            otStaff.forEach((e, idx) => {
                const days = reg.days.map((d) => punches.get(`${e.EMPNO}|${d.key}`)?.overtime ?? 0).filter((v) => v > 0);
                const hours = minutesSum(days);
                total += hours;
                const row = ot.getRow(4 + idx);
                [idx + 1, e.EMPNO, e.name, e.overtimeThresholdHours ?? "", days.length, hoursToHM(hours)].forEach((v, i) => {
                    const c = row.getCell(i + 1);
                    c.value = v;
                    c.border = thin;
                    c.alignment = i === 2 ? { vertical: "middle" } : center;
                });
            });
            const footRow = ot.getRow(4 + otStaff.length);
            footRow.getCell(3).value = "Total";
            footRow.getCell(3).font = { bold: true };
            footRow.getCell(6).value = hoursToHM(total);
            footRow.getCell(6).font = { bold: true };
            [1, 2, 3, 4, 5, 6].forEach((c) => { ot.getColumn(c).width = c === 3 ? 30 : 16; });
        } else {
            // Contractor firm. Contractors with no punch this month are left out, as they are hidden on screen.
            const active = reg.rows.filter((r) => reg.days.some((d) => punches.get(`${r.empNo}|${d.key}`)?.worked));
            const hasDiwali = reg.days.some((d) => isDiwaliHoliday(d.holidayName));
            const rows: GridRow[] = active.map((r) => {
                const m = contractorMonth(reg, r, punches, minimum);
                const cells = r.cells.map((cell, i) => {
                    const p = m.days[i];
                    const lines = p?.worked ? [...punchLines(p, reg.days[i].key), contractorOt(p.hours, minimum) > 0 ? hoursToHM(contractorOt(p.hours, minimum)) : "-"] : null;
                    return { code: cell.code, lines };
                });
                const extra = hasDiwali ? [r.diwali ? `${r.diwali.present}/${r.diwali.working}` : "", r.diwali?.eligible ? "Yes" : "No"] : [];
                return { empCode: r.empCode, name: r.name, cells, summary: [m.worked, m.paidHolidays, m.holidaysWorked, m.payable, hoursToHM(m.hours), hoursToHM(m.ot), m.incomplete, ...extra] };
            });
            const diwali = reg.days.filter((d) => isDiwaliHoliday(d.holidayName)).map((d) => d.key);
            const holidays = new Set(reg.days.filter((d) => contractorPaidHoliday(d.key, d.isWeeklyOff, d.holidayName, diwali)).map((d) => d.key));
            writePunchGrid(
                wb.addWorksheet(safeName(`${title} PUNCHES`)),
                reg,
                `${title} - PUNCH RECORD ${monthLabel}`,
                ["In", "Out", "Total", "OT"],
                holidays,
                ["Days worked", "Paid holidays", "Holidays worked", "Payable days", "Hours", "OT hours", "Days with a punch not added yet.", ...(hasDiwali ? ["Days attended for Diwali rule", "Diwali paid"] : [])],
                rows,
                [
                    ...PUNCH_NOTES,
                    `Overtime is time beyond ${CONTRACTOR_OT_AFTER_HOURS} hours on a day, Thursdays included, counted only when it is more than ${minimum} minutes. Payable days = days worked + paid holidays; a paid holiday that was worked counts as both.`,
                    "Paid holidays: 26 January and 15 August. Diwali days, and a Thursday next to or inside the Diwali break, only with the required attendance in the Diwali month (otherwise they show PH or WO but are not counted). Any other Thursday is paid only if worked.",
                ],
            );
        }
    }

    // One overtime sheet for all selected contractor firms.
    const contractorCompanies = companies.filter((c) => c !== "sukhakarta");
    if (contractorCompanies.length > 0) {
        const all: Array<{ firm: string; empNo: string; name: string; worked: number; paidHolidays: number; payable: number; ot: number }> = [];
        for (const company of contractorCompanies) {
            const reg = await buildMonthlyRegister({ year, month, companies: [company], today: new Date() });
            const punches = await punchMap(reg.rows.map((r) => r.empNo), year, month);
            for (const r of reg.rows.filter((row) => reg.days.some((d) => punches.get(`${row.empNo}|${d.key}`)?.worked))) {
                const m = contractorMonth(reg, r, punches, minimum);
                all.push({ firm: COMPANY_TITLE[company], empNo: String(r.empCode), name: r.name, worked: m.worked, paidHolidays: m.paidHolidays, payable: m.payable, ot: m.ot });
            }
        }
        const headers = ["Sr.No.", "Firm", "Emp code", "Name", "Days worked", "Paid holidays", "Payable days", "OT hours"];
        const ws = wb.addWorksheet("CONTRACTOR OT");
        ws.mergeCells(1, 1, 1, headers.length);
        ws.getCell(1, 1).value = `CONTRACTORS - PAYABLE DAYS AND OVERTIME ${monthLabel} (overtime beyond ${CONTRACTOR_OT_AFTER_HOURS} hours a day, when more than ${minimum} minutes)`;
        ws.getCell(1, 1).font = { bold: true, size: 14 };
        headers.forEach((h, i) => {
            const c = ws.getRow(3).getCell(i + 1);
            c.value = h;
            c.font = { bold: true };
            c.alignment = { ...center, wrapText: true };
            c.fill = solid("DCE6F1");
            c.border = thin;
        });
        all.forEach((r, idx) => {
            const row = ws.getRow(4 + idx);
            [idx + 1, r.firm, r.empNo, r.name, r.worked, r.paidHolidays, r.payable, hoursToHM(r.ot)].forEach((v, i) => {
                const c = row.getCell(i + 1);
                c.value = v;
                c.border = thin;
                c.alignment = i === 3 || i === 1 ? { vertical: "middle" } : center;
            });
        });
        const foot = ws.getRow(4 + all.length);
        foot.getCell(4).value = "Total";
        foot.getCell(5).value = all.reduce((a, r) => a + r.worked, 0);
        foot.getCell(6).value = all.reduce((a, r) => a + r.paidHolidays, 0);
        foot.getCell(7).value = all.reduce((a, r) => a + r.payable, 0);
        foot.getCell(8).value = hoursToHM(minutesSum(all.map((r) => r.ot)));
        [4, 5, 6, 7, 8].forEach((c) => { foot.getCell(c).font = { bold: true }; });
        headers.forEach((_, i) => { ws.getColumn(i + 1).width = i === 3 ? 30 : i === 1 ? 22 : 14; });
    }

    if (params.extra) await params.extra(wb);
    if (wb.worksheets.length === 0) wb.addWorksheet("Nothing yet selected");
    return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Contractor overtime for one day: time beyond the standard day, when it is more than the policy minimum. */
function contractorOt(hours: number | null, minimumMinutes: number): number {
    if (hours == null) return 0;
    return countedOvertime(Math.max(0, hours - CONTRACTOR_OT_AFTER_HOURS), minimumMinutes);
}

export type { RegisterRow };

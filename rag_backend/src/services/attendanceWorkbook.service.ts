import ExcelJS from "exceljs";
import prisma from "../prisma/client";
import { buildMonthlyRegister, MonthlyRegister, RegisterRow } from "./attendanceRegister.service";
import { addSheet } from "./attendanceRegisterExcel";
import { CODE_STYLE, DayCode } from "../utils/attendanceRegisterCore";
import { istDateKey } from "./attendancePenalty.service";

/**
 * One workbook per download. Company staff: the monthly register, the punch record
 * and the overtime sheet. Each contractor firm: its own punch record, plus one
 * overtime sheet for all contractors. Contractors have no weekly off and are paid
 * for the days they work, so their sheets count days worked and overtime only.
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
    sukhakarta: "ENGINEERING CLUSTER PUNE",
    swami: "SWAMI MANPOWER",
    shivanya: "SHIVANYA ENTERPRISES",
};

interface GridRow {
    empCode: string | number;
    name: string;
    /** Per day: text to show and the register code that sets its colour. */
    cells: Array<{ text: string; code: DayCode }>;
    summary: Array<string | number>;
}

/** Writes a day-by-day grid in the register layout: title, weekday and date rows, colour-coded cells, totals. */
function writeGrid(
    ws: ExcelJS.Worksheet,
    reg: MonthlyRegister,
    heading: string,
    summaryHeaders: string[],
    rows: GridRow[],
    footer?: { label: string; values: Array<string | number> },
) {
    const lastDayCol = FIRST_DAY_COL + reg.daysInMonth - 1;
    const sumStart = lastDayCol + 1;
    const lastCol = sumStart + summaryHeaders.length - 1;

    ws.mergeCells(1, 1, 1, lastCol);
    const title = ws.getCell(1, 1);
    title.value = heading;
    title.font = { bold: true, size: 14 };
    ws.getRow(1).height = 24;

    ["Sr.No.", "Emp code", "Name"].forEach((h, i) => {
        ws.mergeCells(3, i + 1, 4, i + 1);
        const c = ws.getCell(3, i + 1);
        c.value = h;
        c.font = { bold: true };
        c.alignment = center;
        c.fill = solid("DCE6F1");
        c.border = thin;
    });
    reg.days.forEach((d, i) => {
        const col = FIRST_DAY_COL + i;
        const fill = d.holidayName ? CODE_STYLE.PH.fill : d.isWeeklyOff ? CODE_STYLE.WO.fill : "DCE6F1";
        const top = ws.getCell(3, col);
        top.value = d.dowName;
        const bottom = ws.getCell(4, col);
        bottom.value = d.day;
        for (const c of [top, bottom]) {
            c.font = { bold: true, size: 9 };
            c.alignment = center;
            c.fill = solid(fill);
            c.border = thin;
        }
    });
    summaryHeaders.forEach((h, i) => {
        const col = sumStart + i;
        ws.mergeCells(3, col, 4, col);
        const c = ws.getCell(3, col);
        c.value = h;
        c.font = { bold: true };
        c.alignment = { ...center, wrapText: true };
        c.fill = solid("DCE6F1");
        c.border = thin;
    });

    rows.forEach((r, idx) => {
        const row = ws.getRow(5 + idx);
        row.getCell(1).value = idx + 1;
        row.getCell(2).value = r.empCode;
        row.getCell(3).value = r.name;
        for (let c = 1; c <= 3; c++) {
            row.getCell(c).border = thin;
            row.getCell(c).alignment = c === 3 ? { vertical: "middle" } : center;
        }
        r.cells.forEach((cell, i) => {
            const c = row.getCell(FIRST_DAY_COL + i);
            c.value = cell.text;
            c.alignment = center;
            c.border = thin;
            c.font = { size: 9 };
            if (cell.code) {
                const style = CODE_STYLE[cell.code as Exclude<DayCode, "">];
                c.fill = solid(style.fill);
                c.font = { size: 9, color: { argb: `FF${style.font}` } };
            }
        });
        r.summary.forEach((v, i) => {
            const c = row.getCell(sumStart + i);
            c.value = v;
            c.alignment = center;
            c.border = thin;
            c.font = { bold: true };
        });
    });

    if (footer) {
        const row = ws.getRow(5 + rows.length);
        row.getCell(3).value = footer.label;
        row.getCell(3).font = { bold: true };
        footer.values.forEach((v, i) => {
            const c = row.getCell(sumStart + i);
            c.value = v;
            c.font = { bold: true };
            c.alignment = center;
            c.border = thin;
            c.fill = solid("F2F2F2");
        });
    }

    ws.getColumn(1).width = 7;
    ws.getColumn(2).width = 9;
    ws.getColumn(3).width = 30;
    for (let c = FIRST_DAY_COL; c <= lastDayCol; c++) ws.getColumn(c).width = 6;
    summaryHeaders.forEach((_, i) => { ws.getColumn(sumStart + i).width = 11; });
    ws.views = [{ state: "frozen", xSplit: 3, ySplit: 4 }];
    ws.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
}

/** Punch records and worked hours for every employee in the register, keyed by empNo and IST day. */
async function punchMap(empnos: string[], year: number, month: number) {
    const monthStart = new Date(Date.UTC(year, month - 1, 1) - 5.5 * 3600 * 1000);
    const monthEnd = new Date(Date.UTC(year, month, 1) - 5.5 * 3600 * 1000 - 1);
    const records = await prisma.attendanceRecord.findMany({
        where: { employeeId: { in: empnos }, date: { gte: monthStart, lte: monthEnd } },
        select: { employeeId: true, date: true, punchIn: true, hoursWorked: true, overtimeHours: true },
    });
    const map = new Map<string, { hours: number | null; overtime: number; worked: boolean }>();
    for (const r of records) {
        map.set(`${r.employeeId}|${istDateKey(r.date)}`, {
            hours: r.hoursWorked,
            overtime: r.overtimeHours ?? 0,
            worked: !!r.punchIn,
        });
    }
    return map;
}

function minutesSum(values: number[]): number {
    return values.reduce((a, v) => a + Math.round(v * 60), 0) / 60;
}

export async function renderAttendanceWorkbook(params: { year: number; month: number; companies: WorkbookCompany[] }): Promise<Buffer> {
    const { year, month, companies } = params;
    const wb = new ExcelJS.Workbook();
    wb.creator = "ClusterHR";
    wb.created = new Date();
    const monthLabel = new Date(year, month - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" });

    for (const company of companies) {
        const reg = await buildMonthlyRegister({ year, month, companies: [company], today: new Date() });
        const punches = await punchMap(reg.rows.map((r) => r.empNo), year, month);
        const title = COMPANY_TITLE[company];

        if (company === "sukhakarta") {
            // 1. Monthly register, exactly as the HR sheet.
            addSheet(wb, reg, reg.rows, `${title} REGISTER`, `${title} - MONTHLY REGISTER ${monthLabel}`);

            // 2. Punch record: the same layout, each cell shows the hours worked that day.
            const rows: GridRow[] = reg.rows.map((r) => {
                const cells = r.cells.map((cell, i) => {
                    const p = punches.get(`${r.empNo}|${reg.days[i].key}`);
                    return { code: cell.code, text: p?.worked && p.hours != null ? hoursToHM(p.hours) : cell.code === "WO" || cell.code === "PH" ? "" : cell.code };
                });
                const worked = r.cells.filter((c) => c.code === "P" || c.code === "HA").length;
                const hours = minutesSum(reg.days.map((d) => punches.get(`${r.empNo}|${d.key}`)?.hours ?? 0));
                const ot = minutesSum(reg.days.map((d) => punches.get(`${r.empNo}|${d.key}`)?.overtime ?? 0));
                return { empCode: r.empCode, name: r.name, cells, summary: [worked, hoursToHM(hours), hoursToHM(ot)] };
            });
            writeGrid(wb.addWorksheet(safeName(`${title} PUNCHES`)), reg, `${title} - PUNCH RECORD ${monthLabel}`, ["Days worked", "Hours", "OT hours"], rows);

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
            // Contractor firm: names once, days across, days worked and overtime at the end.
            // Contractors with no punch this month are left out, as they are hidden on screen.
            const active = reg.rows.filter((r) => reg.days.some((d) => punches.get(`${r.empNo}|${d.key}`)?.worked));
            const rows: GridRow[] = active.map((r) => {
                const cells = r.cells.map((cell, i) => {
                    const p = punches.get(`${r.empNo}|${reg.days[i].key}`);
                    const worked = !!p?.worked;
                    return { code: (worked ? "P" : cell.code === "PH" ? "" : "A") as DayCode, text: worked && p?.hours != null ? hoursToHM(p.hours) : "" };
                });
                const present = cells.filter((c) => c.code === "P").length;
                const ot = minutesSum(reg.days.map((d) => contractorOt(punches.get(`${r.empNo}|${d.key}`)?.hours ?? null)));
                return { empCode: r.empCode, name: r.name, cells, summary: [present, hoursToHM(ot)] };
            });
            writeGrid(
                wb.addWorksheet(safeName(`${title} PUNCHES`)),
                reg,
                `${title} - PUNCH RECORD ${monthLabel}`,
                ["Days present", "OT hours"],
                rows,
            );
        }
    }

    // One overtime sheet for all selected contractor firms.
    const contractorCompanies = companies.filter((c) => c !== "sukhakarta");
    if (contractorCompanies.length > 0) {
        const all: Array<{ firm: string; empNo: string; name: string; present: number; ot: number }> = [];
        for (const company of contractorCompanies) {
            const reg = await buildMonthlyRegister({ year, month, companies: [company], today: new Date() });
            const punches = await punchMap(reg.rows.map((r) => r.empNo), year, month);
            for (const r of reg.rows.filter((row) => reg.days.some((d) => punches.get(`${row.empNo}|${d.key}`)?.worked))) {
                const days = reg.days.map((d) => punches.get(`${r.empNo}|${d.key}`));
                all.push({
                    firm: COMPANY_TITLE[company],
                    empNo: String(r.empCode),
                    name: r.name,
                    present: days.filter((d) => d?.worked).length,
                    ot: minutesSum(days.map((d) => contractorOt(d?.hours ?? null))),
                });
            }
        }
        const ws = wb.addWorksheet("CONTRACTOR OT");
        ws.mergeCells(1, 1, 1, 6);
        ws.getCell(1, 1).value = `CONTRACTORS - OVERTIME ${monthLabel} (hours beyond ${CONTRACTOR_OT_AFTER_HOURS} a day)`;
        ws.getCell(1, 1).font = { bold: true, size: 14 };
        ["Sr.No.", "Firm", "Emp code", "Name", "Days present", "OT hours"].forEach((h, i) => {
            const c = ws.getRow(3).getCell(i + 1);
            c.value = h;
            c.font = { bold: true };
            c.alignment = { ...center, wrapText: true };
            c.fill = solid("DCE6F1");
            c.border = thin;
        });
        all.forEach((r, idx) => {
            const row = ws.getRow(4 + idx);
            [idx + 1, r.firm, r.empNo, r.name, r.present, hoursToHM(r.ot)].forEach((v, i) => {
                const c = row.getCell(i + 1);
                c.value = v;
                c.border = thin;
                c.alignment = i === 3 || i === 1 ? { vertical: "middle" } : center;
            });
        });
        const foot = ws.getRow(4 + all.length);
        foot.getCell(4).value = "Total";
        foot.getCell(4).font = { bold: true };
        foot.getCell(6).value = hoursToHM(minutesSum(all.map((r) => r.ot)));
        foot.getCell(6).font = { bold: true };
        [1, 2, 3, 4, 5, 6].forEach((c) => { ws.getColumn(c).width = c === 4 ? 30 : c === 2 ? 22 : 14; });
    }

    if (wb.worksheets.length === 0) wb.addWorksheet("Nothing selected");
    return Buffer.from(await wb.xlsx.writeBuffer());
}

/** Contractor overtime for one day: hours beyond the standard day. */
function contractorOt(hours: number | null): number {
    if (hours == null) return 0;
    return Math.max(0, hours - CONTRACTOR_OT_AFTER_HOURS);
}

export type { RegisterRow };

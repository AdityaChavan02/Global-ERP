import ExcelJS from "exceljs";
import { MonthlyRegister, RegisterRow } from "./attendanceRegister.service";
import { CODE_STYLE, DayCode, DayCell, isArrearDay } from "../utils/attendanceRegisterCore";

const FIRST_DAY_COL = 4; // A=Sr.No., B=Emp code, C=Name, D.. = days
const SUMMARY_HEADERS = ["HA", "PR", "AB", "LV", "UL", "Arrears Earned", "Arrears Used", "Arrears Left", "Leave Adjusted", "Leave Left", "WO", "PH", "TD"];

const solid = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb: `FF${argb}` } });
const thin: Partial<ExcelJS.Borders> = {
    top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" },
};
const center: Partial<ExcelJS.Alignment> = { horizontal: "center", vertical: "middle" };

/** Soft fill for a holiday column header; only an absence is red. */
export const AWAY_FILL = CODE_STYLE.PH.fill;
/** Two shown-only codes: a weekly off worked (an arrear, not a present day) and a day of unpaid leave. */
const EXTRA_STYLE = {
    AR: { fill: "E4DFEC", font: "000000", label: "Weekly off worked: saved as an arrear (not a present day)" },
    UL: { fill: "F8CBAD", font: "000000", label: "Unpaid leave (approved, not paid)" },
} as const;
export type ShownCode = Exclude<DayCode, ""> | keyof typeof EXTRA_STYLE;
export const excelStyle = (code: ShownCode) => (code === "AR" || code === "UL" ? EXTRA_STYLE[code] : CODE_STYLE[code]);
/** What the sheet writes for a day. */
export const shownCode = (cell: DayCell): DayCode | "AR" | "UL" =>
    isArrearDay(cell) && cell.code === "P" ? "AR" : cell.code === "A" && cell.unpaidLeave === 1 ? "UL" : cell.code;

function safeSheetName(name: string): string {
    return name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31).trim() || "Attendance";
}

export function addSheet(wb: ExcelJS.Workbook, reg: MonthlyRegister, rows: RegisterRow[], sheetName: string, heading: string) {
    const ws = wb.addWorksheet(safeSheetName(sheetName), { views: [{ state: "frozen", xSplit: 3, ySplit: 4 }] });
    const lastDayCol = FIRST_DAY_COL + reg.daysInMonth - 1;
    const sumStart = lastDayCol + 1;
    const lastCol = sumStart + SUMMARY_HEADERS.length - 1;

    // Title
    ws.mergeCells(1, 1, 1, lastCol);
    const title = ws.getCell(1, 1);
    title.value = heading;
    title.font = { bold: true, size: 14 };
    title.alignment = { horizontal: "left", vertical: "middle" };
    ws.getRow(1).height = 24;

    // Header rows 3 (weekday) and 4 (date); fixed columns span both rows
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
        const fill = d.holidayName ? AWAY_FILL : d.isWeeklyOff ? CODE_STYLE.WO.fill : "DCE6F1";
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
        if (d.holidayName) top.note = d.holidayName;
    });
    SUMMARY_HEADERS.forEach((h, i) => {
        const col = sumStart + i;
        ws.mergeCells(3, col, 4, col);
        const c = ws.getCell(3, col);
        c.value = h;
        c.font = { bold: true };
        c.alignment = { ...center, wrapText: true };
        c.fill = solid("DCE6F1");
        c.border = thin;
    });

    // Employee rows
    rows.forEach((r, idx) => {
        const rowNo = 5 + idx;
        const row = ws.getRow(rowNo);
        row.getCell(1).value = idx + 1;
        row.getCell(2).value = r.empCode;
        row.getCell(3).value = r.name;
        for (let c = 1; c <= 3; c++) {
            row.getCell(c).border = thin;
            row.getCell(c).alignment = c === 3 ? { vertical: "middle" } : center;
        }
        r.cells.forEach((cell, i) => {
            const c = row.getCell(FIRST_DAY_COL + i);
            const shown = shownCode(cell);
            c.value = shown;
            c.alignment = center;
            c.border = thin;
            c.font = { bold: shown !== "P", size: 10 };
            if (shown) {
                const style = excelStyle(shown as ShownCode);
                c.fill = solid(style.fill);
                c.font = { ...c.font, color: { argb: `FF${style.font}` } };
            }
        });
        const t = r.totals;
        const ledger = (r as { arrears?: { earned: number; closing: number } }).arrears;
        const lvl = (r as { leaveLedger?: { adjusted: number; closing: number } }).leaveLedger;
        [t.ha, t.pr, t.ab, t.lv, t.unpaid, ledger ? ledger.earned : t.arrearsEarned, t.arrears, ledger ? ledger.closing : "", lvl ? lvl.adjusted : "", lvl ? lvl.closing : "", t.wo, t.ph, t.td].forEach((v, i) => {
            const c = row.getCell(sumStart + i);
            c.value = v;
            c.alignment = center;
            c.border = thin;
            c.font = { bold: i === 12 };
            if (i === 12 && typeof v === "number" && v < reg.daysInMonth) c.fill = solid("FCE4D6");
        });
    });

    // Legend
    let legendRow = 5 + rows.length + 2;
    ws.getCell(legendRow, 3).value = "Legend";
    ws.getCell(legendRow, 3).font = { bold: true };
    ([...(Object.keys(CODE_STYLE) as Exclude<DayCode, "">[]), "AR", "UL"] as ShownCode[]).forEach((code) => {
        legendRow++;
        const s = excelStyle(code);
        const swatch = ws.getCell(legendRow, 2);
        swatch.value = code;
        swatch.fill = solid(s.fill);
        swatch.font = { bold: true, color: { argb: `FF${s.font}` } };
        swatch.alignment = center;
        swatch.border = thin;
        ws.getCell(legendRow, 3).value = s.label;
    });
    const notes = [
        "PR = P + half of HA (days present; a weekly off worked is an arrear, shown as AR, not counted here)   AB = A + half of HA (days lost, unpaid leave included)",
        "UL = unpaid leave days (already inside AB).  Arrears Earned = weekly offs worked and saved; Arrears Used = used this month against lost days; Arrears Left = still available.",
        "Leave Adjusted = lost days made good from the earned-leave balance this month (as on the payslip); Leave Left = earned-leave balance after this month.",
        "TD = PR + weekly offs worked (AR) + WO + PH + LV + Arrears Used + Leave Adjusted (days payable)",
        "Contractors: paid holidays are 26 Jan and 15 Aug; Diwali (and its Thursday) only with the required attendance. A paid holiday worked counts twice. Any other Thursday counts only if worked.",
    ];
    notes.forEach((n) => {
        legendRow++;
        ws.getCell(legendRow, 3).value = n;
        ws.getCell(legendRow, 3).font = { italic: true, size: 9 };
    });

    ws.getColumn(1).width = 7;
    ws.getColumn(2).width = 9;
    ws.getColumn(3).width = 30;
    for (let c = FIRST_DAY_COL; c <= lastDayCol; c++) ws.getColumn(c).width = 4.6;
    SUMMARY_HEADERS.forEach((_, i) => { ws.getColumn(sumStart + i).width = i >= 5 && i <= 9 ? 9 : 6; });
    ws.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
}

export interface RenderOptions {
    /** One sheet per company (matches the workbook HR already keeps). */
    perCompany?: boolean;
    heading?: string;
}

export async function renderRegisterWorkbook(reg: MonthlyRegister, opts: RenderOptions = {}): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    wb.creator = "ClusterHR";
    wb.created = new Date();

    const groups = new Map<string, { label: string; rows: RegisterRow[] }>();
    for (const r of reg.rows) {
        const g = groups.get(r.companyKey) ?? { label: r.company, rows: [] };
        g.rows.push(r);
        groups.set(r.companyKey, g);
    }

    if (opts.perCompany && groups.size > 1) {
        const short = `${reg.label.slice(0, 3)} ${String(reg.year).slice(2)}`;
        for (const [k, g] of groups) {
            addSheet(wb, reg, g.rows, `${k.toUpperCase()} ${short}`, `${g.label.toUpperCase()} - ATTENDANCE ${reg.label}`);
        }
    } else if (reg.rows.length === 1) {
        const r = reg.rows[0];
        addSheet(wb, reg, reg.rows, `${r.name} ${reg.label}`, opts.heading ?? `${r.name.toUpperCase()} (${r.empCode}) - ATTENDANCE ${reg.label}`);
    } else {
        addSheet(wb, reg, reg.rows, `${reg.label} ATTENDANCE`, opts.heading ?? `ATTENDANCE ${reg.label}`);
    }
    if (wb.worksheets.length === 0) addSheet(wb, reg, [], `${reg.label} ATTENDANCE`, `ATTENDANCE ${reg.label}`);

    return Buffer.from(await wb.xlsx.writeBuffer());
}

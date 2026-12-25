import ExcelJS from "exceljs";
import { MonthlyRegister, RegisterRow } from "./attendanceRegister.service";
import { CODE_STYLE, DayCode, DayCell, isArrearDay } from "../utils/attendanceRegisterCore";

const FIRST_DAY_COL = 4; // A=Sr.No., B=Emp code, C=Name, D.. = days
const SUMMARY_HEADERS = ["HA", "PR", "AB", "PL", "UL", "Arrears Earned", "Arrears Used", "Arrears Left", "Leave Adjusted", "Leave Left", "WO", "PH", "TD"];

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
export type ShownCode = Exclude<DayCode, ""> | keyof typeof EXTRA_STYLE | "PL";
export const excelStyle = (code: ShownCode) => (code === "AR" || code === "UL" ? EXTRA_STYLE[code] : CODE_STYLE[code === "PL" ? "LV" : code]);
/** What the sheet writes for a day. */
export const shownCode = (cell: DayCell): DayCode | "AR" | "UL" | "PL" =>
    isArrearDay(cell) && cell.code === "P" ? "AR" : cell.code === "A" && cell.unpaidLeave === 1 ? "UL" : cell.code === "LV" ? "PL" : cell.code;

/** Excel allows 31 characters and no two sheets alike. A long company name is shortened before the last word ("... LEAVE"), which says what the sheet is. */
export function uniqueSheetName(wb: ExcelJS.Workbook, name: string): string {
    let clean = name.replace(/[\\/?*[\]:]/g, " ").trim() || "Attendance";
    if (clean.length > 31) {
        const tail = clean.split(/\s+/).pop()!.slice(0, 15);
        clean = `${clean.slice(0, 30 - tail.length).trim()} ${tail}`;
    }
    let out = clean;
    for (let n = 2; wb.worksheets.some((w) => w.name.toLowerCase() === out.toLowerCase()); n++) out = `${clean.slice(0, 30 - String(n).length).trim()} ${n}`;
    return out;
}

export function addSheet(wb: ExcelJS.Workbook, reg: MonthlyRegister, rows: RegisterRow[], sheetName: string, heading: string) {
    const ws = wb.addWorksheet(uniqueSheetName(wb, sheetName), { views: [{ state: "frozen", xSplit: 3, ySplit: 4 }] });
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
        const allocation = dayNotes(reg, r);
        r.cells.forEach((cell, i) => {
            const c = row.getCell(FIRST_DAY_COL + i);
            const shown = shownCode(cell);
            c.value = shown;
            c.alignment = center;
            c.border = thin;
            c.font = { bold: shown !== "P", size: 10 };
            const why = allocation.get(i);
            if (why) c.note = why;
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
        swatch.value = code === "LV" ? "PL" : code;
        swatch.fill = solid(s.fill);
        swatch.font = { bold: true, color: { argb: `FF${s.font}` } };
        swatch.alignment = center;
        swatch.border = thin;
        ws.getCell(legendRow, 3).value = code === "LV" ? "PL - Paid leave (approved)" : s.label;
    });
    const notes = [
        "PR = P + half of HA (days present; a weekly off worked is an arrear, shown as AR, not counted here)   AB = A + half of HA (days lost, unpaid leave included)",
        "UL = unpaid leave days (already inside AB).  Arrears Earned = weekly offs worked and saved; Arrears Used = used this month against lost days; Arrears Left = still available.",
        "Leave Adjusted = lost days made good from the earned-leave balance this month (as on the payslip); Leave Left = earned-leave balance after this month.",
        "TD = PR + weekly offs worked (AR) + WO + PH + PL + Arrears Used + Leave Adjusted (days payable)",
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


type Ledgered = RegisterRow & {
    arrears?: { opening: number; earned: number; manualCredit: number; absences: number; adjusted: number; closing: number };
    leaveLedger?: { opening: number; generated: number; taken: number; adjusted: number; closing: number; lop: number };
};
const num2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Lost days (absent, or the absent half of a half day) are made good in date order: arrears first,
 * then the earned-leave balance, and what is left is loss of pay. Same order the payslip uses.
 */
function allocateLostDays(reg: MonthlyRegister, r0: RegisterRow) {
    const r = r0 as Ledgered;
    let arr = r.arrears?.adjusted ?? 0;
    let lv = r.leaveLedger?.adjusted ?? 0;
    const out: { i: number; date: string; lost: number; fromArrears: number; fromLeave: number; lop: number; unpaid: number }[] = [];
    r.cells.forEach((cell, i) => {
        const base = cell.code === "A" ? 1 : cell.code === "HA" ? 0.5 : 0;
        if (!base) return;
        const unpaid = Math.min(base, cell.unpaidLeave ?? 0);
        let lost = num2(base - unpaid);
        const date = `${reg.days[i].day} ${reg.label.slice(0, 3)}`;
        const fromArrears = num2(Math.min(lost, arr)); arr = num2(arr - fromArrears); lost = num2(lost - fromArrears);
        const fromLeave = num2(Math.min(lost, lv)); lv = num2(lv - fromLeave); lost = num2(lost - fromLeave);
        out.push({ i, date, lost: num2(base - unpaid), fromArrears, fromLeave, lop: lost, unpaid });
    });
    return out;
}

/** The cell notes: where a lost day was made good, and where a weekly off worked became an arrear. */
function dayNotes(reg: MonthlyRegister, r: RegisterRow): Map<number, string> {
    const notes = new Map<number, string>();
    for (const a of allocateLostDays(reg, r)) {
        const parts: string[] = [];
        if (a.fromArrears) parts.push(`${a.fromArrears} day made good from arrears`);
        if (a.fromLeave) parts.push(`${a.fromLeave} day made good from the leave balance (paid)`);
        if (a.lop) parts.push(`${a.lop} day loss of pay`);
        if (a.unpaid) parts.push(`${a.unpaid} day unpaid leave`);
        if (parts.length) notes.set(a.i, parts.join("; "));
    }
    r.cells.forEach((cell, i) => {
        if (shownCode(cell) === "AR") notes.set(i, `Weekly off worked: ${(cell.arrearCredit ?? 1)} day saved as an arrear`);
    });
    return notes;
}

const head = (ws: ExcelJS.Worksheet, rowNo: number, labels: string[]) => {
    labels.forEach((h, i) => {
        const c = ws.getCell(rowNo, i + 1);
        c.value = h; c.font = { bold: true }; c.alignment = { ...center, wrapText: true };
        c.fill = solid("DCE6F1"); c.border = thin;
    });
};

/** Two extra sheets: the month's leave after adjustment, and where arrears were earned and used. */
export function addLedgerSheets(wb: ExcelJS.Workbook, reg: MonthlyRegister, rows: RegisterRow[], leaveName: string, arrearsName: string) {
    const staff = (rows as Ledgered[]).filter((r) => r.arrears);

    const lw = wb.addWorksheet(uniqueSheetName(wb, leaveName), { views: [{ state: "frozen", xSplit: 3, ySplit: 3 }] });
    lw.mergeCells(1, 1, 1, 11);
    lw.getCell(1, 1).value = `LEAVE SHEET ${reg.label} (after adjusting lost days)`;
    lw.getCell(1, 1).font = { bold: true, size: 14 };
    const lh = ["Sr.No.", "Emp code", "Name", "Balance at start", "Generated this month", "Paid leave taken", "Adjusted against lost days", "Unpaid leave", "Balance left", "Loss of pay days", "Days adjusted from leave"];
    head(lw, 3, lh);
    staff.forEach((r, idx) => {
        const l = r.leaveLedger;
        const adj = allocateLostDays(reg, r).filter((a) => a.fromLeave).map((a) => `${a.date} (${a.fromLeave})`).join(", ");
        [idx + 1, r.empCode, r.name, l?.opening ?? "", l?.generated ?? "", l?.taken ?? "", l?.adjusted ?? "", r.totals.unpaid, l?.closing ?? "", num2((l?.lop ?? 0) + r.totals.unpaid), adj].forEach((v, i) => {
            const c = lw.getCell(4 + idx, i + 1);
            c.value = v as ExcelJS.CellValue; c.border = thin; c.alignment = i === 2 || i === 10 ? { vertical: "middle", wrapText: i === 10 } : center;
        });
    });
    [7, 9, 30, 11, 11, 11, 13, 9, 11, 11, 40].forEach((w, i) => { lw.getColumn(i + 1).width = w; });
    lw.getCell(5 + staff.length, 3).value = "Balance left = balance at start + generated - paid leave taken - adjusted against lost days. Paid leave is shown as PL on the register.";
    lw.getCell(5 + staff.length, 3).font = { italic: true, size: 9 };

    const aw = wb.addWorksheet(uniqueSheetName(wb, arrearsName), { views: [{ state: "frozen", xSplit: 3, ySplit: 3 }] });
    aw.mergeCells(1, 1, 1, 10);
    aw.getCell(1, 1).value = `ARREARS SHEET ${reg.label}`;
    aw.getCell(1, 1).font = { bold: true, size: 14 };
    head(aw, 3, ["Sr.No.", "Emp code", "Name", "Arrears at start", "Earned this month", "Weekly offs worked on", "Lost days this month", "Used against lost days", "Arrears left", "Days adjusted from arrears"]);
    staff.forEach((r, idx) => {
        const a = r.arrears!;
        const worked = r.cells.map((cell, i) => (shownCode(cell) === "AR" ? `${reg.days[i].day} ${reg.label.slice(0, 3)}` : "")).filter(Boolean).join(", ");
        const used = allocateLostDays(reg, r).filter((x) => x.fromArrears).map((x) => `${x.date} (${x.fromArrears})`).join(", ");
        [idx + 1, r.empCode, r.name, a.opening, a.earned, worked, a.absences, a.adjusted, a.closing, used].forEach((v, i) => {
            const c = aw.getCell(4 + idx, i + 1);
            c.value = v as ExcelJS.CellValue; c.border = thin; c.alignment = i === 2 || i === 5 || i === 9 ? { vertical: "middle", wrapText: true } : center;
        });
    });
    [7, 9, 30, 11, 11, 30, 11, 13, 11, 40].forEach((w, i) => { aw.getColumn(i + 1).width = w; });
    aw.getCell(5 + staff.length, 3).value = "A weekly off worked is paid as usual and also saved as an arrear. Arrears are used first against absent days and carry forward until used.";
    aw.getCell(5 + staff.length, 3).font = { italic: true, size: 9 };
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
    if (reg.rows.some((r) => (r as Ledgered).arrears)) {
        const short = `${reg.label.slice(0, 3)} ${String(reg.year).slice(2)}`;
        addLedgerSheets(wb, reg, reg.rows, `LEAVE ${short}`, `ARREARS ${short}`);
    }
    if (wb.worksheets.length === 0) addSheet(wb, reg, [], `${reg.label} ATTENDANCE`, `ATTENDANCE ${reg.label}`);

    return Buffer.from(await wb.xlsx.writeBuffer());
}

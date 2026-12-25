import ExcelJS from "exceljs";
import prisma from "../prisma/client";
import { renderAttendanceWorkbook } from "./attendanceWorkbook.service";
import { advanceAccounts } from "./advanceAccount.service";

/**
 * The payroll workbook: the company's monthly register, leave and arrears sheets, punch record and overtime (from the
 * attendance workbook), then OT & ADVANCE and PAYROLL, all in one file. Company staff only (contract workers are paid by
 * their firms).
 */
const thin: Partial<ExcelJS.Borders> = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
const head = (ws: ExcelJS.Worksheet, row: number, labels: string[]) => {
    labels.forEach((l, i) => {
        const c = ws.getRow(row).getCell(i + 1);
        c.value = l; c.font = { bold: true }; c.border = thin;
        c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
        c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCE6F1" } };
    });
};
const put = (ws: ExcelJS.Worksheet, row: number, vals: (string | number | null)[], boldFrom = -1) => {
    vals.forEach((v, i) => {
        const c = ws.getRow(row).getCell(i + 1);
        c.value = v; c.border = thin;
        if (typeof v === "number") c.numFmt = "#,##0.##";
        if (boldFrom >= 0 && i >= boldFrom) c.font = { bold: true };
    });
};
const title = (ws: ExcelJS.Worksheet, text: string, cols: number) => {
    ws.mergeCells(1, 1, 1, cols);
    ws.getCell(1, 1).value = text; ws.getCell(1, 1).font = { bold: true, size: 14 };
};

async function addPayrollSheets(wb: ExcelJS.Workbook, year: number, month: number, label: string) {
    const slips = await prisma.payslip.findMany({ where: { payMonth: month, payYear: year, empNo: { startsWith: "EMP" } }, orderBy: { empNo: "asc" } });
    const key = `${year}-${String(month).padStart(2, "0")}`;
    const adv = await prisma.salaryAdvanceDeduction.findMany({ where: { month: key } });
    const advBy = new Map(adv.map((a) => [a.employeeId, a]));
    const accounts = await advanceAccounts(slips.map((s) => s.empNo));
    const nameOf = new Map(slips.map((s) => [s.empNo, s.employeeName]));

    // OT & ADVANCE: the overtime workings, then the advances (given, taken this month, balance).
    const oa = wb.addWorksheet("OT & ADVANCE");
    title(oa, `OT & ADVANCE ${label}`, 8);
    head(oa, 3, ["Sr. No.", "Name", "Total extra hours", "Monthly gross", "Days", "Per day", "Per hour", "OT payable"]);
    let r = 4, n = 0, otSum = 0;
    for (const s of slips.filter((x) => (x.overtime ?? 0) > 0 || (x.otHours ?? 0) > 0)) {
        n++; otSum += s.overtime ?? 0;
        const gross = Math.round(s.annualCtc / 12);
        put(oa, r++, [n, s.employeeName, s.otHours ?? 0, gross, s.totalDays, Math.round((gross / s.totalDays) * 100) / 100, s.hourlyRate ?? 0, s.overtime ?? 0]);
    }
    put(oa, r++, ["", "Total", "", "", "", "", "", otSum], 0);
    r += 2;
    head(oa, r++, ["Sr. No.", "Advance salary", "Total amount given", "Deduction for the month", "Balance", "Taken from payslip", "Note"]);
    const advEmps = [...new Set([...adv.map((a) => a.employeeId), ...[...accounts.entries()].filter(([, a]) => a.left > 0).map(([e]) => e)])];
    let m = 0, dedSum = 0, leftSum = 0, givenSum = 0;
    for (const e of advEmps) {
        const a = advBy.get(e), acc = accounts.get(e);
        const ded = Math.round((acc?.history ?? []).filter((l) => l.kind === "REPAID" && l.date.startsWith(key)).reduce((t, l) => t + l.amount, 0) * 100) / 100;
        m++; dedSum += ded; leftSum += acc?.left ?? 0; givenSum += acc?.given ?? 0;
        put(oa, r++, [m, nameOf.get(e) ?? e, acc?.given ?? 0, ded, acc?.left ?? 0, a?.deductFromPayslip ? "Yes" : "No", a?.note ?? ""]);
    }
    put(oa, r++, ["", "Total", givenSum, dedSum, leftSum, "", ""], 0);
    [8, 30, 16, 18, 12, 14, 14, 16].forEach((w, i) => { oa.getColumn(i + 1).width = w; });

    // PAYROLL: what each payslip says.
    const pr = wb.addWorksheet("PAYROLL");
    title(pr, `PAYROLL ${label}`, 16);
    head(pr, 3, ["Emp no", "Name", "Monthly gross", "Days in month", "Paid days", "Unpaid days", "Earned gross", "PF", "Professional tax", "ESI", "TDS", "Advance", "EMI", "Overtime", "Total deductions", "Net payable"]);
    let row = 4; const tot = new Array(16).fill(0);
    for (const s of slips) {
        const v = [s.empNo, s.employeeName, Math.round(s.annualCtc / 12), s.totalDays, s.paidDays, s.lopDays, s.grossEarnings, s.epf, s.pt, s.esi, s.tds, s.advance ?? 0, (s as any).emi ?? 0, s.overtime ?? 0, s.totalDeductions, s.netPayable];
        put(pr, row++, v);
        [6, 7, 8, 9, 10, 11, 12, 13, 14, 15].forEach((i) => { tot[i] += Number(v[i]) || 0; });
    }
    put(pr, row, ["", "Total", "", "", "", "", ...tot.slice(6)], 0);
    [10, 28, 14, 10, 10, 10, 14, 10, 12, 8, 8, 10, 8, 10, 14, 14].forEach((w, i) => { pr.getColumn(i + 1).width = w; });
    pr.views = [{ state: "frozen", xSplit: 2, ySplit: 3 }];
}

export async function renderPayrollWorkbook(year: number, month: number): Promise<Buffer> {
    const label = new Date(year, month - 1, 1).toLocaleString("en-US", { month: "long", year: "numeric" });
    return renderAttendanceWorkbook({ year, month, companies: ["sukhakarta"], extra: (wb) => addPayrollSheets(wb, year, month, label) });
}

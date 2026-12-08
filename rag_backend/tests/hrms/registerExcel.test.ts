import { describe, it, expect } from "vitest";
import ExcelJS from "exceljs";
import { renderRegisterWorkbook } from "../../src/services/attendanceRegisterExcel";
import type { MonthlyRegister } from "../../src/services/attendanceRegister.service";
import { summariseCells, DAY_NAMES, DayCell } from "../../src/utils/attendanceRegisterCore";

function makeRegister(): MonthlyRegister {
    const year = 2026, month = 8, daysInMonth = 31;
    const days = Array.from({ length: daysInMonth }, (_, i) => {
        const date = new Date(year, month - 1, i + 1);
        return {
            key: `2026-08-${String(i + 1).padStart(2, "0")}`,
            day: i + 1,
            dow: date.getDay(),
            dowName: DAY_NAMES[date.getDay()],
            isWeeklyOff: date.getDay() === 4,
            holidayName: i + 1 === 15 ? "Independence Day" : null,
        };
    });
    const cells: DayCell[] = days.map((d) =>
        d.holidayName ? { code: "PH" } : d.isWeeklyOff ? { code: "WO" } : d.day === 3 ? { code: "A" } : d.day === 4 ? { code: "HA" } : { code: "P" });
    const row = (empNo: string, name: string, key: string) => ({
        empNo, empCode: Number(empNo.slice(3)), name, company: key, companyKey: key, department: "Lab", designation: "",
        cells, totals: summariseCells(cells, 0),
    });
    return { year, month, daysInMonth, label: "AUGUST 2026", days, rows: [row("EMP001", "Pravin Guthe", "sukhakarta"), row("EMP046", "Subhash Kamble", "swami")] };
}

const fill = (c: ExcelJS.Cell) => ((c.fill as ExcelJS.FillPattern)?.fgColor?.argb ?? "").toUpperCase();

describe("register workbook", () => {
    it("writes weekday + date headers, coloured cells and the summary columns", async () => {
        const buf = await renderRegisterWorkbook(makeRegister(), { perCompany: true });
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(buf as any);
        expect(wb.worksheets.map((w) => w.name)).toEqual(["SUKHAKARTA AUG 26", "SWAMI AUG 26"]);

        const ws = wb.worksheets[0];
        expect(ws.getCell(4, 1).value).toBe("Sr.No.");
        expect(ws.getCell(3, 4).value).toBe("Sat");      // 1 Aug 2026 is a Saturday
        expect(ws.getCell(4, 4).value).toBe(1);
        expect(ws.getCell(4, 4 + 14).value).toBe(15);
        expect(fill(ws.getCell(4, 4 + 14))).toBe("FFE2EFDA"); // holiday column header: soft green

        // Pravin's row is row 5: day 3 absent (red), day 4 half day (blue), Thursday 6 Aug weekly off, 15 Aug holiday
        expect(ws.getCell(5, 3).value).toBe("Pravin Guthe");
        expect(ws.getCell(5, 4 + 2).value).toBe("A");
        expect(fill(ws.getCell(5, 4 + 2))).toBe("FFFF0000");
        expect(ws.getCell(5, 4 + 3).value).toBe("HA");
        expect(fill(ws.getCell(5, 4 + 3))).toBe("FFFCE4D6"); // half day: soft
        expect(ws.getCell(5, 4 + 5).value).toBe("WO");
        expect(fill(ws.getCell(5, 4 + 5))).toBe("FFFFF2CC"); // weekly off: soft yellow, only an absence is red
        expect(ws.getCell(5, 4 + 14).value).toBe("PH");

        // summary header after the 31 day columns
        const sum = 4 + 31;
        expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => ws.getCell(3, sum + i).value)).toEqual(
            ["HA", "PR", "AB", "PL", "UL", "Arrears Earned", "Arrears Used", "Arrears Left", "Leave Adjusted", "Leave Left", "WO", "PH", "TD"]);
    });

    it("shows a weekly off worked as an arrear (AR), not as a present day, and unpaid leave as UL", async () => {
        const reg = makeRegister();
        const cells: DayCell[] = reg.rows[0].cells.map((c, i) => i === 5 ? { code: "P", weeklyOffDay: true, arrearCredit: 1 } : i === 6 ? { code: "A", unpaidLeave: 1 } : c);
        const totals = summariseCells(cells, 0);
        const before = summariseCells(reg.rows[0].cells, 0);
        expect(totals.weeklyOffWorked).toBe(1);
        expect(totals.unpaid).toBe(1);
        expect(totals.pr).toBe(before.pr - 1);          // only the unpaid-leave day left the present count; the arrear day never joined it
        reg.rows = [{ ...reg.rows[0], cells, totals }];
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load((await renderRegisterWorkbook(reg)) as any);
        const ws = wb.worksheets[0];
        expect(ws.getCell(5, 4 + 5).value).toBe("AR");
        expect(fill(ws.getCell(5, 4 + 5))).toBe("FFE4DFEC");
        expect(ws.getCell(5, 4 + 6).value).toBe("UL");
        expect(fill(ws.getCell(5, 4 + 6))).not.toBe("FFFF0000");
    });

    it("single employee gets one row on one sheet", async () => {
        const reg = makeRegister();
        reg.rows = [reg.rows[0]];
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load((await renderRegisterWorkbook(reg)) as any);
        expect(wb.worksheets).toHaveLength(1);
        expect(wb.worksheets[0].getCell(5, 3).value).toBe("Pravin Guthe");
    });

    it("adds leave and arrears sheets, PL for paid leave, and notes where lost days were made good", async () => {
        const reg = makeRegister();
        const r = reg.rows[0] as any;
        // Day 3 absent (1 day) and day 4 half day (0.5 lost): 1 from arrears, 0.5 from leave.
        r.arrears = { opening: 1, earned: 0, manualCredit: 0, absences: 1.5, adjusted: 1, closing: 0 };
        r.leaveLedger = { opening: 5, generated: 1, taken: 0, adjusted: 0.5, closing: 5.5, used: 0.5, lop: 0 };
        r.cells = r.cells.map((c: DayCell, i: number) => (i === 9 ? { code: "LV" } : c));
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load((await renderRegisterWorkbook({ ...reg, rows: [r] })) as any);
        expect(wb.worksheets.map((w) => w.name)).toEqual(expect.arrayContaining(["LEAVE AUG 26", "ARREARS AUG 26"]));
        const ws = wb.worksheets[0];
        expect(ws.getCell(5, 4 + 9).value).toBe("PL");
        expect(String((ws.getCell(5, 4 + 2).note as any)?.texts?.[0]?.text ?? ws.getCell(5, 4 + 2).note)).toContain("arrears");
        expect(String((ws.getCell(5, 4 + 3).note as any)?.texts?.[0]?.text ?? ws.getCell(5, 4 + 3).note)).toContain("leave balance");
        const leave = wb.getWorksheet("LEAVE AUG 26")!;
        expect(leave.getCell(4, 9).value).toBe(5.5);
    });
});

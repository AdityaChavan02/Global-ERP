import crypto from "crypto";
import ExcelJS from "exceljs";
import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { loadPayPeriod, refreshStoredPayslip } from "./payslipRefresh.service";
import { buildMonthlyRegister } from "./attendanceRegister.service";
import { advanceAccount } from "./advanceAccount.service";
import { officeRules } from "./attendancePenalty.service";
import { NotificationService } from "./notification.service";
import { uniqueSheetName } from "./attendanceRegisterExcel";

/**
 * The salary ledger: for each month, what the payslip says is payable, what was actually paid, and why they differ.
 * Also the employee's preview of last month: from the 1st they can see how it was worked out, and until the 5th they
 * can raise a question on it (the payslip itself opens from the 6th).
 */
export const QUERY_LAST_DAY = 5;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthLabel = (m: number, y: number) => `${MONTHS[m - 1]} ${y}`;

const istNow = (now = new Date()) => new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
const previousMonth = (now = new Date()) => { const t = istNow(now); const d = new Date(t.getFullYear(), t.getMonth() - 1, 1); return { month: d.getMonth() + 1, year: d.getFullYear() }; };
const r2 = (n: number) => Math.round(n * 100) / 100;
const rs = (n: number) => `Rs ${Math.round(n).toLocaleString("en-IN")}`;

type Slip = { payableDays?: number; lopDays: number; otHours?: number | null; overtime?: number | null; advance?: number | null; emi?: number | null; netPayable: number };

/** What on the payslip itself moves the amount, in words. */
export function slipRemarks(p: Slip): string[] {
    const out: string[] = [];
    if (p.lopDays > 0) out.push(`${p.lopDays} day(s) without pay`);
    if ((p.otHours ?? 0) > 0) out.push(`OT ${r2(p.otHours!)} h = ${rs(p.overtime ?? 0)}`);
    if ((p.advance ?? 0) > 0) out.push(`Advance taken back ${rs(p.advance!)}`);
    if ((p.emi ?? 0) > 0) out.push(`EMI ${rs(p.emi!)}`);
    return out;
}

export interface LedgerRow {
    month: number; year: number; label: string;
    payable: number | null; paid: number | null; difference: number | null;
    reason: string; remarks: string[]; openQueries: number;
}

/** The months of the current financial year that are over (April onwards). */
export function financialYearMonths(now = new Date()): { month: number; year: number }[] {
    const last = previousMonth(now);
    const startYear = last.month >= 4 ? last.year : last.year - 1;
    const out: { month: number; year: number }[] = [];
    for (let d = new Date(startYear, 3, 1); d <= new Date(last.year, last.month - 1, 1); d.setMonth(d.getMonth() + 1)) out.push({ month: d.getMonth() + 1, year: d.getFullYear() });
    return out;
}

export async function ledgersFor(empNos: string[]): Promise<Map<string, LedgerRow[]>> {
    const months = financialYearMonths();
    const years = [...new Set(months.map((m) => m.year))];
    const [slips, entries, queries] = await Promise.all([
        prisma.payslip.findMany({ where: { empNo: { in: empNos }, payYear: { in: years } } }),
        prisma.$queryRaw<{ emp_no: string; pay_year: number; pay_month: number; paid: number | null; reason: string }[]>`
            select emp_no, pay_year, pay_month, paid, reason from hr_salary_ledger where emp_no = any(${empNos})`,
        prisma.$queryRaw<{ emp_no: string; pay_year: number; pay_month: number; n: number }[]>`
            select emp_no, pay_year, pay_month, count(*)::int as n from hr_salary_queries where status = 'OPEN' and emp_no = any(${empNos}) group by 1,2,3`,
    ]);
    const key = (e: string, y: number, m: number) => `${e}|${y}|${m}`;
    const slipBy = new Map(slips.map((s) => [key(s.empNo, s.payYear, s.payMonth), s]));
    const entryBy = new Map(entries.map((s) => [key(s.emp_no, s.pay_year, s.pay_month), s]));
    const queryBy = new Map(queries.map((s) => [key(s.emp_no, s.pay_year, s.pay_month), s.n]));
    return new Map(empNos.map((empNo) => [empNo, months.flatMap(({ month, year }) => {
        const k = key(empNo, year, month);
        const slip = slipBy.get(k), entry = entryBy.get(k);
        if (!slip && !entry) return [];
        const payable = slip ? r2(slip.netPayable) : null;
        const paid = entry?.paid ?? null;
        return [{
            month, year, label: monthLabel(month, year), payable, paid,
            difference: payable !== null && paid !== null ? r2(paid - payable) : null,
            reason: entry?.reason ?? "", remarks: slip ? slipRemarks(slip) : [], openQueries: queryBy.get(k) ?? 0,
        }];
    })]));
}

export async function saveEntry(empNo: string, year: number, month: number, paid: number | null, reason: string, by: string) {
    await prisma.$executeRaw`insert into hr_salary_ledger (emp_no, pay_year, pay_month, paid, reason, updated_by)
        values (${empNo}, ${year}::int, ${month}::int, ${paid}::float8, ${reason}, ${by})
        on conflict (emp_no, pay_year, pay_month) do update set paid = excluded.paid, reason = excluded.reason, updated_by = excluded.updated_by, updated_at = now()`;
}

/** One sheet for each person, with every month of the financial year so far. */
export async function ledgerWorkbook(): Promise<Buffer> {
    const months = financialYearMonths();
    const years = [...new Set(months.map((m) => m.year))];
    const paidFor = await prisma.payslip.findMany({ where: { payYear: { in: years } }, select: { empNo: true, employeeName: true }, distinct: ["empNo"], orderBy: { empNo: "asc" } });
    const ledgers = await ledgersFor(paidFor.map((p) => p.empNo));
    const wb = new ExcelJS.Workbook();
    for (const person of paidFor) {
        const rows = ledgers.get(person.empNo) ?? [];
        if (!rows.length) continue;
        const ws = wb.addWorksheet(uniqueSheetName(wb, `${person.empNo} ${person.employeeName}`), { views: [{ state: "frozen", ySplit: 3 }] });
        ws.columns = [{ width: 18 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 80 }];
        ws.addRow([`${person.employeeName} (${person.empNo}) - salary ledger`]).font = { bold: true, size: 13 };
        ws.addRow([]);
        const head = ws.addRow(["Month", "Payable", "Paid", "Difference", "Reason"]);
        head.font = { bold: true };
        head.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } }; });
        for (const r of rows) {
            const row = ws.addRow([r.label, r.payable, r.paid, r.difference, [r.reason, ...r.remarks].filter(Boolean).join("; ")]);
            row.getCell(5).alignment = { wrapText: true, vertical: "top" };
            for (const i of [2, 3, 4]) row.getCell(i).numFmt = "#,##0.00";
            if (r.payable !== null && r.paid !== null && r.payable !== r.paid) {
                const tint = (i: number, argb: string) => { row.getCell(i).fill = { type: "pattern", pattern: "solid", fgColor: { argb } }; };
                tint(r.paid > r.payable ? 3 : 2, "FFDCFCE7");
                tint(r.paid > r.payable ? 2 : 3, "FFFEE2E2");
            }
        }
    }
    if (!wb.worksheets.length) wb.addWorksheet("No salary yet");
    return Buffer.from(await wb.xlsx.writeBuffer());
}

/** The payslip of a month worked out now from attendance, without saving anything. */
async function workOut(empNo: string, month: number, year: number): Promise<any | null> {
    const period = await loadPayPeriod(month, year, [empNo]);
    if (!period) return null;
    const pfRows = await prisma.policyConfig.findMany({ where: { organizationId: DEFAULT_ORG_ID }, select: { key: true, value: true } });
    let fields: any = null;
    await refreshStoredPayslip(empNo, month, year, period, pfRows, { createIfMissing: true, dryRun: true, out: (f) => { fields = f; } });
    return fields;
}

const NOTE: Record<string, string> = { A: "Absent", HA: "Half day" };

/** Days that cost something or were marked late. */
async function dayRemarks(empNo: string, month: number, year: number): Promise<{ date: string; what: string }[]> {
    const [register, records] = await Promise.all([
        buildMonthlyRegister({ year, month, empnos: [empNo], today: new Date() }),
        prisma.attendanceRecord.findMany({ where: { employeeId: empNo, date: { gte: new Date(year, month - 1, 1), lte: new Date(year, month, 0, 23, 59, 59) } }, select: { date: true, isLate: true, penalty: true, punchIn: true } }),
    ]);
    const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const byDay = new Map(records.map((r) => [key(r.date), r]));
    const row = register.rows[0];
    if (!row) return [];
    return register.days.flatMap((d, i) => {
        const cell = row.cells[i], rec = byDay.get(d.key);
        const parts: string[] = [];
        if (NOTE[cell.code]) parts.push(cell.halfLeave ? "Half day leave" : NOTE[cell.code]);
        if (rec?.isLate && rec.punchIn) parts.push(`came late (${rec.punchIn.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" })})`);
        if (rec?.penalty === "HALF_DAY") parts.push("half day cut for lateness");
        if (rec?.penalty === "FULL_DAY") parts.push("full day cut for lateness");
        return parts.length ? [{ date: d.key, what: parts.join(", ") }] : [];
    });
}

/** The report for a month is ready from the night of the 30th (the last day in February). Before that it is last month's. */
export function reportMonth(now = new Date()): { month: number; year: number; running: boolean } {
    const t = istNow(now);
    const ready = Math.min(30, new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate());
    if (t.getDate() > ready || (t.getDate() === ready && t.getHours() >= 21)) return { month: t.getMonth() + 1, year: t.getFullYear(), running: true };
    return { ...previousMonth(now), running: false };
}

/** Tells everyone with a salary, once, that the month's report is ready. Runs with the frequent jobs. */
export async function announceReports(now = new Date()): Promise<void> {
    const { month, year, running } = reportMonth(now);
    if (!running || istNow(now).getHours() < 21) return;
    const since = new Date(year, month - 4, 1);
    const paid = await prisma.payslip.findMany({
        where: { OR: [0, 1, 2, 3].map((i) => { const d = new Date(since.getFullYear(), since.getMonth() + i, 1); return { payYear: d.getFullYear(), payMonth: d.getMonth() + 1 }; }) },
        select: { empNo: true }, distinct: ["empNo"],
    });
    // Contractors' employees have no pay screens, so no salary report for them.
    const own = await prisma.employee.findMany({ where: { EMPNO: { in: paid.map((p) => p.empNo) }, contractorId: null }, select: { EMPNO: true } });
    const users = await prisma.user.findMany({ where: { employee_id: { in: own.map((e) => e.EMPNO) } }, select: { employee_id: true } });
    for (const u of users) {
        await NotificationService.send({
            recipientEmployeeId: u.employee_id!, type: "salary_report_ready", title: `Your salary report for ${monthLabel(month, year)} is ready`,
            body: `Open it to see how the salary is worked out, day by day. Questions can be sent until the ${QUERY_LAST_DAY}th.`,
            relatedEntityType: "SalaryPreview", relatedEntityId: "me", dedupeKey: `salary-report:${year}-${month}:${u.employee_id}`,
        }).catch((e) => console.warn("[salary-report] notify:", e));
    }
}

export interface DayRow { date: string; in: string; out: string; punches: string; hours: number | null; status: string; why: string; cut: number }

const clock = (d: Date | null | undefined) => (d ? d.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" }) : "");
const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
const STATUS: Record<string, string> = { P: "Present", A: "Absent", HA: "Half day", WO: "Weekly off", PH: "Holiday" };

/** Every day of the month so far: the punches, what the day counted as, and why. */
async function dayTable(empNo: string, month: number, year: number): Promise<DayRow[]> {
    const from = new Date(year, month - 1, 1), to = new Date(year, month, 0, 23, 59, 59);
    const [register, records, punches, rules] = await Promise.all([
        buildMonthlyRegister({ year, month, empnos: [empNo], today: new Date() }),
        prisma.attendanceRecord.findMany({ where: { employeeId: empNo, date: { gte: from, lte: to } } }),
        prisma.biometricPunch.findMany({ where: { employeeId: empNo, punchAt: { gte: from, lte: to } }, select: { punchAt: true, deviceSerial: true }, orderBy: { punchAt: "asc" } }),
        officeRules(),
    ]);
    const key = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    const byDay = new Map(records.map((r) => [key(r.date), r]));
    const punchBy = new Map<string, string[]>();
    for (const p of punches) punchBy.set(key(p.punchAt), [...(punchBy.get(key(p.punchAt)) ?? []), `${clock(p.punchAt)} ${p.deviceSerial === "PHONE" ? "(phone)" : "(machine)"}`]);
    const row = register.rows[0];
    if (!row) return [];
    const today = key(new Date());
    return register.days.flatMap((d, i) => {
        if (d.key > today) return [];
        const cell = row.cells[i], rec = byDay.get(d.key);
        const code = String(cell.code || "");
        const hours = rec?.hoursWorked != null ? r2(rec.hoursWorked) : null;
        const worked = hours != null ? `${hours} h worked` : "";
        const late = rec?.isLate && rec.punchIn ? `Came in at ${clock(rec.punchIn)}; the day starts at ${hhmm(rules.officeStart)} with ${rules.grace} minutes allowed.` : "";
        const why: string[] = [];
        if (cell.halfLeave) why.push("Half day leave was applied for this day.");
        if (late) why.push(late);
        if (rec?.penalty === "HALF_DAY" || rec?.penalty === "FULL_DAY") {
            why.push(`${rec.penalty === "FULL_DAY" ? "A full" : "A half"} day is cut under the ${rec.isLate ? "late coming" : "short hours"} rule.`);
            if (rec.isShortHours && worked) why.push(`${worked}; a full day needs ${r2(rules.officeMinFull)} h.`);
        } else if (code === "HA" && !cell.halfLeave) why.push(worked ? `${worked}, less than a full day needs (${r2(rules.officeMinFull)} h).` : "Counted as half a day.");
        else if (late) why.push("No salary is cut for this.");
        if (code === "A") why.push(rec?.punchIn ? "The day was counted as absent." : "No punch was recorded and there is no approved leave.");
        if (rec?.punchIn && !rec.punchOut && d.key < today) why.push("No punch out was recorded.");
        return [{
            date: d.key, in: clock(rec?.punchIn), out: clock(rec?.punchOut), punches: (punchBy.get(d.key) ?? []).join(", "), hours,
            status: STATUS[code] ?? code, why: why.join(" "), cut: code === "A" ? 1 : code === "HA" ? 0.5 : 0,
        }];
    });
}

export async function previewFor(empNo: string) {
    const { month, year, running } = reportMonth();
    const [slip, days, advance, queries] = await Promise.all([
        workOut(empNo, month, year),
        dayTable(empNo, month, year),
        advanceAccount(empNo),
        prisma.$queryRaw<{ id: string; message: string; status: string; reply: string; created_at: Date }[]>`
            select id, message, status, reply, created_at from hr_salary_queries where emp_no = ${empNo} and pay_year = ${year}::int and pay_month = ${month}::int order by created_at`,
    ]);
    return {
        month, year, label: monthLabel(month, year), canRaise: running || istNow().getDate() <= QUERY_LAST_DAY, running, lastDay: QUERY_LAST_DAY,
        slip, remarks: slip ? slipRemarks(slip) : [], days, advanceLeft: advance.left,
        queries: queries.map((q) => ({ id: q.id, message: q.message, status: q.status, reply: q.reply, at: q.created_at.toISOString() })),
    };
}

/** This month so far, for the dashboard. */
export async function currentFor(empNo: string) {
    const t = istNow();
    const month = t.getMonth() + 1, year = t.getFullYear();
    const [period, days, advance] = await Promise.all([loadPayPeriod(month, year, [empNo]), dayRemarks(empNo, month, year), advanceAccount(empNo)]);
    return {
        label: monthLabel(month, year),
        otHours: period?.otEligibleByEmpNo[empNo] ? r2(period.otHoursByEmpNo[empNo] ?? 0) : null,
        advance: period?.advanceByEmpNo[empNo] ?? 0, advanceLeft: advance.left, emi: period?.emiByEmpNo?.[empNo] ?? 0,
        halfDays: days.filter((d) => /half day/i.test(d.what)).length, lates: days.filter((d) => d.what.includes("late")).length,
    };
}

export async function raiseQuery(empNo: string, message: string) {
    const { month, year } = reportMonth();
    const id = crypto.randomUUID();
    await prisma.$executeRaw`insert into hr_salary_queries (id, emp_no, pay_year, pay_month, message) values (${id}, ${empNo}, ${year}::int, ${month}::int, ${message})`;
    return { id, month, year };
}

export async function queriesFor(empNo: string) {
    return prisma.$queryRaw<{ id: string; pay_year: number; pay_month: number; message: string; status: string; reply: string; created_at: Date }[]>`
        select id, pay_year, pay_month, message, status, reply, created_at from hr_salary_queries where emp_no = ${empNo} order by created_at desc limit 30`;
}

export async function openQueries() {
    const rows = await prisma.$queryRaw<{ emp_no: string; n: number }[]>`select emp_no, count(*)::int as n from hr_salary_queries where status = 'OPEN' group by 1`;
    return Object.fromEntries(rows.map((r) => [r.emp_no, r.n]));
}

export async function resolveQuery(id: string, reply: string, by: string) {
    const rows = await prisma.$queryRaw<{ emp_no: string; pay_month: number; pay_year: number }[]>`
        update hr_salary_queries set status = 'RESOLVED', reply = ${reply}, resolved_by = ${by}, resolved_at = now() where id = ${id} and status = 'OPEN' returning emp_no, pay_month, pay_year`;
    return rows[0] ?? null;
}

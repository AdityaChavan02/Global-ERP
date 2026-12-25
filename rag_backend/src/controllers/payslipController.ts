import type { HrmsRequest } from "../middleware/rbac";
import { payslipOpen, PAYSLIP_HELD_MESSAGE, seesEarly } from "../utils/payslipRelease";
import { payrollLevelFor } from "../utils/areaAccess";
import { refreshOvertime } from "../services/biometricAttendance.service";
import { emiByEmpNo as emiByEmpNoFor } from "../services/emi.service";
import { statutoryOff as statutoryOffFor, list as exemptList, type ExemptionRules } from "../utils/payroll/statutoryExemption";
import { protect } from "../prisma/fieldCrypto";
import { payrollLedger } from "../services/payrollLedger.service";
import { PolicyConfigService, overtimeMinimumMinutes } from "../services/policyConfig.service";
import { getPayrollScope } from "../services/payslipMail.service";
import type { PayStructureMonthly } from "../utils/payroll/payslipCalculator";
import { Request, Response } from "express";
import { PrismaClient } from "@prisma/client";

import { buildMonthlyRegister } from "../services/attendanceRegister.service";

import { overtimeHoursForDay, countedOvertime } from "../utils/payrollRules";

const prisma = protect(new PrismaClient());

/**
 * The server is the only place a payslip's amounts are worked out. Whatever a screen posts is saved, then immediately
 * recalculated here from the salary structure, attendance and Policy Configuration, so a stale page or an altered
 * request can never put different money on a payslip.
 */
const periodCache = new Map<string, { t: number; period: any }>();
async function recalcOnServer(empNo: string, month: number, year: number): Promise<void> {
  try {
    const { loadPayPeriod, refreshStoredPayslip } = await import("../services/payslipRefresh.service");
    const key = `${month}-${year}`;
    let hit = periodCache.get(key);
    if (!hit || Date.now() - hit.t > 20_000) { hit = { t: Date.now(), period: await loadPayPeriod(month, year) }; periodCache.set(key, hit); }
    const period = hit.period;
    if (!period) return;
    const rows = await prisma.policyConfig.findMany({ select: { key: true, value: true } });
    await refreshStoredPayslip(empNo, month, year, period, rows);
  } catch (e) {
    console.error("[payslip] server recalculation failed:", e);
  }
}

/** Payslips come into being when payroll is confirmed. Before that a month has none, so nothing here may create one. */
const NOT_CONFIRMED = "Confirm payroll for this month first. Confirming creates the payslips.";
async function monthConfirmed(month: unknown, year: unknown): Promise<boolean> {
  return !!(await prisma.payrollConfirmation.findFirst({ where: { payMonth: Number(month), payYear: Number(year) }, select: { id: true } }));
}

// POST /api/payslips/generate - Generate & save a single payslip
export const generatePayslip = async (req: Request, res: Response) => {
  try {
    const data = req.body;
    const isContract = async (empNo: unknown) => { const e = await prisma.employee.findUnique({ where: { EMPNO: String(empNo) }, select: { contractorId: true, employmentType: true } }); return !!e && (!!e.contractorId || e.employmentType === "CONTRACTOR_LABOR"); };
    if (await isContract(data.empNo)) return res.status(400).json({ success: false, message: "Contract workers do not get payslips. Only their attendance sheet is kept." });
    // Validate required fields
    if (!data.empNo || !data.payMonth || !data.payYear) {
      return res.status(400).json({ success: false, message: "empNo, payMonth, and payYear are required" });
    }
    if (!(await monthConfirmed(data.payMonth, data.payYear))) return res.status(400).json({ success: false, message: NOT_CONFIRMED });

    // Upsert - create or update if same employee+month+year
    const payslip = await prisma.payslip.upsert({
      where: {
        empNo_payMonth_payYear: {
          empNo: data.empNo,
          payMonth: data.payMonth,
          payYear: data.payYear,
        },
      },
      update: {
        employeeName: data.employeeName,
        designation: data.designation || null,
        department: data.department || null,
        totalDays: data.totalDays,
        lopDays: data.lopDays || 0,
        paidDays: data.paidDays,
        annualCtc: data.annualCtc,
        basicSalary: data.basicSalary,
        hra: data.hra,
        conveyance: data.conveyance,
        medicalAllowance: data.medicalAllowance,
        flexiAllowance: data.flexiAllowance,
        grossEarnings: data.grossEarnings,
        overtime: data.overtime !== undefined ? Number(data.overtime) : 0,
        workedDays: data.workedDays !== undefined ? Number(data.workedDays) : 0,
        holidayDays: data.holidayDays !== undefined ? Number(data.holidayDays) : 0,
        weeklyOffDays: data.weeklyOffDays !== undefined ? Number(data.weeklyOffDays) : 0,
        clEarned: data.clEarned !== undefined ? Number(data.clEarned) : 0,
        arrearDays: data.arrearDays !== undefined ? Number(data.arrearDays) : 0,
        arrearAdjusted: data.arrearAdjusted !== undefined ? Number(data.arrearAdjusted) : 0,
        arrearBalance: data.arrearBalance !== undefined ? Number(data.arrearBalance) : 0,
        leaveAdjusted: data.leaveAdjusted !== undefined ? Number(data.leaveAdjusted) : 0,
        clTaken: data.clTaken !== undefined ? Number(data.clTaken) : 0,
        clBalance: data.clBalance !== undefined ? Number(data.clBalance) : 0,
        clAmount: data.clAmount !== undefined ? Number(data.clAmount) : 0,
        advance: data.advance !== undefined ? Number(data.advance) : 0,
        emi: data.emi !== undefined ? Number(data.emi) : 0,
        otHours: data.otHours !== undefined ? Number(data.otHours) : 0,
        hourlyRate: data.hourlyRate !== undefined ? Number(data.hourlyRate) : 0,
        epf: data.epf,
        pt: data.pt,
        esi: data.esi,
        tds: data.tds,
        totalDeductions: data.totalDeductions,
        employerEpf: data.employerEpf,
        employerEsi: data.employerEsi,
        netPayable: data.netPayable,
        generatedBy: data.generatedBy || null,
        generatedAt: new Date(),
      },
      create: {
        empNo: data.empNo,
        employeeName: data.employeeName,
        designation: data.designation || null,
        department: data.department || null,
        payMonth: data.payMonth,
        payYear: data.payYear,
        totalDays: data.totalDays,
        lopDays: data.lopDays || 0,
        paidDays: data.paidDays,
        annualCtc: data.annualCtc,
        basicSalary: data.basicSalary,
        hra: data.hra,
        conveyance: data.conveyance,
        medicalAllowance: data.medicalAllowance,
        flexiAllowance: data.flexiAllowance,
        grossEarnings: data.grossEarnings,
        overtime: data.overtime !== undefined ? Number(data.overtime) : 0,
        workedDays: data.workedDays !== undefined ? Number(data.workedDays) : 0,
        holidayDays: data.holidayDays !== undefined ? Number(data.holidayDays) : 0,
        weeklyOffDays: data.weeklyOffDays !== undefined ? Number(data.weeklyOffDays) : 0,
        clEarned: data.clEarned !== undefined ? Number(data.clEarned) : 0,
        arrearDays: data.arrearDays !== undefined ? Number(data.arrearDays) : 0,
        arrearAdjusted: data.arrearAdjusted !== undefined ? Number(data.arrearAdjusted) : 0,
        arrearBalance: data.arrearBalance !== undefined ? Number(data.arrearBalance) : 0,
        leaveAdjusted: data.leaveAdjusted !== undefined ? Number(data.leaveAdjusted) : 0,
        clTaken: data.clTaken !== undefined ? Number(data.clTaken) : 0,
        clBalance: data.clBalance !== undefined ? Number(data.clBalance) : 0,
        clAmount: data.clAmount !== undefined ? Number(data.clAmount) : 0,
        advance: data.advance !== undefined ? Number(data.advance) : 0,
        emi: data.emi !== undefined ? Number(data.emi) : 0,
        otHours: data.otHours !== undefined ? Number(data.otHours) : 0,
        hourlyRate: data.hourlyRate !== undefined ? Number(data.hourlyRate) : 0,
        epf: data.epf,
        pt: data.pt,
        esi: data.esi,
        tds: data.tds,
        totalDeductions: data.totalDeductions,
        employerEpf: data.employerEpf,
        employerEsi: data.employerEsi,
        netPayable: data.netPayable,
        generatedBy: data.generatedBy || null,
      },
    });
    
    // Payslips are emailed only when HR sends them (Salary and Payroll, "Email payslips"), never automatically.

    await recalcOnServer(String(data.empNo), Number(data.payMonth), Number(data.payYear));
    const saved = await prisma.payslip.findUnique({ where: { empNo_payMonth_payYear: { empNo: data.empNo, payMonth: data.payMonth, payYear: data.payYear } } });
    return res.json({ success: true, data: saved ?? payslip });
  } catch (error: any) {
    console.error("Failed to generate payslip:", error);
    return res.status(500).json({ success: false, message: error.message || "We couldn't generate payslip just now. Please try again." });
  }
};

// POST /api/payslips/generate-bulk - Generate multiple payslips at once
export const generateBulkPayslips = async (req: Request, res: Response) => {
  try {
    const { payslips } = req.body;
    if (!Array.isArray(payslips) || payslips.length === 0) {
      return res.status(400).json({ success: false, message: "payslips array is required" });
    }
    
    const results = [];
    const errors = [];
    
    for (const data of payslips) {
      try {
        const emp = await prisma.employee.findUnique({ where: { EMPNO: String(data.empNo) }, select: { contractorId: true, employmentType: true } });
        if (emp && (emp.contractorId || (emp.employmentType as string) === "CONTRACTOR_LABOR")) { errors.push({ empNo: data.empNo, error: "Contract workers do not get payslips" }); continue; }
        if (!(await monthConfirmed(data.payMonth, data.payYear))) { errors.push({ empNo: data.empNo, error: NOT_CONFIRMED }); continue; }
        const payslip = await prisma.payslip.upsert({
          where: {
            empNo_payMonth_payYear: {
              empNo: data.empNo,
              payMonth: data.payMonth,
              payYear: data.payYear,
            },
          },
          update: {
            employeeName: data.employeeName,
            designation: data.designation || null,
            department: data.department || null,
            totalDays: data.totalDays,
            lopDays: data.lopDays || 0,
            paidDays: data.paidDays,
            annualCtc: data.annualCtc,
            basicSalary: data.basicSalary,
            hra: data.hra,
            conveyance: data.conveyance,
            medicalAllowance: data.medicalAllowance,
            flexiAllowance: data.flexiAllowance,
            grossEarnings: data.grossEarnings,
            overtime: data.overtime !== undefined ? Number(data.overtime) : 0,
            workedDays: data.workedDays !== undefined ? Number(data.workedDays) : 0,
            holidayDays: data.holidayDays !== undefined ? Number(data.holidayDays) : 0,
            weeklyOffDays: data.weeklyOffDays !== undefined ? Number(data.weeklyOffDays) : 0,
            clEarned: data.clEarned !== undefined ? Number(data.clEarned) : 0,
            arrearDays: data.arrearDays !== undefined ? Number(data.arrearDays) : 0,
            arrearAdjusted: data.arrearAdjusted !== undefined ? Number(data.arrearAdjusted) : 0,
            arrearBalance: data.arrearBalance !== undefined ? Number(data.arrearBalance) : 0,
            leaveAdjusted: data.leaveAdjusted !== undefined ? Number(data.leaveAdjusted) : 0,
            clTaken: data.clTaken !== undefined ? Number(data.clTaken) : 0,
            clBalance: data.clBalance !== undefined ? Number(data.clBalance) : 0,
            clAmount: data.clAmount !== undefined ? Number(data.clAmount) : 0,
            advance: data.advance !== undefined ? Number(data.advance) : 0,
            emi: data.emi !== undefined ? Number(data.emi) : 0,
            otHours: data.otHours !== undefined ? Number(data.otHours) : 0,
            hourlyRate: data.hourlyRate !== undefined ? Number(data.hourlyRate) : 0,
            epf: data.epf,
            pt: data.pt,
            esi: data.esi,
            tds: data.tds,
            totalDeductions: data.totalDeductions,
            employerEpf: data.employerEpf,
            employerEsi: data.employerEsi,
            netPayable: data.netPayable,
            generatedBy: data.generatedBy || null,
            generatedAt: new Date(),
          },
          create: {
            empNo: data.empNo,
            employeeName: data.employeeName,
            designation: data.designation || null,
            department: data.department || null,
            payMonth: data.payMonth,
            payYear: data.payYear,
            totalDays: data.totalDays,
            lopDays: data.lopDays || 0,
            paidDays: data.paidDays,
            annualCtc: data.annualCtc,
            basicSalary: data.basicSalary,
            hra: data.hra,
            conveyance: data.conveyance,
            medicalAllowance: data.medicalAllowance,
            flexiAllowance: data.flexiAllowance,
            grossEarnings: data.grossEarnings,
            overtime: data.overtime !== undefined ? Number(data.overtime) : 0,
            workedDays: data.workedDays !== undefined ? Number(data.workedDays) : 0,
            holidayDays: data.holidayDays !== undefined ? Number(data.holidayDays) : 0,
            weeklyOffDays: data.weeklyOffDays !== undefined ? Number(data.weeklyOffDays) : 0,
            clEarned: data.clEarned !== undefined ? Number(data.clEarned) : 0,
            arrearDays: data.arrearDays !== undefined ? Number(data.arrearDays) : 0,
            arrearAdjusted: data.arrearAdjusted !== undefined ? Number(data.arrearAdjusted) : 0,
            arrearBalance: data.arrearBalance !== undefined ? Number(data.arrearBalance) : 0,
            leaveAdjusted: data.leaveAdjusted !== undefined ? Number(data.leaveAdjusted) : 0,
            clTaken: data.clTaken !== undefined ? Number(data.clTaken) : 0,
            clBalance: data.clBalance !== undefined ? Number(data.clBalance) : 0,
            clAmount: data.clAmount !== undefined ? Number(data.clAmount) : 0,
            advance: data.advance !== undefined ? Number(data.advance) : 0,
            emi: data.emi !== undefined ? Number(data.emi) : 0,
            otHours: data.otHours !== undefined ? Number(data.otHours) : 0,
            hourlyRate: data.hourlyRate !== undefined ? Number(data.hourlyRate) : 0,
            epf: data.epf,
            pt: data.pt,
            esi: data.esi,
            tds: data.tds,
            totalDeductions: data.totalDeductions,
            employerEpf: data.employerEpf,
            employerEsi: data.employerEsi,
            netPayable: data.netPayable,
            generatedBy: data.generatedBy || null,
          },
        });
        await recalcOnServer(String(data.empNo), Number(data.payMonth), Number(data.payYear));
        results.push((await prisma.payslip.findUnique({ where: { empNo_payMonth_payYear: { empNo: data.empNo, payMonth: data.payMonth, payYear: data.payYear } } })) ?? payslip);


      } catch (err: any) {
        errors.push({ empNo: data.empNo, error: err.message });
      }
    }
    
    return res.json({ success: true, data: results, errors, generated: results.length, failed: errors.length });
  } catch (error: any) {
    console.error("Failed to generate bulk payslips:", error);
    return res.status(500).json({ success: false, message: error.message || "Failed to generate bulk payslips" });
  }
};

// GET /api/payslips?month=8&year=2026 - Fetch payslips by month/year
export const getPayslipsByMonth = async (req: Request, res: Response) => {
  try {
    const month = parseInt(String(req.query.month));
    const year = parseInt(String(req.query.year));
    
    if (isNaN(month) || isNaN(year)) {
      return res.status(400).json({ success: false, message: "month and year query params are required" });
    }
    
    const payslips = await prisma.payslip.findMany({
      where: { payMonth: month, payYear: year },
      orderBy: { employeeName: "asc" },
    });
    
    return res.json({ success: true, data: payslips });
  } catch (error: any) {
    console.error("Failed to fetch payslips:", error);
    return res.status(500).json({ success: false, message: error.message || "We couldn't load payslips just now. Please try again in a moment." });
  }
};

// GET /api/payslips/:empNo - Fetch all payslips for a specific employee
export const getPayslipsByEmployee = async (req: Request, res: Response) => {
  try {
    const empNo = String(req.params.empNo);
    const payslips = await prisma.payslip.findMany({
      where: { empNo },
      orderBy: [{ payYear: "desc" }, { payMonth: "desc" }],
    });
    // Everyone but payroll sees a month only once it is over and the 3rd of the next month has passed.
    return res.json({ success: true, data: (await seesEarly(req as HrmsRequest, empNo)) ? payslips : (await Promise.all(payslips.map(async (p) => ((await payslipOpen(p.payMonth, p.payYear)) ? [p] : [])))).flat() });
  } catch (error: any) {
    console.error("Failed to fetch employee payslips:", error);
    return res.status(500).json({ success: false, message: error.message || "We couldn't load employee payslips just now. Please try again in a moment." });
  }
};

// GET /api/payslip/:empNo/:month/:year - Fetch specific payslip
export const getPayslip = async (req: Request, res: Response) => {
  try {
    const empNo = String(req.params.empNo);
    const month = parseInt(String(req.params.month));
    const year = parseInt(String(req.params.year));
    
    const payslip = await prisma.payslip.findUnique({
      where: {
        empNo_payMonth_payYear: { empNo, payMonth: month, payYear: year },
      },
    });
    
    if (!payslip) {
      return res.status(404).json({ success: false, message: "We couldn't find payslip. It may have been moved or removed." });
    }
    if (!(await payslipOpen(month, year)) && !(await seesEarly(req as HrmsRequest, empNo))) {
      return res.status(403).json({ success: false, message: PAYSLIP_HELD_MESSAGE });
    }
    
    return res.json({ success: true, data: payslip });
  } catch (error: any) {
    console.error("Failed to fetch payslip:", error);
    return res.status(500).json({ success: false, message: error.message || "We couldn't load payslip just now. Please try again in a moment." });
  }
};

// GET /api/payslips/current-period (F1) - the config the payroll screen
// reads instead of asking HR to type month/year/working-days: the current
// calendar month/year, the real day count for that month (Feb 28/29,
// else 30/31 - no hardcoded "26 standard days"), and a per-employee LOP
// default derived from that employee's own attendance this month.
export const getCurrentPayPeriod = async (req: Request, res: Response) => {
  try {
    const now = new Date();
    const month = req.query.month ? parseInt(String(req.query.month)) : (now.getMonth() + 1);
    const year = req.query.year ? parseInt(String(req.query.year)) : now.getFullYear();
    const totalDays = new Date(year, month, 0).getDate();
    const monthStart = new Date(year, month - 1, 1);
    const monthEnd = new Date(year, month, 0, 23, 59, 59, 999);

// A refresh for a few people builds only their part of the period, not the whole company's.
    const onlyEmpNos = req.query.empnos ? String(req.query.empnos).split(",").map((s) => s.trim()).filter(Boolean) : null;
    const activeEmployees = await prisma.employee.findMany({
      where: {
        ...(onlyEmpNos ? { EMPNO: { in: onlyEmpNos } } : {}),
        OR: [
          { status: "ACTIVE" },
          { exitDate: { gte: monthStart } },
          { deletedAt: { gte: monthStart } }
        ]
      },
      select: {
        EMPNO: true, exitDate: true, dateOfJoining: true, employeeClass: true, contractorId: true, employmentType: true, designation: true,
        overtimeEligible: true, overtimeThresholdHours: true, shiftPattern: true, hourlyRate: true,
      },
    });
    const empnos = activeEmployees.map((e) => e.EMPNO);

    // Day-by-day picture of the month (present / absent / half / weekly off / holiday / leave),
    // the same one the attendance export uses, so payslip days always agree with it.
    // The slow parts run side by side: the month's register, the leave and arrears ledger, and overtime.
    const [register, ledger] = await Promise.all([
      buildMonthlyRegister({ year, month, empnos, today: now }),
      payrollLedger(empnos, year, month, now),
      refreshOvertime(empnos, monthStart, monthEnd),
    ]);
    const registerByEmp = new Map(register.rows.map((r) => [r.empNo, r]));
    const clBalances = await prisma.leaveBalance.findMany({
      where: { employeeId: { in: empnos }, leaveType: "CL" },
      select: { employeeId: true, accrued: true, used: true, carriedForward: true },
    });
    const clByEmp = new Map(clBalances.map((b) => [b.employeeId, b]));
    const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const dayBreakdownByEmpNo: Record<string, { worked: number; holiday: number; weeklyOff: number; leave: number; absent: number; notEmployed: number; arrearsEarned: number; arrearsAdjusted: number; arrearsBalance: number; leaveAdjusted: number }> = {};
    const leaveByEmpNo: Record<string, { earned: number; takenThisMonth: number; takenTotal: number; balance: number }> = {};
    const otEligibleByEmpNo: Record<string, boolean> = {};
    const hourlyRateByEmpNo: Record<string, number> = {};

    const records = await prisma.attendanceRecord.findMany({
      where: { employeeId: { in: empnos }, date: { gte: monthStart, lte: monthEnd } },
      select: {
        employeeId: true,
        punchIn: true,
        punchOut: true,
        hoursWorked: true,
        overtimeHours: true,
        penalty: true,
        isLate: true,
      },
    });

// Hours of a double (day plus night) shift that are normal pay; the rest is overtime. From Policy Configuration.
    const doubleShiftHours = Number(await PolicyConfigService.get<number>("payroll.double_shift.regular_hours")) || 8;
    const otMinimum = await overtimeMinimumMinutes();
    const lopByEmpNo: Record<string, number> = {};
    const otHoursByEmpNo: Record<string, number> = {};
    const advanceByEmpNo: Record<string, number> = {};

    const recordsByEmp: Record<string, typeof records> = {};
    for (const r of records) {
      if (!recordsByEmp[r.employeeId]) recordsByEmp[r.employeeId] = [];
      recordsByEmp[r.employeeId].push(r);
    }


    for (const emp of activeEmployees) {
      const empRecords = recordsByEmp[emp.EMPNO] || [];

      // Overtime only for employees flagged for it, past their own daily threshold
      // (recomputed from hours worked so older records with a different rule are corrected).
      // Only the time after working hours counts: saved days are worked out again under that rule first.
      let totalOT = 0;
      for (const r of empRecords) {
        totalOT += emp.shiftPattern === "DOUBLE"
          ? overtimeHoursForDay({ minimumMinutes: otMinimum, eligible: true, thresholdHours: emp.overtimeThresholdHours ?? doubleShiftHours, hoursWorked: r.hoursWorked })
          : emp.overtimeEligible ? countedOvertime(r.overtimeHours ?? 0, otMinimum) : 0;
      }

      // Days are taken from the attendance register, the same source as the export, so the
      // payslip agrees with the sheet: absent days (A, and the absent half of HA, already
      // includes penalties) and days before joining / after leaving are loss-of-pay days.
      const reg = registerByEmp.get(emp.EMPNO);
      // Days lost: absent days, half days cut for lateness, and weekly offs / holidays lost to the
      // sandwich rule (absent the day before and after).
      const registerAbsent = (reg?.totals.ab ?? 0) + (reg?.totals.offLoss ?? 0);
      const joinKey = emp.dateOfJoining ? dayKey(new Date(emp.dateOfJoining)) : null;
      const exitKey = emp.exitDate ? dayKey(new Date(emp.exitDate)) : null;
      const notEmployed = register.days.filter((d) => (joinKey && d.key < joinKey) || (exitKey && d.key > exitKey)).length;
      // Lost days are made good in order: arrears first, then earned leave; only what is left is loss of pay.
      const pl = ledger.get(emp.EMPNO);
      const arr = pl?.arrears;
      const adjusted = arr?.adjusted ?? 0;
      const leaveAdjusted = pl?.leave.adjusted ?? 0;
      const uncoveredAbsence = pl ? pl.lop : Math.max(0, registerAbsent - adjusted);
      const totalLOP = Math.min(totalDays, uncoveredAbsence + notEmployed);
      if (totalLOP > 0) {
        lopByEmpNo[emp.EMPNO] = Math.round(totalLOP * 100) / 100;
      }

      if (totalOT > 0) {
        otHoursByEmpNo[emp.EMPNO] = Math.round(totalOT * 60) / 60; // whole minutes
      }
      otEligibleByEmpNo[emp.EMPNO] = emp.overtimeEligible || emp.shiftPattern === "DOUBLE";
      if (emp.hourlyRate && emp.hourlyRate > 0) hourlyRateByEmpNo[emp.EMPNO] = emp.hourlyRate;

      const weeklyOff = reg?.totals.wo ?? 0;
      const holiday = reg?.totals.ph ?? 0;
      const leaveTaken = reg?.totals.lv ?? 0;
      dayBreakdownByEmpNo[emp.EMPNO] = {
        // Days actually worked (weekly offs worked included: they are shown again as arrears).
        worked: (reg?.totals.pr ?? 0) + (reg?.totals.weeklyOffWorked ?? 0),
        holiday,
        weeklyOff,
        leave: leaveTaken,
        absent: Math.round(totalLOP * 100) / 100,
        notEmployed,
        arrearsEarned: arr?.earned ?? 0,
        arrearsAdjusted: adjusted,
        arrearsBalance: arr?.closing ?? 0,
        leaveAdjusted,
      };
      const bal = clByEmp.get(emp.EMPNO);
      const earned = (bal?.accrued ?? 0) + (bal?.carriedForward ?? 0);
      // With the ledger: earned = brought forward + generated this year, taken includes the days adjusted
      // against lost days, balance is what is left. Without it, the stored balance.
      leaveByEmpNo[emp.EMPNO] = pl
        ? {
            earned: pl.leaveEarnedToDate,
            // Leave actually taken. Days made good from the balance for a lost day are shown on their own ("Used against lost days"), not as leave taken.
            takenThisMonth: pl.leave.taken,
            takenTotal: Math.round((bal?.used ?? 0) * 100) / 100,
            balance: pl.leave.closing,
          }
        : {
            earned: Math.round(earned * 100) / 100,
            takenThisMonth: leaveTaken,
            takenTotal: Math.round((bal?.used ?? 0) * 100) / 100,
            balance: Math.round((earned - (bal?.used ?? 0)) * 100) / 100,
          };

    }

    // Suggested worked days for mid-month joins or exits
    const suggestedWorkedDays: Record<string, number> = {};
    for (const e of activeEmployees) {
      if (e.exitDate && e.exitDate >= monthStart && e.exitDate <= monthEnd) {
        suggestedWorkedDays[e.EMPNO] = Math.min(totalDays, e.exitDate.getDate());
      }
    }

    // Advances entered on the Advances page for this month take precedence.
    const monthKey = `${year}-${String(month).padStart(2, "0")}`;
    const advanceRows = await prisma.salaryAdvanceDeduction.findMany({
      where: { month: monthKey, employeeId: { in: empnos }, deductFromPayslip: true },
      select: { employeeId: true, deductAmount: true },
    });
    for (const row of advanceRows) advanceByEmpNo[row.employeeId] = row.deductAmount;
    // Bank EMIs the company pays and takes back from salary (only when Advance and EMI is switched on).
    const emiByEmpNo = await emiByEmpNoFor(empnos, monthKey);
    const exemptRules = await exemptionRules();
    const statutoryOffByEmpNo: Record<string, { pf: boolean; pt: boolean; esi: boolean }> = {};
    for (const e of activeEmployees) {
      const off = statutoryOffFor(e as any, month, year, exemptRules);
      if (off.pf || off.pt || off.esi) statutoryOffByEmpNo[e.EMPNO] = off;
    }

    // Salary structure per employee, monthly: the company's own pay components.
    const structures = await prisma.salaryStructure.findMany({
      where: { employeeId: { in: empnos }, effectiveTo: null },
      orderBy: { effectiveFrom: "desc" },
    });
    const structureByEmpNo: Record<string, PayStructureMonthly> = {};
    for (const s of structures) {
      if (structureByEmpNo[s.employeeId]) continue;
      structureByEmpNo[s.employeeId] = {
        basic: s.basicAnnual / 12,
        hra: s.hraAnnual / 12,
        conveyance: s.conveyanceAnnual / 12,
        medical: s.medicalAnnual / 12,
        flexi: s.flexiAnnual / 12,
        gross: s.grossAnnual / 12,
        pt: s.ptAnnual / 12,
        pfEnabled: s.pfEmployeeAnnual > 0,
        esiEmployee: s.esiEmployeeAnnual / 12,
        esiEmployer: s.esiEmployerAnnual / 12,
      };
    }

    const pol = await PolicyConfigService.getMany([
      "payroll.pf.enabled", "statutory.esi.enabled", "statutory.esi_wage_ceiling_monthly", "payroll.pt.enabled",
      "payroll.pt.monthly_amount", "payroll.pt.february_amount", "payroll.overtime.enabled", "payroll.overtime_hours_per_day_divisor",
      "ctc.esi_employee_percent_of_gross", "ctc.esi_employer_percent_of_gross",
    ]);
    const payPolicy = {
      pfEnabled: pol["payroll.pf.enabled"] !== false,
      esiEnabled: pol["statutory.esi.enabled"] !== false,
      esiCeiling: Number(pol["statutory.esi_wage_ceiling_monthly"]),
      ptEnabled: pol["payroll.pt.enabled"] !== false,
      ptMonthly: Number(pol["payroll.pt.monthly_amount"]),
      ptFebruary: Number(pol["payroll.pt.february_amount"]),
      overtimeEnabled: pol["payroll.overtime.enabled"] !== false,
      overtimeHoursPerDay: Number(pol["payroll.overtime_hours_per_day_divisor"]) || 8,
    };
    const esiRates = {
      employee: Number(pol["ctc.esi_employee_percent_of_gross"]),
      employer: Number(pol["ctc.esi_employer_percent_of_gross"]),
    };

    return res.status(200).json({
      success: true,
      month,
      year,
      totalDays,
      payPolicy,
      esiRates,
      hourlyRateByEmpNo,
      scopeDepartments: await getPayrollScope(),
      lopByEmpNo,
      otHoursByEmpNo,
      otEligibleByEmpNo,
      advanceByEmpNo,
      emiByEmpNo,
      statutoryOffByEmpNo,
      structureByEmpNo,
      suggestedWorkedDays,
      dayBreakdownByEmpNo,
      leaveByEmpNo,
    });
  } catch (error: any) {
    console.error("Failed to compute current pay period:", error);
    return res.status(500).json({ success: false, message: error.message || "We couldn't compute current pay period." });
  }
};

// DELETE /api/payslip/:empNo/:month/:year - Delete specific payslip
export const deletePayslip = async (req: Request, res: Response) => {
  try {
    const empNo = String(req.params.empNo);
    const month = parseInt(String(req.params.month));
    const year = parseInt(String(req.params.year));
    
    await prisma.payslip.delete({
      where: {
        empNo_payMonth_payYear: { empNo, payMonth: month, payYear: year },
      },
    });
    
    return res.json({ success: true, message: "Payslip removed." });
  } catch (error: any) {
    console.error("Failed to delete payslip:", error);
    return res.status(500).json({ success: false, message: error.message || "We couldn't remove payslip just now. Please try again." });
  }
};

/** After finance switches overtime for someone: this month's saved payslip is worked out again, unless payroll is confirmed. */
export async function recalcAfterOvertimeChange(empNo: string, month: number, year: number): Promise<void> {
  periodCache.clear();
  const confirmed = await prisma.payrollConfirmation.findFirst({ where: { payMonth: month, payYear: year } });
  if (!confirmed) await recalcOnServer(empNo, month, year);
}

async function exemptionRules(): Promise<ExemptionRules> {
  const g = <T,>(k: string) => PolicyConfigService.get<T>(k);
  const [traineeOn, tPf, tPt, contractOn, cPf, cPt, people, pfPeople] = await Promise.all([
    g<boolean>("statutory.trainee.exempt.enabled"), g<number>("statutory.trainee.pf_after_months"), g<number>("statutory.trainee.pt_esi_after_months"),
    g<boolean>("statutory.contract.exempt.enabled"), g<number>("statutory.contract.pf_after_months"), g<number>("statutory.contract.pt_esi_after_months"),
    g<string>("statutory.exempt.people"), g<string>("statutory.pf.always_people"),
  ]);
  return {
    traineeOn: traineeOn !== false, traineePfMonths: Number(tPf ?? 12), traineePtEsiMonths: Number(tPt ?? 12),
    contractOn: contractOn === true, contractPfMonths: Number(cPf ?? 12), contractPtEsiMonths: Number(cPt ?? 12),
    exemptPeople: exemptList(people), pfPeople: exemptList(pfPeople),
  };
}

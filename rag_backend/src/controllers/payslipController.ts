import { Request, Response } from "express";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// POST /api/payslips/generate - Generate & save a single payslip
export const generatePayslip = async (req: Request, res: Response) => {
  try {
    const data = req.body;
    // Validate required fields
    if (!data.empNo || !data.payMonth || !data.payYear) {
      return res.status(400).json({ success: false, message: "empNo, payMonth, and payYear are required" });
    }
    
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
    
    // Auto-email payslip
    try {
      const empInfo = await prisma.employee.findUnique({
        where: { EMPNO: data.empNo },
        select: { presentEmail: true, name: true }
      });
      
      if (empInfo && empInfo.presentEmail) {
        import("../services/payslipEmailService").then(({ sendPayslipEmail }) => {
          sendPayslipEmail(
            empInfo.presentEmail!,
            empInfo.name,
            data.empNo,
            data.payMonth,
            data.payYear,
            payslip
          );
        });
      }
    } catch (emailErr) {
      console.error("Error queueing single payslip email:", emailErr);
    }

    return res.json({ success: true, data: payslip });
  } catch (error: any) {
    console.error("Failed to generate payslip:", error);
    return res.status(500).json({ success: false, message: error.message || "Failed to generate payslip" });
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
        results.push(payslip);

        // Auto-email payslip
        prisma.employee.findUnique({
          where: { EMPNO: data.empNo },
          select: { presentEmail: true, name: true }
        }).then((empInfo) => {
          if (empInfo && empInfo.presentEmail) {
            import("../services/payslipEmailService").then(({ sendPayslipEmail }) => {
              sendPayslipEmail(
                empInfo.presentEmail!,
                empInfo.name,
                data.empNo,
                data.payMonth,
                data.payYear,
                payslip
              );
            });
          }
        }).catch(err => console.error("Error queueing payslip email in bulk:", err));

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
    return res.status(500).json({ success: false, message: error.message || "Failed to fetch payslips" });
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
    
    return res.json({ success: true, data: payslips });
  } catch (error: any) {
    console.error("Failed to fetch employee payslips:", error);
    return res.status(500).json({ success: false, message: error.message || "Failed to fetch employee payslips" });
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
      return res.status(404).json({ success: false, message: "Payslip not found" });
    }
    
    return res.json({ success: true, data: payslip });
  } catch (error: any) {
    console.error("Failed to fetch payslip:", error);
    return res.status(500).json({ success: false, message: error.message || "Failed to fetch payslip" });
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
    const month = now.getMonth() + 1;
    const year = now.getFullYear();
    const totalDays = new Date(year, month, 0).getDate();

    const activeEmployees = await prisma.employee.findMany({
      where: { status: "ACTIVE" },
      select: { EMPNO: true },
    });
    const empnos = activeEmployees.map((e) => e.EMPNO);

    const monthStart = new Date(year, month - 1, 1);
    const monthEnd = new Date(year, month, 0, 23, 59, 59, 999);
    const records = await prisma.attendanceRecord.findMany({
      where: { employeeId: { in: empnos }, date: { gte: monthStart, lte: monthEnd } },
      select: { employeeId: true, penalty: true },
    });

    // Senior management (and anyone else who never punches in/out) simply
    // has no rows here, so they are absent from lopByEmpNo entirely - the
    // screen defaults their LOP to 0 and leaves it manual, per spec,
    // without needing a role-based special case.
    const lopByEmpNo: Record<string, number> = {};
    for (const r of records) {
      const weight = r.penalty === "FULL_DAY" ? 1 : r.penalty === "HALF_DAY" ? 0.5 : 0;
      if (weight > 0) {
        lopByEmpNo[r.employeeId] = (lopByEmpNo[r.employeeId] ?? 0) + weight;
      }
    }

    return res.status(200).json({ success: true, month, year, totalDays, lopByEmpNo });
  } catch (error: any) {
    console.error("Failed to compute current pay period:", error);
    return res.status(500).json({ success: false, message: error.message || "Failed to compute current pay period" });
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
    
    return res.json({ success: true, message: "Payslip deleted successfully" });
  } catch (error: any) {
    console.error("Failed to delete payslip:", error);
    return res.status(500).json({ success: false, message: error.message || "Failed to delete payslip" });
  }
};

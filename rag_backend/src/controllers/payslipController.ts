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

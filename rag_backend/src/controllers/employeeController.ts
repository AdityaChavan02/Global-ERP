import { Request, Response } from "express";
import { Prisma } from "@prisma/client";
import prisma from "../prisma/client";
import { AuditService } from "../services/audit.service";
import { AuthRequest } from "../middleware/authMiddleware";

// ─── Onboarding Submissions ──────────────────────────────────────────────────

// Candidate submits the onboarding form (without EMPNO)
export const submitOnboarding = async (req: Request, res: Response) => {
  try {
    const { name, email, department, formData } = req.body;

    if (!name || !email || !formData) {
      return res.status(400).json({ message: "Name, email, and formData are required." });
    }

    // Check if a pending submission already exists for this email
    const existing = await prisma.onboardingSubmission.findFirst({
      where: {
        email,
        status: "Pending",
      },
    });

    let submission;
    if (existing) {
      // Update existing draft
      submission = await prisma.onboardingSubmission.update({
        where: { id: existing.id },
        data: {
          name,
          department,
          formData: formData as any,
        },
      });
    } else {
      // Create new submission
      submission = await prisma.onboardingSubmission.create({
        data: {
          name,
          email,
          department,
          formData: formData as any,
          status: "Pending",
        },
      });
    }

    return res.status(200).json({
      message: "Onboarding form submitted successfully!",
      submission,
    });
  } catch (error) {
    console.error("Submit onboarding error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// Admin lists all onboarding submissions
export const getOnboardingSubmissions = async (req: Request, res: Response) => {
  try {
    const submissions = await prisma.onboardingSubmission.findMany({
      orderBy: { submittedAt: "desc" },
    });
    return res.status(200).json(submissions);
  } catch (error) {
    console.error("Get onboarding submissions error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// Admin gets a single onboarding submission by ID
export const getOnboardingSubmissionById = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const submission = await prisma.onboardingSubmission.findUnique({
      where: { id: id as string },
    });

    if (!submission) {
      return res.status(404).json({ message: "Submission not found" });
    }

    return res.status(200).json(submission);
  } catch (error) {
    console.error("Get onboarding submission by ID error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// ─── Master Employee Data ─────────────────────────────────────────────────────

// Admin reviews, provides EMPNO, and promotes candidate to Master Employee table
export const approveOnboarding = async (req: AuthRequest, res: Response) => {
  try {
    const { submissionId, EMPNO } = req.body;

    if (!submissionId || !EMPNO) {
      return res.status(400).json({ message: "submissionId and EMPNO are required." });
    }

    // Check if the EMPNO is already in use
    const existingEmployee = await prisma.employee.findUnique({
      where: { EMPNO },
    });

    if (existingEmployee) {
      return res.status(400).json({ message: `Employee with EMPNO '${EMPNO}' already exists.` });
    }

    // Find the onboarding submission
    const submission = await prisma.onboardingSubmission.findUnique({
      where: { id: submissionId },
    });

    if (!submission) {
      return res.status(404).json({ message: "Onboarding submission not found." });
    }

    const form = submission.formData as any;

    // Create the master employee record mapping all onboarding fields
    const newEmployee = await prisma.employee.create({
      data: {
        EMPNO,
        candidateId: submissionId,
        name: form.name || submission.name,
        nationality: form.nationality || "",
        reportingManager: form.reportingManager || "",
        department: form.department || submission.department || "",
        dateOfBirth: form.dateOfBirth || "",
        grade: form.grade || "",
        maritalStatus: form.maritalStatus || "",
        designation: form.designation || "",
        panNo: form.panNo || "",
        bloodGroup: form.bloodGroup || "",
        aadhaar: form.aadhaar || "",
        weddingAnniversary: form.weddingAnniversary || "",
        presentAddress: form.presentAddress || "",
        presentTelephone: form.presentTelephone || "",
        presentMobile: form.presentMobile || "",
        presentEmail: form.presentEmail || submission.email,
        permanentAddress: form.permanentAddress || "",
        permanentTelephone: form.permanentTelephone || "",
        permanentMobile: form.permanentMobile || "",
        permanentEmail: form.permanentEmail || "",
        emergencyContactPerson: form.emergencyContactPerson || "",
        emergencyMobile: form.emergencyMobile || "",
        emergencyAddress: form.emergencyAddress || "",

        // JSON Arrays
        family: form.family || [],
        education: form.education || [],
        training: form.training || [],
        employment: form.employment || [],
        languages: form.languages || [],
        references: form.references || [],
        documents: form.documents || null,

        // Additional fields
        computerProficiency: form.computerProficiency || "",
        specialTraining: form.specialTraining || "",
        thesisProject: form.thesisProject || "",
        otherInfo: form.otherInfo || "",
        passportNo: form.passportNo || "",
        passportIssueDate: form.passportIssueDate || "",
        passportExpiry: form.passportExpiry || "",
        passportIssuedAt: form.passportIssuedAt || "",
        licenseNo: form.licenseNo || "",
        licenseIssueDate: form.licenseIssueDate || "",
        licenseExpiry: form.licenseExpiry || "",
        licenseIssuedAt: form.licenseIssuedAt || "",
        hobbies: form.hobbies || "",
        crimeConvicted: form.crimeConvicted || "",
        crimeDetails: form.crimeDetails || "",
        majorIllness: form.majorIllness || "",
        illnessDetails: form.illnessDetails || "",
        appliedBefore: form.appliedBefore || "",
        appliedForPosition: form.appliedForPosition || "",
        place: form.place || "",
        date: form.date || "",
        photoDataUrl: form.photoDataUrl || "",
        ctcPA: form.ctcPA || form.annualCTC || form.ctc || "",
        ctcBreakdown: form.ctcBreakdown || null,
        createdBy: req.user?.email || "Admin",
      },
    });

    // Update status of the onboarding submission to Approved
    await prisma.onboardingSubmission.update({
      where: { id: submissionId },
      data: { status: "Approved" },
    });

    await AuditService.logAction({
      userId: req.user?.id,
      action: "Approved Employee Onboarding",
      moduleName: "EmployeeMaster",
      recordId: EMPNO,
      newValue: newEmployee,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    return res.status(200).json({
      message: `Candidate approved successfully. Employee created with EMPNO '${EMPNO}'.`,
      employee: newEmployee,
    });
  } catch (error) {
    console.error("Approve onboarding error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// Admin gets all master employee records
export const getEmployees = async (req: Request, res: Response) => {
  try {
    const { search, limit, offset } = req.query as { search?: string; limit?: string; offset?: string };

    const take = Math.max(1, Math.min(100, parseInt(limit || "20", 10)));
    const skip = Math.max(0, parseInt(offset || "0", 10));

    const where = search
      ? {
        OR: [
          { EMPNO: { contains: search, mode: 'insensitive' as any } },
          { name: { contains: search, mode: 'insensitive' as any } },
          { presentEmail: { contains: search, mode: 'insensitive' as any } },
          { candidateId: { contains: search, mode: 'insensitive' as any } },
        ],
      }
      : undefined;

    const [total, employees] = await Promise.all([
      prisma.employee.count({ where }),
      prisma.employee.findMany({ where, orderBy: { EMPNO: "asc" }, skip, take }),
    ]);

    return res.status(200).json({ success: true, data: employees, total });
  } catch (error) {
    console.error("Get employees error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// Fetch a single master employee record by EMPNO
export const getEmployeeByEmpNo = async (req: Request, res: Response) => {
  try {
    const { empNo } = req.params;
    const employee = await prisma.employee.findUnique({
      where: { EMPNO: empNo as string },
    });

    if (!employee) {
      return res.status(404).json({ message: "Employee not found." });
    }

    return res.status(200).json(employee);
  } catch (error) {
    console.error("Get employee by EMPNO error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// Update an employee record by EMPNO
export const updateEmployee = async (req: AuthRequest, res: Response) => {
  try {
    const { empNo } = req.params;
    const updateData = req.body;

    const existing = await prisma.employee.findUnique({
      where: { EMPNO: empNo as string },
    });

    if (!existing) {
      return res.status(404).json({ message: "Employee not found." });
    }

    // Do not allow changing the EMPNO primary key directly
    delete updateData.EMPNO;
    
    updateData.updatedBy = req.user?.email || "Admin";

    const updatedEmployee = await prisma.employee.update({
      where: { EMPNO: empNo as string },
      data: updateData,
    });

    await AuditService.logAction({
      userId: req.user?.id,
      action: "Updated Employee Details",
      moduleName: "EmployeeMaster",
      recordId: empNo as string,
      previousValue: existing,
      newValue: updatedEmployee,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    return res.status(200).json({
      message: "Employee updated successfully.",
      employee: updatedEmployee,
    });
  } catch (error) {
    console.error("Update employee error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// Delete employee record by EMPNO
export const deleteEmployee = async (req: AuthRequest, res: Response) => {
  try {
    const { empNo } = req.params;

    const existing = await prisma.employee.findUnique({
      where: { EMPNO: empNo as string },
    });

    if (!existing) {
      return res.status(404).json({ message: "Employee not found." });
    }

    await prisma.employee.delete({
      where: { EMPNO: empNo as string },
    });

    await AuditService.logAction({
      userId: req.user?.id,
      action: "Deleted Employee",
      moduleName: "EmployeeMaster",
      recordId: empNo as string,
      previousValue: existing,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    return res.status(200).json({ message: `Employee with EMPNO '${empNo}' deleted successfully.` });
  } catch (error) {
    console.error("Delete employee error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

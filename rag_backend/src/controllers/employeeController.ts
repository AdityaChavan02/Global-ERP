import { addJoiningDocuments, fillFromHiring, knownAboutHire } from "../services/hiringRecord.service";
import { checkFields } from "../utils/employeeFields";
import { applyAddressParts } from "../utils/addressCompose";
import { loginStateOf } from "./employeeLoginController";
import { managementEmpnos } from "../utils/managementScope";
import { isHeadOf } from "../utils/headScope";
import { cleanDepartments, departmentsOf, suggestManagerFor, inDepartment } from "../utils/employeeDepartments";
import { NotificationService } from "../services/notification.service";
import { parseHhmm } from "../utils/customShift";
import { setContractorWorkerRate, reviseStructureForCtc } from "../services/salaryStructure.service";
import { syncLoginLevel } from "../utils/loginLevel";
import { syncLoginNumber } from "../utils/loginNumber";
import { Request, Response } from "express";
import { Prisma, Role } from "@prisma/client";
import { closeLoginsOf } from "./employeeLoginController";
import { recomputePenalties } from "../services/attendancePenalty.service";
import { markPayrollDirty } from "../services/payrollRefreshQueue";
import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { AuditService } from "../services/audit.service";
import { AuthRequest } from "../middleware/authMiddleware";
import { HrmsRequest, isHrDepartmentUser, isAdminDepartmentUser } from "../middleware/rbac";
import { maskEmployeePii, maskAadhaar, maskPan } from "../utils/piiMask";
import { toCsv } from "../utils/csvExport";
import { resolveDepartmentId } from "../utils/departments";
import { generateCompanyEmail } from "../utils/companyEmail";
import { reconcile, foldEmployeeDay } from "../services/biometricAttendance.service";
import { queueTerminalDelete } from "../services/deviceCommands.service";
import * as bcrypt from "bcrypt";
import crypto from "crypto";

import { seesPrivateDetails, ordinaryOnly, fullEmployeeMaster } from "../utils/profileVisibility";

const EMPLOYEE_BASIC_FIELDS = {

    EMPNO: true,
    name: true,
    designation: true,
    department: true,
    departments: true,
    dateOfJoining: true,
    status: true,
    employmentType: true,
    photoDataUrl: true,
    reportingManagerId: true,
    employeeClass: true,
    customShiftStart: true,
    customShiftEnd: true,
} as const;

/**
 * Walks the manager chain starting from candidateManagerId; returns true if
 * following it ever reaches empno (i.e. setting candidateManagerId as
 * empno's manager would create a reporting-line cycle). A simple FK
 * constraint cannot catch this - it only prevents a dangling reference, not
 * a cycle several hops away - so this must be a real graph check.
 */
export async function wouldCreateManagerCycle(
    empno: string,
    candidateManagerId: string | null | undefined
): Promise<boolean> {
    if (!candidateManagerId) return false;
    if (candidateManagerId === empno) return true;

    const visited = new Set<string>();
    let currentId: string | null = candidateManagerId;
    while (currentId) {
        if (currentId === empno) return true;
        if (visited.has(currentId)) return false; // pre-existing unrelated cycle; don't loop forever
        visited.add(currentId);
        const current: { reportingManagerId: string | null } | null = await prisma.employee.findUnique({
            where: { EMPNO: currentId },
            select: { reportingManagerId: true },
        });
        currentId = current?.reportingManagerId ?? null;
    }
    return false;
}

// ─── Onboarding Submissions ──────────────────────────────────────────────────

// Candidate submits the onboarding form (without EMPNO)
export const submitOnboarding = async (req: Request, res: Response) => {
  try {
    const { name, email, department, formData } = req.body;

    if (!name || !email || !formData) {
      return res.status(400).json({ message: "Please add name, email, and formData." });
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
      return res.status(404).json({ message: "We couldn't find submission. It may have been moved or removed." });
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
    const { submissionId, EMPNO, systemRole, loginEmail } = req.body as {
      submissionId?: string; EMPNO?: string; systemRole?: string; loginEmail?: string;
    };

    if (!submissionId || !EMPNO) {
      return res.status(400).json({ message: "submissionId and EMPNO are required." });
    }

    const VALID_ROLES = ["JUNIOR", "TEAM_LEADER", "SENIOR_MANAGER", "MANAGEMENT", "HR", "ADMIN"];
    if (systemRole && !VALID_ROLES.includes(systemRole)) {
      return res.status(400).json({ message: `systemRole must be one of ${VALID_ROLES.join(", ")}.` });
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
      return res.status(404).json({ message: "We couldn't find onboarding submission. It may have been moved or removed." });
    }

    // Designation, department, joining date, pay and probation are taken from the offer and hiring records where the form left them blank.
    const form = fillFromHiring((submission.formData ?? {}) as any, await knownAboutHire(submissionId));

    const candidateEmail = form.presentEmail || submission.email;
    if (candidateEmail) {
      const duplicateEmail = await prisma.employee.findFirst({
        where: { presentEmail: candidateEmail },
        select: { EMPNO: true },
      });
      if (duplicateEmail) {
        return res.status(400).json({
          message: `An employee with email '${candidateEmail}' already exists (EMPNO '${duplicateEmail.EMPNO}').`,
        });
      }
    }

    if (form.reportingManagerId) {
      const managerExists = await prisma.employee.findUnique({ where: { EMPNO: form.reportingManagerId } });
      if (!managerExists) {
        return res.status(400).json({ message: `Reporting manager EMPNO '${form.reportingManagerId}' does not exist.` });
      }
      // A brand-new employee cannot already be an ancestor of their own
      // manager, but we still run the same check for consistency/defense
      // in depth rather than special-casing "creation never cycles".
      if (await wouldCreateManagerCycle(EMPNO, form.reportingManagerId)) {
        return res.status(400).json({ message: "Assigning this reporting manager would create a reporting-line cycle." });
      }
    }

    // Create the master employee record mapping all onboarding fields
    const newEmployee = await prisma.employee.create({
      data: {
        EMPNO,
        candidateId: submissionId,
        name: form.name || submission.name,
        nationality: form.nationality || "",
        reportingManager: form.reportingManager || "",
        reportingManagerId: form.reportingManagerId || null,
        dateOfJoining: form.dateOfJoining ? new Date(form.dateOfJoining) : null,
        gender: form.gender && ["MALE", "FEMALE", "OTHER"].includes(form.gender) ? form.gender : null,
        employmentType: form.employmentType && ["PERMANENT", "PROBATION", "INTERN", "APPRENTICE", "CONTRACT", "FIXED_TERM", "TRAINEE"].includes(form.employmentType)
          ? form.employmentType
          : "PROBATION",
        probationEndDate: form.probationEndDate ? new Date(form.probationEndDate) : null,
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

    await addJoiningDocuments(EMPNO, submissionId, form.documents).catch((e) => console.error("[employee.approve] joining documents not copied:", e));

    // Update status of the onboarding submission to Approved
    await prisma.onboardingSubmission.update({
      where: { id: submissionId },
      data: { status: "Approved" },
    });

    // Optionally provision a login. Users were previously only created by
    // seed scripts; when HR picks a System Role at approval time we create
    // the User here. The login is the generated {{ORGANIZATION_NAME}} company email
    // (<first>.<surname-initial>@example.com, flipped on collision); HR can
    // override with an explicit loginEmail. The temporary password is
    // returned once so HR can hand it over; the joining-day credential
    // email is a separate scheduled step.
    let loginResult: { email: string; personalEmail: string | null; role: string; tempPassword: string } | null = null;
    if (systemRole) {
      const fullName = form.name || submission.name || EMPNO;
      const personalEmail = (form.presentEmail || submission.email || "").trim().toLowerCase() || null;
      const email = loginEmail?.trim().toLowerCase()
        || await generateCompanyEmail(fullName, async (e) => !!(await prisma.user.findUnique({ where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email: e } } })));

      const emailTaken = await prisma.user.findUnique({ where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email } } });
      if (emailTaken) {
        return res.status(400).json({ message: `A login already exists for '${email}'.` });
      }
      const tempPassword = crypto.randomBytes(9).toString("base64url");
      await prisma.user.create({
        data: {
          employee_id: EMPNO,
          department_id: resolveDepartmentId(form.department || submission.department),
          username: fullName,
          email,
          password_hash: await bcrypt.hash(tempPassword, 10),
          role: systemRole as Role,
        },
      });
      loginResult = { email, personalEmail, role: systemRole, tempPassword };
      await syncLoginNumber(EMPNO).catch(() => null);

      // Queue the joining-day credential email. The daily job (see
      // credentialDelivery.job.ts) picks this up on dateOfJoining, resets
      // the password to a fresh random value and mails the company email +
      // that password to the personal address. Stashed on the submission's
      // formData so it needs no new table.
      const joiningDate: string | null =
        (typeof form.dateOfJoining === "string" && form.dateOfJoining) ||
        (newEmployee.dateOfJoining ? newEmployee.dateOfJoining.toISOString().slice(0, 10) : null);
      await prisma.onboardingSubmission.update({
        where: { id: submissionId },
        data: {
          formData: {
            ...(form || {}),
            credentialDelivery: {
              companyEmail: email,
              personalEmail,
              employeeId: EMPNO,
              joiningDate,
              status: personalEmail && joiningDate ? "pending" : "skipped",
              queuedAt: new Date().toISOString(),
            },
          },
        },
      });
    }

    // If this onboarding came through the hiring pipeline, close the loop:
    // mark the agreement Completed and move the recruitment candidate to Hired.
    await prisma.agreement.updateMany({
      where: { onboardingId: submissionId, status: { not: "Cancelled" } },
      data: { status: "Completed", employeeId: EMPNO },
    }).catch(() => {});
    await prisma.recruitmentCandidate.updateMany({
      where: { onboardingCandidateId: submissionId },
      data: { stage: "Hired", employeeId: EMPNO },
    }).catch(() => {});
    // The role is filled once as many people are hired as it asked for: stamp the day, for time-to-fill.
    await (async () => {
      const c = await prisma.recruitmentCandidate.findFirst({ where: { onboardingCandidateId: submissionId }, select: { roleId: true } });
      if (!c?.roleId) return;
      const [role, hired] = await Promise.all([
        prisma.recruitmentRole.findUnique({ where: { id: c.roleId }, select: { headcount: true, filledAt: true } }),
        prisma.recruitmentCandidate.count({ where: { roleId: c.roleId, stage: "Hired" } }),
      ]);
      if (role && !role.filledAt && hired >= role.headcount) await prisma.recruitmentRole.update({ where: { id: c.roleId }, data: { filledAt: new Date() } });
    })().catch(() => {});

    // Create the empty IT-asset assignment shell so the issuance form and the
    // asset register have a row to attach to from day one (upsert: never
    // clobbers a shell HR already started).
    await prisma.assetAssignment.upsert({
      where: { employeeId: EMPNO },
      update: {},
      create: { employeeId: EMPNO, employeeName: newEmployee.name, employeeEmail: newEmployee.presentEmail || null, status: "Active" },
    }).catch((e) => console.error("[employee.approve] asset assignment shell create failed:", e));

    // A biometric device may already have pushed punches for this EMPNO
    // (the person was enrolled on the device before HR finished onboarding).
    // Resolve + fold anything that was waiting.
    void reconcile({ pendingOnly: true, from: new Date(Date.now() - 45 * 86_400_000) }).catch((e) => console.error("[employee.approve] biometric reconcile failed:", e));

    await AuditService.logAction({
      userId: req.user?.id,
      action: "Approved Employee Onboarding",
      moduleName: "EmployeeMaster",
      recordId: EMPNO,
      targetEmpno: EMPNO,
      entityType: "Employee",
      entityId: EMPNO,
      newValue: { employee: newEmployee, loginCreated: !!loginResult, role: loginResult?.role },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    return res.status(200).json({
      message: `Candidate approved successfully. Employee created with EMPNO '${EMPNO}'.`
        + (loginResult ? ` Login created for ${loginResult.email}.` : ""),
      employee: newEmployee,
      login: loginResult,
    });
  } catch (error) {
    console.error("Approve onboarding error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// Get master employee records. HR and Admin get the full org-wide, searchable
// list. A plain employee who happens to be a reporting manager gets a
// read-only, basic-fields-only list scoped to their own direct reports
// (HRMS spec 5.1 RBAC row) - anyone else gets 403.
export const getEmployees = async (req: HrmsRequest, res: Response) => {
  try {
    const { search, limit, offset, status, includeExited, department, designation, company, employmentType, workMode, employeeClass, level, group } = req.query as {
      search?: string; limit?: string; offset?: string; status?: string; includeExited?: string; department?: string; designation?: string;
      company?: string; employmentType?: string; workMode?: string; employeeClass?: string; level?: string; group?: string;
    };

    const take = Math.max(1, Math.min(100, parseInt(limit || "20", 10)));
    const skip = Math.max(0, parseInt(offset || "0", 10));
    const isEmployeeMasterReader = isHrDepartmentUser(req) || isAdminDepartmentUser(req) || (await fullEmployeeMaster(req));

    if (!isEmployeeMasterReader && (!req.directReportEmpnos || req.directReportEmpnos.size === 0)) {
      return res.status(403).json({ success: false, message: "You do not have permission to list employees." });
    }

    const searchClause = search
      ? {
        OR: [
          { EMPNO: { contains: search, mode: 'insensitive' as any } },
          { name: { contains: search, mode: 'insensitive' as any } },
          { presentEmail: { contains: search, mode: 'insensitive' as any } },
          { candidateId: { contains: search, mode: 'insensitive' as any } },
        ],
      }
      : {};

    // Active headcount by default; EXITED employees remain individually
    // resolvable via getEmployeeByEmpNo for historical payroll/leave
    // records, but are excluded from this general list unless asked for.
    const statusClause = status
      ? { status: status as any }
      : includeExited === "true"
        ? {}
        : { status: { not: "EXITED" as any } };

    const departmentClause = department ? inDepartment(department) : {};
    const designationClause = designation ? { designation } : {};

    const scopeClause = isEmployeeMasterReader
      ? {}
      // A department head sees themselves along with the people under them.
      : { EMPNO: { in: [...Array.from(req.directReportEmpnos!), ...(req.user?.employee_id ? [req.user.employee_id] : [])] } };

    // Company-based filters: which company they belong to (own payroll or a contractor),
    // type of employment, work mode, shift class and working level (Junior / Manager / Senior).
    const companyClause = !company
      ? {}
      : company === "sukhakarta"
        ? { contractorId: null, employmentType: { not: "CONTRACTOR_LABOR" as any } }
        : company.startsWith("contractor:")
          ? { contractorId: company.slice("contractor:".length) }
          : {};
    const typeClause = employmentType ? { employmentType: employmentType as any } : {};
    const modeClause = workMode ? { workMode: workMode as any } : {};
    const classClause = employeeClass ? { employeeClass } : {};
    const LEVEL_ROLES: Record<string, Role[]> = {
      JUNIOR: [Role.JUNIOR, Role.EMPLOYEE],
      MANAGER: [Role.TEAM_LEADER, Role.HR],
      SENIOR: [Role.SENIOR_MANAGER, Role.MANAGEMENT, Role.DIRECTOR, Role.ADMIN],
    };
    let levelClause = {};
    if (level && LEVEL_ROLES[level.toUpperCase()]) {
      const users = await prisma.user.findMany({ where: { role: { in: LEVEL_ROLES[level.toUpperCase()] } }, select: { employee_id: true } });
      levelClause = { EMPNO: { in: users.map((u) => u.employee_id) } };
    }

    // Senior management are not employees on the roster: Employee Master has them in a table of their own
    // (group=senior); group=staff leaves them out. Without a group everyone is returned (pickers need them).
    const seniorClause = { OR: [{ grade: { contains: "senior", mode: "insensitive" as any } }, { department: "Management" }] };
    const groupClause = group === "senior" ? seniorClause : group === "staff"
      // A blank Level or department must stay in the list (a plain NOT would drop them: NOT of NULL is NULL).
      ? { AND: [{ OR: [{ grade: null }, { NOT: { grade: { contains: "senior", mode: "insensitive" as any } } }] }, { OR: [{ department: null }, { NOT: { department: "Management" } }] }] }
      : {};

    // group=staff is the roster: management do not punch, so they are not on it.
    const staffOnly = group === "staff" ? { EMPNO: { notIn: await managementEmpnos() } } : {};
    const where = {
      AND: [staffOnly, searchClause, statusClause, departmentClause, designationClause, scopeClause, companyClause, typeClause, modeClause, classClause, levelClause, groupClause],
    };

    if (isEmployeeMasterReader) {
      const [total, employees] = await Promise.all([
        prisma.employee.count({ where }),
        prisma.employee.findMany({ where, orderBy: { EMPNO: "asc" }, skip, take }),
      ]);
      const privateOk = await seesPrivateDetails(req);
      return res.status(200).json({
        success: true,
        data: employees.map((e) => (privateOk || e.EMPNO === req.user?.employee_id ? maskEmployeePii(e, { showPan: isHrDepartmentUser(req) }) : ordinaryOnly(e))),
        total,
      });

    }

    // Manager-scoped: basic fields only, never aadhaar/PAN/addresses/salary.
    const [total, employees] = await Promise.all([
      prisma.employee.count({ where }),
      prisma.employee.findMany({ where, select: EMPLOYEE_BASIC_FIELDS, orderBy: { EMPNO: "asc" }, skip, take }),
    ]);
    // The person's own manager is not on their list, so the name travels with each row.
    const mgrIds = [...new Set(employees.map((e) => e.reportingManagerId).filter((x): x is string => !!x))];
    const mgrs = mgrIds.length ? await prisma.employee.findMany({ where: { EMPNO: { in: mgrIds } }, select: { EMPNO: true, name: true } }) : [];
    const mgrName = new Map(mgrs.map((m) => [m.EMPNO, m.name]));
    const rows = employees.map((e) => ({ ...e, reportingManagerName: e.reportingManagerId ? mgrName.get(e.reportingManagerId) ?? null : null }));
    return res.status(200).json({ success: true, data: rows, total, scope: "direct_reports" });
  } catch (error) {
    console.error("Get employees error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// Distinct, non-empty designations across the employee master, for the
// Employee Master "filter by designation" dropdown. HR / Admin only.
export const getDesignations = async (_req: HrmsRequest, res: Response) => {
  try {
    const rows = await prisma.employee.findMany({
      where: { designation: { not: "" } },
      select: { designation: true },
      distinct: ["designation"],
      orderBy: { designation: "asc" },
    });
    const designations = rows
      .map((r) => (r.designation || "").trim())
      .filter(Boolean);
    return res.status(200).json({ success: true, data: Array.from(new Set(designations)) });
  } catch (error) {
    console.error("Get designations error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// Aggregate headcount + pipeline numbers for the HR Dashboard. HR / Admin
// department only. One round trip, all counts computed in the database.
export const getEmployeeStats = async (req: HrmsRequest, res: Response) => {
  try {
    if (!(isHrDepartmentUser(req) || isAdminDepartmentUser(req) || (await fullEmployeeMaster(req)))) {
      return res.status(403).json({ success: false, message: "HR or Admin access needed." });
    }

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const activeWhere = { status: { not: "EXITED" as any } };

    const [byStatus, byDepartment, byEmploymentType, byGender, joinedThisMonth, exitedThisMonth, pendingOnboarding] =
      await Promise.all([
        prisma.employee.groupBy({ by: ["status"], _count: { _all: true } }),
        prisma.employee.groupBy({ by: ["department"], _count: { _all: true }, where: activeWhere }),
        prisma.employee.groupBy({ by: ["employmentType"], _count: { _all: true }, where: activeWhere }),
        prisma.employee.groupBy({ by: ["gender"], _count: { _all: true }, where: activeWhere }),
        prisma.employee.count({ where: { dateOfJoining: { gte: monthStart } } }),
        prisma.employee.count({ where: { status: "EXITED" as any, exitDate: { gte: monthStart } } }),
        prisma.onboardingSubmission.count({ where: { status: "Pending" } }),
      ]);

    const countFor = (rows: { _count: { _all: number } }[], match: (r: any) => boolean) =>
      rows.filter(match).reduce((n, r) => n + r._count._all, 0);

    return res.status(200).json({
      success: true,
      data: {
        total: byStatus.reduce((n, r) => n + r._count._all, 0),
        active: countFor(byStatus, (r) => r.status !== "EXITED"),
        onLeave: countFor(byStatus, (r) => r.status === "ON_LEAVE"),
        exited: countFor(byStatus, (r) => r.status === "EXITED"),
        joinedThisMonth,
        exitedThisMonth,
        pendingOnboarding,
        byDepartment: byDepartment
          .map((r) => ({ department: r.department || "Unassigned", count: r._count._all }))
          .sort((a, b) => b.count - a.count),
        byEmploymentType: byEmploymentType.map((r) => ({ type: r.employmentType || "PERMANENT", count: r._count._all })),
        byGender: byGender.map((r) => ({ gender: r.gender || "UNSPECIFIED", count: r._count._all })),
      },
    });
  } catch (error) {
    console.error("Get employee stats error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// Fetch a single master employee record by EMPNO. Route-level
// route-level access middleware already guarantees the caller is HR/Admin, the
// employee themself, or (for basic fields) their reporting manager - this
// handler decides how MUCH of the record to project based on that same
// access level, and PII fields are always masked (see 3.3 / revealEmployeePiiField).
// What a department head (or any non-HR manager) sees when opening someone on their team: the ordinary details and
// what is needed in an emergency. No bank, government ID, address, salary or other personal information.
const EMERGENCY_VIEW_FIELDS = {
    EMPNO: true,
    name: true,
    designation: true,
    department: true,
    dateOfJoining: true,
    status: true,
    employmentType: true,
    photoDataUrl: true,
    presentMobile: true,
    bloodGroup: true,
    emergencyContactPerson: true,
    emergencyMobile: true,
} as const;

export const getEmployeeByEmpNo = async (req: HrmsRequest, res: Response) => {
  try {
    const { empNo } = req.params;

    const employee = await prisma.employee.findUnique({
      where: { EMPNO: empNo as string },
    });

    if (!employee) {
      return res.status(404).json({ message: "Employee not found." });
    }

    // A department head sees the whole record of their own people, except salary, and except health and conviction
    // answers, which stay with HR (owner's decision, 2026-12-01).
    if (isHeadOf(req, empNo as string) && !(await seesPrivateDetails(req, empNo as string))) {
      const { ctcPA, ctcBreakdown, hourlyRate, crimeConvicted, crimeDetails, majorIllness, illnessDetails, ...rest } = employee as Record<string, unknown> & typeof employee;
      res.locals.showBank = true;
      await AuditService.logAction({ userId: req.user?.id, action: "Department head viewed an employee record", moduleName: "HRMS.Employee", targetEmpno: empNo as string, entityType: "Employee" }).catch(() => undefined);
      return res.status(200).json({ ...maskEmployeePii(rest as typeof employee, { showPan: true, showAadhaar: true }), ...(await loginStateOf(empNo as string)) });
    }

    // Anyone else without the right gets the ordinary and emergency details; financial and statutory ones stay private.
    // Someone who holds the full Employee Master (view and edit, everyone) sees every record in full, including their own department's.
    if (!(await seesPrivateDetails(req, empNo as string))) {
      return res.status(200).json(ordinaryOnly(employee));
    }

    await AuditService.logAction({ userId: req.user?.id, action: "Viewed an employee record with the Aadhaar number", moduleName: "HRMS.Employee", targetEmpno: empNo as string, entityType: "Employee" }).catch(() => undefined);
    return res.status(200).json({ ...maskEmployeePii(employee, { showPan: true, showAadhaar: true }), ...(await loginStateOf(empNo as string)) });

  } catch (error) {
    console.error("Get employee by EMPNO error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// Update an employee record by EMPNO. HR only (enforced at route
// level) - Employee Master has no self-edit path; specific downstream
// resources (leave applications, attachments, etc.) are separately writable
// by the employee themself.
export const updateEmployee = async (req: AuthRequest, res: Response) => {
  try {
    const { empNo } = req.params;
    const updateData = { ...req.body };

    const existing = await prisma.employee.findUnique({
      where: { EMPNO: empNo as string },
    });

    if (!existing) {
      return res.status(404).json({ message: "Employee not found." });
    }

    // Do not allow changing the EMPNO primary key directly, and never take
    // aadhaar/panNo from a masked value the client may echo back unchanged
    // (a client that fetched the masked "XXXX XXXX 1234" and PUTs it back
    // unmodified must not overwrite the real stored value with the mask).
    delete updateData.EMPNO;
    // Only real employee columns are saved: what the screen shows besides (login state, computed values) is dropped, not sent to the database.
    for (const key of Object.keys(updateData)) if (!(key in Prisma.EmployeeScalarFieldEnum)) delete updateData[key];
    if (typeof updateData.aadhaar === "string" && updateData.aadhaar.startsWith("XXXX")) delete updateData.aadhaar;
    if (typeof updateData.panNo === "string" && /^X+/.test(updateData.panNo)) delete updateData.panNo;

    // Typed fields: names take letters, numbers take digits, and so on; only fields being changed are judged.
    const fieldProblem = checkFields(updateData, existing as unknown as Record<string, unknown>);
    if (fieldProblem) return res.status(400).json({ message: fieldProblem });
    applyAddressParts(updateData, existing as unknown as Record<string, unknown>);
    if ("dateOfJoining" in updateData) {
      const raw = updateData.dateOfJoining;
      const d = raw ? new Date(String(raw)) : null;
      if (d && Number.isNaN(d.getTime())) return res.status(400).json({ message: "That joining date does not look right. Please check it." });
      updateData.dateOfJoining = d;
    }

    if ("presentEmail" in updateData) {
      const pe = typeof updateData.presentEmail === "string" ? updateData.presentEmail.trim() : "";
      if (pe && !/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(pe)) {
        return res.status(400).json({ message: "That email address does not look right. Please check it." });
      }
      updateData.presentEmail = pe ? pe.toLowerCase() : null;
    }

    if (updateData.presentEmail && updateData.presentEmail !== existing.presentEmail) {
      const duplicate = await prisma.employee.findFirst({
        where: { presentEmail: updateData.presentEmail, EMPNO: { not: empNo as string } },
        select: { EMPNO: true },
      });
      if (duplicate) {
        return res.status(400).json({ message: `Email '${updateData.presentEmail}' is already used by employee '${duplicate.EMPNO}'.` });
      }
    }

    if ("companyMobile" in updateData || "useCompanyMobile" in updateData) {
      const raw = "companyMobile" in updateData ? String(updateData.companyMobile ?? "").replace(/[^0-9]/g, "").slice(-10) : String(existing.companyMobile ?? "");
      if (raw && raw.length !== 10) return res.status(400).json({ message: "The company number needs to be 10 digits." });
      updateData.companyMobile = raw || null;
      // Without a company number the login simply uses the personal one.
      updateData.useCompanyMobile = !!raw && ("useCompanyMobile" in updateData ? updateData.useCompanyMobile === true : existing.useCompanyMobile);
    }

    if ("gender" in updateData) {
      updateData.gender = updateData.gender || null;
      if (updateData.gender && !["MALE", "FEMALE", "OTHER"].includes(updateData.gender)) {
        return res.status(400).json({ message: "Choose Male, Female or Other." });
      }
    }

    // Departments: a person can be in several. The first is the main one and is also kept in `department`.
    let departmentsChanged = false;
    if ("departments" in updateData || "department" in updateData) {
        const sent = "departments" in updateData ? cleanDepartments(updateData.departments) : [];
        const list = sent.length ? sent : cleanDepartments([updateData.department ?? existing.department]);
        // A single `department` sent alone (older screens) replaces the main one and keeps the others.
        const merged = !("departments" in updateData) && "department" in updateData
            ? departmentsOf({ department: String(updateData.department ?? ""), departments: (existing.departments ?? []).filter((d) => d.toLowerCase() !== String(existing.department ?? "").toLowerCase()) })
            : list;
        updateData.departments = merged;
        updateData.department = merged[0] ?? null;
        departmentsChanged = departmentsOf({ department: updateData.department, departments: merged }).join("|").toLowerCase() !== departmentsOf(existing).join("|").toLowerCase();
    }

    // Reporting managers. The form sends both the single manager and the list; they can disagree (the list is empty on
    // records made before it existed, or is left over from before the single one was changed). Work out what was meant
    // instead of letting an empty or stale list wipe or undo the manager.
    const sentSingle = "reportingManagerId" in updateData ? String(updateData.reportingManagerId ?? "").trim() : undefined;
    let sentIds: string[] | undefined = "reportingManagerIds" in updateData
        ? [...new Set((Array.isArray(updateData.reportingManagerIds) ? updateData.reportingManagerIds : []).map((x: unknown) => String(x).trim()).filter(Boolean))] as string[]
        : undefined;
    if (sentIds !== undefined || sentSingle !== undefined) {
        if (sentIds === undefined) sentIds = sentSingle ? [sentSingle] : [];
        else if (sentSingle !== undefined) {
            if (!sentIds.length) sentIds = sentSingle ? [sentSingle] : [];
            else if (sentSingle !== sentIds[0] && sentSingle !== (existing.reportingManagerId ?? "")) sentIds = sentSingle ? [sentSingle] : [];
        }
        if (sentIds.length > 10) return res.status(400).json({ message: "Choose at most 10 reporting managers." });
        if (sentIds.includes(empNo as string)) return res.status(400).json({ message: "A person can't yet report to themselves." });
        if (sentIds.length) {
            const found = await prisma.employee.count({ where: { EMPNO: { in: sentIds } } });
            if (found !== sentIds.length) return res.status(400).json({ message: "One of those reporting managers is not in Employee Master." });
            for (const id of sentIds) {
                if (await wouldCreateManagerCycle(empNo as string, id)) return res.status(400).json({ message: "Assigning these reporting managers would create a reporting-line cycle." });
            }
        }
        updateData.reportingManagerIds = sentIds;
        updateData.reportingManagerId = sentIds[0] ?? null;
    }

    // A change of department hands the person to that department's head, unless the manager was chosen by hand in the same save.
    const managerPickedNow = "reportingManagerId" in updateData && (updateData.reportingManagerId ?? null) !== (existing.reportingManagerId ?? null);
    if (departmentsChanged && !managerPickedNow) {
        const head = await suggestManagerFor(empNo as string, (updateData.departments as string[]) ?? [], (updateData.grade as string | undefined) ?? existing.grade);
        if (head && head.empNo !== existing.reportingManagerId && !(await wouldCreateManagerCycle(empNo as string, head.empNo))) {
            updateData.reportingManagerId = head.empNo;
            updateData.reportingManagerIds = [head.empNo];
        }
    }

    // The chosen manager is the record; the old free-text name follows it, and is left as it was when there is none.
    if ("reportingManagerId" in updateData) {
        updateData.reportingManagerId = updateData.reportingManagerId || null;
        if (updateData.reportingManagerId) {
            const manager = await prisma.employee.findUnique({ where: { EMPNO: updateData.reportingManagerId }, select: { name: true } });
            if (!manager) return res.status(400).json({ message: "That reporting manager is not in Employee Master." });
            updateData.reportingManager = manager.name;
        } else if (existing.reportingManagerId) {
            updateData.reportingManager = "";
        }
        if (await wouldCreateManagerCycle(empNo as string, updateData.reportingManagerId)) {
            return res.status(400).json({ message: "Assigning this reporting manager would create a reporting-line cycle (A reports to B who reports to A)." });
        }
    }

    const willBeCustom = (updateData.employeeClass ?? existing.employeeClass) === "CUSTOM";
    if (willBeCustom && ("employeeClass" in updateData || "customShiftStart" in updateData || "customShiftEnd" in updateData)) {
      const s = updateData.customShiftStart ?? existing.customShiftStart;
      const e = updateData.customShiftEnd ?? existing.customShiftEnd;
      if (parseHhmm(s) === null || parseHhmm(e) === null || s === e) {
        return res.status(400).json({ message: "For a custom shift, give a start time and a different end time (HH:MM)." });
      }
      // 09:30 to 06:00 is almost always 18:00 typed as 06:00. A shift that runs past midnight and is longer than 16 hours is refused.
      const sMin = parseHhmm(s) as number, eMin = parseHhmm(e) as number;
      if (eMin <= sMin && (eMin + 24 * 60 - sMin) / 60 > 16) {
        return res.status(400).json({ message: `A shift from ${s} to ${e} would be ${Math.round((eMin + 24 * 60 - sMin) / 60)} hours long. If the shift ends in the evening, enter the time in 24-hour form (for example 18:00, not 06:00).` });
      }
    }

    updateData.updatedBy = req.user?.email || "Admin";

    const managerChanged = "reportingManagerId" in updateData && updateData.reportingManagerId !== existing.reportingManagerId;

    const updatedEmployee = await prisma.employee.update({
      where: { EMPNO: empNo as string },
      data: updateData,
    });

    if ("ctcPA" in updateData && updatedEmployee.employmentType === "CONTRACTOR_LABOR") {
      const rate = Number(String(updateData.ctcPA ?? "").replace(/[^\d.]/g, "")) / 12;
      if (rate > 0 && String(updateData.ctcPA) !== String(existing.ctcPA)) {
        await setContractorWorkerRate(empNo as string, rate, { userId: req.user?.id, actorLabel: req.user?.email || "HR" });
      }
    }

    // A changed CTC must reach payroll: the person's salary structure moves to the new CTC (same shape, policy-driven PF/ESI).
    if ("ctcPA" in updateData && updatedEmployee.employmentType !== "CONTRACTOR_LABOR" && String(updateData.ctcPA) !== String(existing.ctcPA)) {
      const newCtc = Number(String(updateData.ctcPA ?? "").replace(/[^\d.]/g, ""));
      if (newCtc > 0) {
        await reviseStructureForCtc(empNo as string, newCtc, { userId: req.user?.id, actorLabel: req.user?.email || "HR" }, "CTC changed in Employee Master")
          .catch((e) => console.error("[employee.update] structure revision failed:", e));
      }
    }

    if (departmentsChanged && updateData.department) {
      await prisma.user.updateMany({ where: { employee_id: empNo as string }, data: { department_id: resolveDepartmentId(String(updateData.department)) } }).catch(() => undefined);
    }
    if ("grade" in updateData) await syncLoginLevel(empNo as string, updateData.grade as string);

    let numberNote: string | null = null;
    if ("presentMobile" in updateData || "companyMobile" in updateData || "useCompanyMobile" in updateData) {
      numberNote = await syncLoginNumber(empNo as string).catch(() => null);
    }

    // A new shift class, custom times or shift pattern change how every past day is judged: read all of this person's
    // saved days again and re-work their penalties, so each screen and the downloaded sheets show the same result.
    if (["employeeClass", "customShiftStart", "customShiftEnd", "shiftPattern", "overtimeEligible", "overtimeThresholdHours"].some((k) => k in updateData && String(updateData[k] ?? "") !== String((existing as unknown as Record<string, unknown>)[k] ?? ""))) {
      const empId = empNo as string;
      (async () => {
        const days = await prisma.attendanceRecord.findMany({ where: { employeeId: empId }, select: { date: true }, orderBy: { date: "asc" } });
        for (const d of days) await foldEmployeeDay(empId, d.date).catch(() => undefined);
        await recomputePenalties([empId]).catch(() => undefined);
        markPayrollDirty([empId], days[0]?.date ?? new Date());
      })().catch((e) => console.error("[employee.update] re-judging attendance failed:", e));
    }

    if (updateData.status === "EXITED" && existing.status !== "EXITED") await closeLoginsOf(empNo as string, req.user?.id).catch(() => undefined);

    // Coming back from EXITED/ON_LEAVE to ACTIVE re-opens biometric folding
    // for this EMPNO - pick up anything that was held while they were out.
    if (updateData.status === "ACTIVE" && existing.status !== "ACTIVE") {
      void reconcile({ pendingOnly: true, from: new Date(Date.now() - 45 * 86_400_000) }).catch((e) => console.error("[employee.update] biometric reconcile failed:", e));
    }

    const changedKeys = Object.keys(updateData).filter((k) => k !== "updatedBy");
    // The person is told in the product when how to reach them, or where their pay goes, is changed.
    const WATCHED: Record<string, string> = { presentEmail: "email address", permanentEmail: "email address", presentMobile: "mobile number", companyMobile: "company mobile number", permanentMobile: "mobile number", bankAccountNumber: "bank account", bankName: "bank account", bankIfscCode: "bank account" };
    const moved = [...new Set(changedKeys.filter((k) => WATCHED[k] && String(updateData[k] ?? "") !== String((existing as Record<string, unknown>)[k] ?? "")).map((k) => WATCHED[k]))];
    if (moved.length) {
        await NotificationService.send({
            recipientEmployeeId: String(empNo), type: "security_notice", title: "Your details were changed",
            body: `Your ${moved.join(" and ")} was changed. If you did not ask for this, tell HR at once.`,
            relatedEntityType: "Employee", relatedEntityId: String(empNo), severity: "warning", requiresAction: false, dedupeKey: `contactchange:${empNo}:${Date.now()}`,
        }).catch(() => undefined);
    }
    await AuditService.logAction({
      userId: req.user?.id,
      action: managerChanged ? "Updated Employee Details (Reporting Manager Changed)" : "Updated Employee Details",
      moduleName: "EmployeeMaster",
      recordId: empNo as string,
      previousValue: existing,
      newValue: updatedEmployee,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
      targetEmpno: empNo as string,
      entityType: "Employee",
      entityId: empNo as string,
      // A single-field commit (the common F0.1 inline-edit case) names its
      // field; a bulk save from the full edit form leaves it unset rather
      // than guessing which of several changed fields mattered most.
      fieldName: changedKeys.length === 1 ? changedKeys[0] : undefined,
    });

    return res.status(200).json({
      message: "Employee updated successfully.",
      ...(numberNote ? { warning: numberNote } : {}),
      employee: maskEmployeePii(updatedEmployee, { showPan: isHrDepartmentUser(req) }),
    });
  } catch (error) {
    console.error("Update employee error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// "Delete" an employee = exit them. HRMS spec 5.1: deactivating an employee
// must never delete the row, so historical leave/payroll/audit records stay
// intact and reportable. This repurposes the existing (previously unused)
// deletedBy/deletedAt columns as the exit-tracking fields they were always
// named for.
export const deleteEmployee = async (req: AuthRequest, res: Response) => {
  try {
    const { empNo } = req.params;

    const existing = await prisma.employee.findUnique({
      where: { EMPNO: empNo as string },
    });

    if (!existing) {
      return res.status(404).json({ message: "Employee not found." });
    }

    if (existing.status === "EXITED") {
      return res.status(200).json({ message: `Employee '${empNo}' was already removed from the master list.`, employee: maskEmployeePii(existing, { showPan: isHrDepartmentUser(req) }) });
    }

    const now = new Date();
    const exited = await prisma.employee.update({
      where: { EMPNO: empNo as string },
      data: {
        status: "EXITED",
        exitDate: now,
        deletedAt: now,
        deletedBy: req.user?.email || "Admin",
      },
    });

    // Someone who has left cannot sign in or hold any access; only their record and documents stay with HR.
    const closedLogins = await closeLoginsOf(empNo as string, req.user?.id).catch(() => 0);
    // The person is also removed from the attendance terminal (picked up by the office agent within minutes).
    const removedFromTerminals = await queueTerminalDelete(empNo as string, req.user?.employee_id ?? null);

    await AuditService.logAction({
      userId: req.user?.id,
      action: "Exited Employee (Soft Delete)",
      moduleName: "EmployeeMaster",
      recordId: empNo as string,
      targetEmpno: empNo as string,
      entityType: "Employee",
      entityId: empNo as string,
      fieldName: "status",
      previousValue: existing,
      newValue: { ...exited, loginsClosed: closedLogins, terminalRemovalsQueued: removedFromTerminals },
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    return res.status(200).json({ message: `Employee '${empNo}' marked as exited.`, employee: maskEmployeePii(exited, { showPan: isHrDepartmentUser(req) }) });
  } catch (error) {
    console.error("Exit employee error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// CSV export of the Employee Master, HR only. Every cell is passed
// through sanitizeCsvCell to defeat formula injection (a name/designation
// starting with =, +, -, or @ must not execute as a formula when the export
// is opened in Excel/Sheets - OWASP-relevant, and explicitly called out in
// the HRMS security checklist).
export const exportEmployeesCsv = async (req: AuthRequest, res: Response) => {
  try {
    const { includeExited } = req.query as { includeExited?: string };
    const where = includeExited === "true" ? {} : { status: { not: "EXITED" as any } };
    const employees = await prisma.employee.findMany({ where, orderBy: { EMPNO: "asc" } });

    const csv = toCsv(
      employees.map((e) => ({
        EMPNO: e.EMPNO,
        name: e.name,
        department: e.department ?? "",
        designation: e.designation ?? "",
        employmentType: e.employmentType,
        status: e.status,
        dateOfJoining: e.dateOfJoining ? e.dateOfJoining.toISOString().slice(0, 10) : "",
        reportingManagerId: e.reportingManagerId ?? "",
        presentEmail: e.presentEmail ?? "",
        presentMobile: e.presentMobile ?? "",
        aadhaar: maskAadhaar(e.aadhaar) ?? "",
        panNo: maskPan(e.panNo) ?? "",
      })),
      [
        { key: "EMPNO", header: "EMPNO" },
        { key: "name", header: "Name" },
        { key: "department", header: "Department" },
        { key: "designation", header: "Designation" },
        { key: "employmentType", header: "Employment Type" },
        { key: "status", header: "Status" },
        { key: "dateOfJoining", header: "Date of Joining" },
        { key: "reportingManagerId", header: "Reporting Manager EMPNO" },
        { key: "presentEmail", header: "Email" },
        { key: "presentMobile", header: "Mobile" },
        { key: "aadhaar", header: "Aadhaar (masked)" },
        { key: "panNo", header: "PAN (masked)" },
      ]
    );

    await AuditService.logAction({
      userId: req.user?.id,
      action: "Exported Employee Master CSV",
      moduleName: "EmployeeMaster",
      recordId: `count:${employees.length}`,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="employee_master_${new Date().toISOString().slice(0, 10)}.csv"`);
    return res.status(200).send(csv);
  } catch (error) {
    console.error("Export employees CSV error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

// Reveal an unmasked PII field (aadhaar or panNo). Self or HR only
// (route-level requireEmployeeOwnership), rate-limited (route-level
// createRateLimiter), and every reveal is individually audit-logged -
// this is a *read* action but must still be logged per Section 8/A09
// ("who looked at whose salary/statutory data" must always be answerable).
export const revealEmployeePiiField = async (req: AuthRequest, res: Response) => {
  try {
    const { empNo } = req.params;
    const { field } = req.body as { field?: "aadhaar" | "panNo" };

    if (field !== "aadhaar" && field !== "panNo") {
      return res.status(400).json({ message: "field must be 'aadhaar' or 'panNo'." });
    }

    const employee = await prisma.employee.findUnique({
      where: { EMPNO: empNo as string },
      select: { EMPNO: true, aadhaar: true, panNo: true },
    });
    if (!employee) return res.status(404).json({ message: "Employee not found." });

    await AuditService.logAction({
      userId: req.user?.id,
      action: `Revealed PII Field (${field})`,
      moduleName: "HRMS.PII",
      recordId: empNo as string,
      targetEmpno: empNo as string,
      entityType: "Employee",
      entityId: empNo as string,
      fieldName: field,
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"],
    });

    return res.status(200).json({ field, value: employee[field] ?? null });
  } catch (error) {
    console.error("Reveal PII field error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
};

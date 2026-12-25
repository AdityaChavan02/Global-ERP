import { companyName } from "../config/companyName";
import { syncLoginNumber } from "../utils/loginNumber";
import { parseHhmm } from "../utils/customShift";
import { setContractorWorkerRate } from "../services/salaryStructure.service";
import { levelLabel } from "../utils/loginLevel";
import { Response } from "express";
import { Role } from "@prisma/client";
import * as bcrypt from "bcrypt";
import crypto from "crypto";
import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { AuthRequest } from "../middleware/authMiddleware";
import { AuditService } from "../services/audit.service";
import { normalizeCode, reconcile } from "../services/biometricAttendance.service";
import { wouldCreateManagerCycle } from "./employeeController";
import { resolveDepartmentId } from "../utils/departments";
import { checkFields } from "../utils/employeeFields";
import { applyAddressParts } from "../utils/addressCompose";
import { departmentsOf, suggestManagerFor } from "../utils/employeeDepartments";
import { generateCompanyEmail } from "../utils/companyEmail";
import { queueTerminalAdd } from "../services/deviceCommands.service";

/**
 * Add an employee by hand (HR). Everything the onboarding form captures can be
 * entered here; the person lands in Employee Master and, through the biometric
 * code, is linked to the eSSL device so their punches start counting at once -
 * including punches the device already sent before they existed in the system.
 */

type LevelInput = "JUNIOR" | "MANAGER" | "SENIOR";

// Three working levels map onto the existing login roles.
const LEVEL_TO_ROLE: Record<LevelInput, Role> = {
    JUNIOR: Role.JUNIOR,
    MANAGER: Role.TEAM_LEADER,
    SENIOR: Role.SENIOR_MANAGER,
};

const pad3 = (n: number) => String(n).padStart(3, "0");

async function nextEmpno(): Promise<string> {
    const rows = await prisma.employee.findMany({ where: { EMPNO: { startsWith: "EMP" } }, select: { EMPNO: true } });
    let max = 0;
    for (const r of rows) {
        const n = Number(r.EMPNO.slice(3));
        if (Number.isFinite(n) && n > max) max = n;
    }
    return `EMP${pad3(max + 1)}`;
}

// Senior management (directors) have a login but no employee number: their internal key sits in its own DIR series,
// so it can never collide with a number punched on the eSSL device (device number 28 means EMP028, never a director).
async function nextDirno(): Promise<string> {
    const rows = await prisma.employee.findMany({ where: { EMPNO: { startsWith: "DIR" } }, select: { EMPNO: true } });
    let max = 0;
    for (const r of rows) {
        const n = Number(r.EMPNO.slice(3));
        if (Number.isFinite(n) && n > max) max = n;
    }
    return `DIR${pad3(max + 1)}`;
}

const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined);

// Plain text columns copied straight across when provided.
const TEXT_FIELDS = [
    "nationality", "dateOfBirth", "maritalStatus", "grade", "designation", "panNo", "bloodGroup", "aadhaar",
    "bankName", "bankAccountNumber", "bankIfscCode", "uanNumber", "weddingAnniversary",
    "presentAddress", "presentTelephone", "presentMobile", "presentEmail",
    "permanentAddress", "permanentTelephone", "permanentMobile", "permanentEmail",
    "emergencyContactPerson", "emergencyContactRelation", "emergencyMobile", "emergencyAddress", "ctcPA", "companyMobile",
    "presentAddressLine", "presentCity", "presentState", "presentPincode", "permanentAddressLine", "permanentCity", "permanentState", "permanentPincode",
] as const;

// GET /employees/next-empno - what the next free employee number would be.
export const getNextEmployeeNumber = async (_req: AuthRequest, res: Response) => {
    return res.status(200).json({ success: true, data: { empno: await nextEmpno() } });
};

// POST /employees - HR only.
export const createEmployeeManually = async (req: AuthRequest, res: Response) => {
    try {
        const b = (req.body ?? {}) as Record<string, any>;
        const fieldProblem = checkFields(b, null);
        if (fieldProblem) return res.status(400).json({ success: false, message: fieldProblem });
        applyAddressParts(b, null);
        const name = str(b.name);
        const departmentList = departmentsOf({ department: str(b.department), departments: Array.isArray(b.departments) ? b.departments.map(String) : [] });
        const department = departmentList[0];
        if (!name) return res.status(400).json({ success: false, message: "Name is required." });
        if (!department) return res.status(400).json({ success: false, message: "Please add department." });
        if (!["MALE", "FEMALE", "OTHER"].includes(String(b.gender))) return res.status(400).json({ success: false, message: "Please choose the gender." });
        if (!/^\d{10}$/.test(String(b.presentMobile ?? "").replace(/\D/g, "").slice(-10))) return res.status(400).json({ success: false, message: "Please add the 10-digit personal mobile number." });
        if (!str(b.designation)) return res.status(400).json({ success: false, message: "Please add the designation." });
        if (!/^\d{12}$/.test(String(b.aadhaar ?? "").replace(/\D/g, ""))) return res.status(400).json({ success: false, message: "Please add the 12-digit Aadhaar number." });
        if (!str(b.biometricCode)) return res.status(400).json({ success: false, message: "Please add the biometric code." });
        if (!str(b.dateOfJoining) || Number.isNaN(new Date(b.dateOfJoining).getTime())) {
            return res.status(400).json({ success: false, message: "A valid date of joining is needed (leave and salary count from it)." });
        }

        // Biometric code = the PIN the person punches with on the eSSL device (e.g. 46).
        const biometricCode = str(b.biometricCode) ? normalizeCode(String(b.biometricCode)) : undefined;
        if (biometricCode && !/^[A-Z0-9]+$/.test(biometricCode)) {
            return res.status(400).json({ success: false, message: "Biometric code may contain letters and digits only." });
        }

        let empno = str(b.EMPNO)?.toUpperCase();
        const isSenior = /SENIOR/.test(String(b.level ?? b.grade ?? "").toUpperCase());
        if (!empno && isSenior) empno = await nextDirno();
        if (!empno) {
            empno = biometricCode && /^\d+$/.test(biometricCode) ? `EMP${pad3(Number(biometricCode))}` : await nextEmpno();
        }
        if (!/^[A-Z0-9_-]{2,20}$/.test(empno)) {
            return res.status(400).json({ success: false, message: "Employee number needs to be 2-20 letters, digits, - or _." });
        }
        if (await prisma.employee.findUnique({ where: { EMPNO: empno } })) {
            return res.status(409).json({ success: false, message: `Employee number ${empno} already exists.` });
        }

        if (biometricCode) {
            const taken = await prisma.biometricEnrollment.findFirst({
                where: { deviceUserId: biometricCode, isActive: true, employeeId: { not: empno } },
                select: { employeeId: true },
            });
            if (taken) {
                return res.status(409).json({ success: false, message: `Biometric code ${biometricCode} already belongs to ${taken.employeeId}.` });
            }
        }

        const email = str(b.presentEmail)?.toLowerCase();
        if (email) {
            const dup = await prisma.employee.findFirst({ where: { presentEmail: { equals: email, mode: "insensitive" }, deletedAt: null }, select: { EMPNO: true } });
            if (dup) return res.status(409).json({ success: false, message: `Email ${email} already belongs to ${dup.EMPNO}.` });
        }

        // Nobody chosen: the head of the department they are joining.
        let managerId = str(b.reportingManagerId);
        if (!managerId) managerId = (await suggestManagerFor(empno, departmentList, str(b.grade ?? b.level)))?.empNo;
        if (managerId) {
            const mgr = await prisma.employee.findUnique({ where: { EMPNO: managerId }, select: { name: true } });
            if (!mgr) return res.status(400).json({ success: false, message: `Reporting manager ${managerId} does not exist.` });
            if (await wouldCreateManagerCycle(empno, managerId)) {
                return res.status(400).json({ success: false, message: "That reporting manager would create a reporting-line cycle." });
            }
        }

        const overtimeEligible = b.overtimeEligible === true || b.overtimeEligible === "true";
        const overtimeThreshold = overtimeEligible ? Number(b.overtimeThresholdHours) : null;
        if (overtimeEligible && !(overtimeThreshold && overtimeThreshold > 0 && overtimeThreshold <= 24)) {
            return res.status(400).json({ success: false, message: "Enter the daily hours after which overtime starts (for example 10 or 12)." });
        }

        const level = str(b.level)?.toUpperCase() as LevelInput | undefined;
        if (level && !(level in LEVEL_TO_ROLE)) {
            return res.status(400).json({ success: false, message: "Level needs to be Junior, Manager or Senior." });
        }
        const gender = ["MALE", "FEMALE", "OTHER"].includes(String(b.gender)) ? b.gender : null;
        const employmentType = ["PERMANENT", "PROBATION", "INTERN", "APPRENTICE", "CONTRACT", "FIXED_TERM", "TRAINEE", "CONTRACTOR_LABOR"].includes(String(b.employmentType))
            ? b.employmentType
            : "PERMANENT";
        const workMode = ["OFFICE", "ONSITE", "REMOTE"].includes(String(b.workMode)) ? b.workMode : "OFFICE";
        const employeeClass = ["OFFICE_STAFF", "OPERATOR", "HOUSEKEEPING", "CUSTOM"].includes(String(b.employeeClass)) ? b.employeeClass : "OFFICE_STAFF";
        if (employeeClass === "CUSTOM" && (parseHhmm(str(b.customShiftStart)) === null || parseHhmm(str(b.customShiftEnd)) === null || str(b.customShiftStart) === str(b.customShiftEnd))) {
            return res.status(400).json({ success: false, message: "For a custom shift, give a start time and a different end time (HH:MM)." });
        }

        const text: Record<string, string> = {};
        for (const f of TEXT_FIELDS) {
            const v = str(b[f]);
            if (v !== undefined) text[f] = v;
        }

        if (!text.nationality) text.nationality = "Indian";

        const employee = await prisma.employee.create({
            data: {
                EMPNO: empno,
                name,
                department,
                departments: departmentList,
                permanentSameAsPresent: b.permanentSameAsPresent === true,
                dateOfJoining: new Date(b.dateOfJoining),
                grade: levelLabel(b.grade ?? b.level) ?? "Junior",
                gender,
                useCompanyMobile: b.useCompanyMobile === true && !!text.companyMobile,
                employmentType,
                workMode,
                employeeClass,
                customShiftStart: employeeClass === "CUSTOM" ? (str(b.customShiftStart) ?? null) : null,
                customShiftEnd: employeeClass === "CUSTOM" ? (str(b.customShiftEnd) ?? null) : null,
                reportingManagerId: managerId ?? null,
                reportingManager: managerId ? (await prisma.employee.findUnique({ where: { EMPNO: managerId }, select: { name: true } }))?.name ?? "" : "",
                contractorId: str(b.contractorId) ?? null,
                probationEndDate: str(b.probationEndDate) ? new Date(b.probationEndDate) : null,
                overtimeEligible,
                overtimeThresholdHours: overtimeThreshold,
                createdBy: req.user?.email || "HR",
                ...text,
            },
        });

        // A contract worker's own agreed monthly rate becomes their pay structure.
        const monthlyRate = Number(String(b.monthlyRate ?? "").replace(/[^\d.]/g, ""));
        const hourlyRate = Number(String(b.hourlyRate ?? "").replace(/[^\d.]/g, ""));
        if (employmentType === "CONTRACTOR_LABOR" && hourlyRate > 0) {
            // Paid per hour beyond the regular day at this worker's own rate: overtime is switched on for them.
            await prisma.employee.update({
                where: { EMPNO: empno },
                data: { hourlyRate, overtimeEligible: true, overtimeThresholdHours: overtimeThreshold ?? 8 },
            });
        }
        if (employmentType === "CONTRACTOR_LABOR" && monthlyRate > 0) {
            await setContractorWorkerRate(empno, monthlyRate, { userId: req.user?.id, actorLabel: req.user?.email || "HR" });
            await prisma.employee.update({ where: { EMPNO: empno }, data: { ctcPA: String(Math.round(monthlyRate * 12)) } });
        }

        // eSSL link: this PIN now resolves to the new employee on every device.
        if (biometricCode) {
            await prisma.biometricEnrollment.upsert({
                where: { deviceSerial_deviceUserId: { deviceSerial: "", deviceUserId: biometricCode } },
                create: { deviceSerial: "", deviceUserId: biometricCode, employeeId: empno, createdBy: req.user?.email ?? null },
                update: { employeeId: empno, isActive: true },
            });
            // The new person is put on the terminal too, unless it already has that code.
            await queueTerminalAdd(biometricCode, name, null);
        }

        // Optional login, same rules as onboarding approval.
        let login: { email: string; role: string; tempPassword: string } | null = null;
        if (level) {
            const loginEmail = str(b.loginEmail)?.toLowerCase()
                || await generateCompanyEmail(name, async (e) => !!(await prisma.user.findUnique({ where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email: e } } })));
            if (await prisma.user.findUnique({ where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email: loginEmail } } })) {
                return res.status(409).json({ success: false, message: `Employee added, but a login already exists for ${loginEmail}. Add the login from Account Access.`, data: employee });
            }
            const tempPassword = crypto.randomBytes(9).toString("base64url");
            await prisma.user.create({
                data: {
                    employee_id: empno,
                    department_id: resolveDepartmentId(department),
                    username: name,
                    email: loginEmail,
                    password_hash: await bcrypt.hash(tempPassword, 10),
                    role: LEVEL_TO_ROLE[level],
                },
            });
            login = { email: loginEmail, role: level, tempPassword };
            await syncLoginNumber(empno).catch(() => null);
        }

        // Punches the device sent before this person existed are attributed and folded now.
        // Done after the answer is sent: reading old punches can take a while and the person saving should not wait for it.
        const reconciled: { reResolved: number; foldedDays: number } | null = null;
        if (biometricCode) void reconcile({ deviceUserId: biometricCode }).catch((e) => console.error("[employee.create] biometric reconcile failed:", e));

        await AuditService.logAction({
            userId: req.user?.id,
            action: "Added Employee Manually",
            moduleName: "EmployeeMaster",
            recordId: empno,
            targetEmpno: empno,
            entityType: "Employee",
            entityId: empno,
            newValue: { employee, biometricCode: biometricCode ?? null, loginCreated: !!login, level: level ?? null },
            ipAddress: req.ip,
            userAgent: req.headers["user-agent"],
        });

        return res.status(201).json({
            success: true,
            message: `${name} added as ${empno}${biometricCode ? ` and linked to biometric code ${biometricCode}` : ""}.`,
            data: employee,
            biometricCode: biometricCode ?? null,
            login,
            reconciled,
        });
    } catch (error) {
        console.error("Create employee error:", error);
        return res.status(500).json({ success: false, message: "Could not add the employee." });
    }
};

// GET /employees/filter-options - values for the Employee Master filters, taken from the data itself.
export const getEmployeeFilterOptions = async (_req: AuthRequest, res: Response) => {
    const places = await prisma.employee.findMany({ where: { deletedAt: null }, select: { presentCity: true, presentState: true, presentPincode: true, permanentCity: true, permanentState: true, permanentPincode: true } });
    const uniq = (xs: (string | null)[]) => [...new Set(xs.map((x) => (x ?? "").trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    const pinsByCity: Record<string, string[]> = {};
    for (const p of places) for (const [c, z] of [[p.presentCity, p.presentPincode], [p.permanentCity, p.permanentPincode]] as const) {
        if (c && z) (pinsByCity[c.trim().toLowerCase()] ??= []).includes(z.trim()) || pinsByCity[c.trim().toLowerCase()].push(z.trim());
    }
    const [designations, departments, classes, contractors] = await Promise.all([
        prisma.employee.findMany({ where: { deletedAt: null, designation: { not: null } }, select: { designation: true }, distinct: ["designation"], orderBy: { designation: "asc" } }),
        prisma.employee.findMany({ where: { deletedAt: null, department: { not: "" } }, select: { department: true }, distinct: ["department"], orderBy: { department: "asc" } }),
        prisma.employee.findMany({ where: { deletedAt: null }, select: { employeeClass: true }, distinct: ["employeeClass"] }),
        prisma.contractor.findMany({ where: { deletedAt: null, isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    ]);
    return res.status(200).json({
        success: true,
        data: {
            departments: departments.map((d) => d.department).filter(Boolean),
            designations: designations.map((d) => d.designation).filter(Boolean),
            addresses: { cities: uniq(places.flatMap((p) => [p.presentCity, p.permanentCity])), states: uniq(places.flatMap((p) => [p.presentState, p.permanentState])), pinsByCity },
            employeeClasses: classes.map((c) => c.employeeClass).filter(Boolean),
            companies: [{ value: "sukhakarta", label: `${companyName}` }, ...contractors.map((c) => ({ value: `contractor:${c.id}`, label: c.name }))],
            levels: [
                { value: "JUNIOR", label: "Junior" },
                { value: "MANAGER", label: "Manager" },
                { value: "SENIOR", label: "Senior" },
            ],
        },
    });
};

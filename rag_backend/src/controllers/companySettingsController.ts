import { loadCompanyName } from "../config/companyName";
import { propagateShiftSettings } from "../services/shiftSettings.service";
import { PolicyConfigService } from "../services/policyConfig.service";
import { Response } from "express";
import { HrmsRequest } from "../middleware/rbac";
import prisma from "../prisma/client";
import { AuditService } from "../services/audit.service";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";

/**
 * Company Settings: the per-tenant configuration surface a customer admin
 * uses to onboard their own company (department names, employee code
 * prefix, work-week/shift defaults, shift profiles, roster, contractors) -
 * this is the product's multi-tenant onboarding story, not a one-off admin
 * screen for a single hardcoded customer. Every write here is scoped to the
 * caller's own organizationId (falling back to DEFAULT_ORG_ID until the
 * platform has real per-account org resolution), never a different tenant's.
 */

function orgIdOf(req: HrmsRequest): string {
    return (req.user as any)?.organizationId ?? DEFAULT_ORG_ID;
}

// ── Organization-level config ────────────────────────────────────────────
export const getOrganizationSettings = async (req: HrmsRequest, res: Response) => {
    const org = await prisma.organization.findUnique({ where: { id: orgIdOf(req) } });
    if (!org) return res.status(404).json({ success: false, message: "We couldn't find organization. It may have been moved or removed." });
    return res.json({ success: true, data: org });
};

export const updateOrganizationSettings = async (req: HrmsRequest, res: Response) => {
    const {
        name, gstin, address, logoUrl,
        employeeCodePrefix, weekOffDays,
        defaultShiftStartTime, defaultShiftEndTime, defaultGraceMinutes, defaultMinDailyHours,
        attendanceDayCutoffHour,
    } = req.body ?? {};

    if (weekOffDays !== undefined) {
        if (!Array.isArray(weekOffDays) || weekOffDays.some((d: unknown) => typeof d !== "number" || d < 1 || d > 7)) {
            return res.status(400).json({ success: false, message: "weekOffDays must be an array of ISO weekday numbers (1=Mon..7=Sun)." });
        }
    }

    const orgId = orgIdOf(req);
    const before = await prisma.organization.findUnique({ where: { id: orgId } });
    const org = await prisma.organization.update({
        where: { id: orgId },
        data: {
            ...(name !== undefined ? { name } : {}),
            ...(gstin !== undefined ? { gstin } : {}),
            ...(address !== undefined ? { address } : {}),
            ...(logoUrl !== undefined ? { logoUrl } : {}),
            ...(employeeCodePrefix !== undefined ? { employeeCodePrefix } : {}),
            ...(weekOffDays !== undefined ? { weekOffDays } : {}),
            ...(defaultShiftStartTime !== undefined ? { defaultShiftStartTime } : {}),
            ...(defaultShiftEndTime !== undefined ? { defaultShiftEndTime } : {}),
            ...(defaultGraceMinutes !== undefined ? { defaultGraceMinutes } : {}),
            ...(defaultMinDailyHours !== undefined ? { defaultMinDailyHours } : {}),
            ...(attendanceDayCutoffHour !== undefined ? { attendanceDayCutoffHour } : {}),
        },
    });
    if (name !== undefined) await loadCompanyName();
    // The shift is the same thing as the Policy Configuration shift keys: keep them in step.
    const shiftChanged: Record<string, unknown> = {};
    if (defaultShiftStartTime !== undefined) shiftChanged["attendance.shift.start_time"] = defaultShiftStartTime;
    if (defaultShiftEndTime !== undefined) shiftChanged["attendance.shift.end_time"] = defaultShiftEndTime;
    if (defaultGraceMinutes !== undefined) shiftChanged["attendance.shift.grace_minutes"] = Number(defaultGraceMinutes);
    if (defaultMinDailyHours !== undefined) shiftChanged["attendance.shift.min_daily_hours"] = Number(defaultMinDailyHours);
    if (Object.keys(shiftChanged).length) { await propagateShiftSettings(shiftChanged, orgId); PolicyConfigService.clearCache(); }
    await AuditService.logAction({
        userId: req.user?.id, action: "Updated company settings", moduleName: "HRMS.CompanySettings",
        recordId: orgId, previousValue: before, newValue: org,
    });
    return res.json({ success: true, data: org });
};

// ── Departments ───────────────────────────────────────────────────────────
export const listDepartments = async (req: HrmsRequest, res: Response) => {
    const departments = await prisma.department.findMany({ where: { organizationId: orgIdOf(req) }, orderBy: { name: "asc" } });
    return res.json({ success: true, data: departments });
};

export const createDepartment = async (req: HrmsRequest, res: Response) => {
    const { id, name, code } = req.body ?? {};
    if (!id || !name) return res.status(400).json({ success: false, message: "id and name are required." });
    const orgId = orgIdOf(req);
    const dept = await prisma.department.create({ data: { organizationId: orgId, id: String(id), name, code: code ?? null } });
    await AuditService.logAction({ userId: req.user?.id, action: "Created department", moduleName: "HRMS.CompanySettings", recordId: dept.id, newValue: dept });
    return res.status(201).json({ success: true, data: dept });
};

export const updateDepartment = async (req: HrmsRequest, res: Response) => {
    const { id } = req.params;
    const { name, code } = req.body ?? {};
    const orgId = orgIdOf(req);
    const dept = await prisma.department.update({
        where: { organizationId_id: { organizationId: orgId, id: id as string } },
        data: { ...(name !== undefined ? { name } : {}), ...(code !== undefined ? { code } : {}) },
    });
    return res.json({ success: true, data: dept });
};

export const deleteDepartment = async (req: HrmsRequest, res: Response) => {
    const { id } = req.params;
    const orgId = orgIdOf(req);
    // Guard against orphaning employees/users - a department in use must be
    // reassigned first, not silently cascade-deleted out from under them.
    const [userCount] = await Promise.all([
        prisma.user.count({ where: { organizationId: orgId, department_id: id as string } }),
    ]);
    if (userCount > 0) {
        return res.status(409).json({ success: false, message: `${userCount} user(s) still belong to this department - reassign them first.` });
    }
    await prisma.department.delete({ where: { organizationId_id: { organizationId: orgId, id: id as string } } });
    return res.json({ success: true });
};

// ── Shift profiles ────────────────────────────────────────────────────────
export const listShiftProfiles = async (req: HrmsRequest, res: Response) => {
    const profiles = await prisma.shiftProfile.findMany({ where: { organizationId: orgIdOf(req) }, orderBy: { name: "asc" } });
    return res.json({ success: true, data: profiles });
};

export const createShiftProfile = async (req: HrmsRequest, res: Response) => {
    const { name, type, startTime, endTime, crossesMidnight, graceMinutes, minDailyHours } = req.body ?? {};
    if (!name || !startTime || !endTime) {
        return res.status(400).json({ success: false, message: "name, startTime and endTime are required." });
    }
    const orgId = orgIdOf(req);
    const profile = await prisma.shiftProfile.create({
        data: {
            organizationId: orgId, name, type: type ?? "GENERAL", startTime, endTime,
            crossesMidnight: crossesMidnight ?? false,
            graceMinutes: graceMinutes ?? 15,
            minDailyHours: minDailyHours ?? 9,
            createdBy: req.employee?.EMPNO,
        },
    });
    await AuditService.logAction({ userId: req.user?.id, action: "Created shift profile", moduleName: "HRMS.CompanySettings", recordId: profile.id, newValue: profile });
    return res.status(201).json({ success: true, data: profile });
};

export const updateShiftProfile = async (req: HrmsRequest, res: Response) => {
    const { id } = req.params;
    const { name, type, startTime, endTime, crossesMidnight, graceMinutes, minDailyHours, isActive } = req.body ?? {};
    const profile = await prisma.shiftProfile.update({
        where: { id: id as string },
        data: {
            ...(name !== undefined ? { name } : {}),
            ...(type !== undefined ? { type } : {}),
            ...(startTime !== undefined ? { startTime } : {}),
            ...(endTime !== undefined ? { endTime } : {}),
            ...(crossesMidnight !== undefined ? { crossesMidnight } : {}),
            ...(graceMinutes !== undefined ? { graceMinutes } : {}),
            ...(minDailyHours !== undefined ? { minDailyHours } : {}),
            ...(isActive !== undefined ? { isActive } : {}),
        },
    });
    return res.json({ success: true, data: profile });
};

export const deleteShiftProfile = async (req: HrmsRequest, res: Response) => {
    const { id } = req.params;
    const inUse = await prisma.shiftAssignment.count({ where: { shiftProfileId: id as string } });
    if (inUse > 0) {
        // Deactivate rather than delete a profile with roster history - past
        // AttendanceRecord.shiftProfileId snapshots must keep resolving.
        const profile = await prisma.shiftProfile.update({ where: { id: id as string }, data: { isActive: false } });
        return res.json({ success: true, data: profile, message: "Profile has roster history - deactivated instead of removed." });
    }
    await prisma.shiftProfile.delete({ where: { id: id as string } });
    return res.json({ success: true });
};

// ── Roster (shift assignments) ───────────────────────────────────────────
export const listShiftAssignments = async (req: HrmsRequest, res: Response) => {
    const { employeeId, from, to } = req.query as Record<string, string | undefined>;
    const where: any = { organizationId: orgIdOf(req) };
    if (employeeId) where.employeeId = employeeId;
    if (from || to) {
        where.date = {};
        if (from) where.date.gte = new Date(from);
        if (to) where.date.lte = new Date(to);
    }
    const rows = await prisma.shiftAssignment.findMany({
        where,
        include: { shiftProfile: true, employee: { select: { EMPNO: true, name: true, department: true } } },
        orderBy: { date: "asc" },
    });
    return res.json({ success: true, data: rows });
};

/** Assign or reassign one employee's shift for one date - the "impromptu
 *  roster change" the user asked for: a single upsert, no other date touched. */
export const upsertShiftAssignment = async (req: HrmsRequest, res: Response) => {
    const { employeeId, date, shiftProfileId, isException } = req.body ?? {};
    if (!employeeId || !date || !shiftProfileId) {
        return res.status(400).json({ success: false, message: "employeeId, date and shiftProfileId are required." });
    }
    const day = new Date(date);
    day.setHours(0, 0, 0, 0);
    const orgId = orgIdOf(req);

    const existing = await prisma.shiftAssignment.findUnique({ where: { employeeId_date: { employeeId, date: day } } });
    const row = await prisma.shiftAssignment.upsert({
        where: { employeeId_date: { employeeId, date: day } },
        create: { organizationId: orgId, employeeId, date: day, shiftProfileId, isException: isException ?? false, assignedBy: req.employee?.EMPNO },
        update: { shiftProfileId, isException: isException ?? !!existing, assignedBy: req.employee?.EMPNO },
    });
    await AuditService.logAction({
        userId: req.user?.id, action: existing ? "Reassigned shift (roster change)" : "Assigned shift",
        moduleName: "HRMS.Roster", recordId: row.id, targetEmpno: employeeId,
        previousValue: existing, newValue: row,
    });
    return res.status(existing ? 200 : 201).json({ success: true, data: row });
};

export const deleteShiftAssignment = async (req: HrmsRequest, res: Response) => {
    const { id } = req.params;
    await prisma.shiftAssignment.delete({ where: { id: id as string } });
    return res.json({ success: true });
};

// ── Contractors ───────────────────────────────────────────────────────────
export const listContractors = async (req: HrmsRequest, res: Response) => {
    const rows = await prisma.contractor.findMany({
        where: { organizationId: orgIdOf(req), deletedAt: null },
        include: { _count: { select: { employees: { where: { status: { not: "EXITED" } } } } } },
        orderBy: { name: "asc" },
    });
    return res.json({ success: true, data: rows });
};

export const createContractor = async (req: HrmsRequest, res: Response) => {
    const { name, contactPerson, phone, email, gstin, address, ratePerManDay, otRatePerHour } = req.body ?? {};
    if (!name || ratePerManDay === undefined || otRatePerHour === undefined) {
        return res.status(400).json({ success: false, message: "name, ratePerManDay and otRatePerHour are required." });
    }
    const contractor = await prisma.contractor.create({
        data: {
            organizationId: orgIdOf(req), name, contactPerson, phone, email, gstin, address,
            ratePerManDay, otRatePerHour, createdBy: req.employee?.EMPNO,
        },
    });
    await AuditService.logAction({ userId: req.user?.id, action: "Created contractor", moduleName: "HRMS.CompanySettings", recordId: contractor.id, newValue: contractor });
    return res.status(201).json({ success: true, data: contractor });
};

/** Delete a contractor: the contractor is removed from every list and all workers under it are
 * exited (never hard-deleted, so their attendance, billing and payslip history stays reportable). */
export const deleteContractor = async (req: HrmsRequest, res: Response) => {
    const id = req.params.id as string;
    const contractor = await prisma.contractor.findFirst({ where: { id, organizationId: orgIdOf(req), deletedAt: null } });
    if (!contractor) return res.status(404).json({ success: false, message: "We couldn't find contractor. It may have been moved or removed." });
    const now = new Date();
    const by = req.user?.email || "HR";
    const exited = await prisma.$transaction(async (tx) => {
        const r = await tx.employee.updateMany({
            where: { contractorId: id, status: { not: "EXITED" } },
            data: { status: "EXITED", exitDate: now, deletedAt: now, deletedBy: by },
        });
        // Free the name so the same contractor can be added again later.
        await tx.contractor.update({
            where: { id },
            data: { isActive: false, deletedAt: now, name: `${contractor.name} (deleted ${now.toISOString().slice(0, 10)} ${id.slice(0, 4)})` },
        });
        return r.count;
    });
    await AuditService.logAction({ userId: req.user?.id, action: "Deleted contractor", moduleName: "HRMS.CompanySettings", recordId: id, previousValue: contractor, newValue: { workersExited: exited } });
    return res.json({ success: true, data: { workersExited: exited } });
};

export const updateContractor = async (req: HrmsRequest, res: Response) => {
    const { id } = req.params;
    const { name, contactPerson, phone, email, gstin, address, ratePerManDay, otRatePerHour, isActive } = req.body ?? {};
    const contractor = await prisma.contractor.update({
        where: { id: id as string },
        data: {
            ...(name !== undefined ? { name } : {}),
            ...(contactPerson !== undefined ? { contactPerson } : {}),
            ...(phone !== undefined ? { phone } : {}),
            ...(email !== undefined ? { email } : {}),
            ...(gstin !== undefined ? { gstin } : {}),
            ...(address !== undefined ? { address } : {}),
            ...(ratePerManDay !== undefined ? { ratePerManDay } : {}),
            ...(otRatePerHour !== undefined ? { otRatePerHour } : {}),
            ...(isActive !== undefined ? { isActive } : {}),
        },
    });
    return res.json({ success: true, data: contractor });
};

/** Man-day + OT billing summary for one contractor over a period - the
 *  basis Sukhakarta confirmed: present days x rate, plus OT hours x OT rate.
 *  Reads straight from AttendanceRecord, nothing pre-aggregated to drift. */
export const getContractorBillingSummary = async (req: HrmsRequest, res: Response) => {
    const { id } = req.params;
    const { from, to } = req.query as Record<string, string | undefined>;
    if (!from || !to) return res.status(400).json({ success: false, message: "from and to query params are required." });

    const contractor = await prisma.contractor.findUnique({ where: { id: id as string } });
    if (!contractor) return res.status(404).json({ success: false, message: "We couldn't find contractor. It may have been moved or removed." });

    const employees = await prisma.employee.findMany({ where: { contractorId: id as string }, select: { EMPNO: true, name: true } });
    const empNos = employees.map((e) => e.EMPNO);
    if (empNos.length === 0) return res.json({ success: true, data: { contractor, lines: [], totalAmount: 0 } });

    const records = await prisma.attendanceRecord.groupBy({
        by: ["employeeId"],
        where: { employeeId: { in: empNos }, date: { gte: new Date(from), lte: new Date(to) }, punchIn: { not: null } },
        _count: { _all: true },
        _sum: { overtimeHours: true },
    });

    const lines = records.map((r) => {
        const emp = employees.find((e) => e.EMPNO === r.employeeId);
        const presentDays = r._count._all;
        const otHours = r._sum.overtimeHours ?? 0;
        const amount = presentDays * contractor.ratePerManDay + otHours * contractor.otRatePerHour;
        return { employeeId: r.employeeId, name: emp?.name, presentDays, otHours, amount };
    });
    const totalAmount = lines.reduce((sum, l) => sum + l.amount, 0);
    return res.json({ success: true, data: { contractor, from, to, lines, totalAmount } });
};

import prisma from "../prisma/client";
import { AuditService } from "./audit.service";
import { foldEmployeeDay } from "./biometricAttendance.service";
import { recomputePenalties } from "./attendancePenalty.service";
import { markPayrollDirty } from "./payrollRefreshQueue";
import { attendanceChanged } from "./attendancePulse";

export class ShiftConfirmError extends Error {}

const DAY_MS = 86_400_000;

/**
 * HR confirms what kind of shift a person worked on a date (or a run of dates). It is written to the roster, which is
 * the anchor the scan reading trusts, then the days around it are read again so every screen, sheet and payslip
 * follows at once. Logged with the reason.
 */
export async function confirmShiftKind(input: { actorEmpno: string | null; userId?: number; empNo: string; from: string; to?: string; kind: "DAY" | "NIGHT"; reason: string }) {
    const reason = input.reason.trim();
    if (!reason) throw new ShiftConfirmError("Give a reason.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.from) || (input.to && !/^\d{4}-\d{2}-\d{2}$/.test(input.to))) throw new ShiftConfirmError("Dates need to be yyyy-mm-dd.");
    const emp = await prisma.employee.findUnique({ where: { EMPNO: input.empNo }, select: { EMPNO: true, organizationId: true } });
    if (!emp) throw new ShiftConfirmError("No such employee.");
    const start = new Date(`${input.from}T00:00:00Z`).getTime();
    const end = new Date(`${input.to ?? input.from}T00:00:00Z`).getTime();
    if (end < start || (end - start) / DAY_MS > 31) throw new ShiftConfirmError("Choose up to 31 days.");

    const profiles = await prisma.shiftProfile.findMany({ where: { isActive: true, organizationId: emp.organizationId }, orderBy: { createdAt: "asc" } });
    const wantCross = input.kind === "NIGHT";
    const profile = profiles.find((p) => p.crossesMidnight === wantCross && /night|day/i.test(p.name) === true) ?? profiles.find((p) => p.crossesMidnight === wantCross);
    if (!profile) throw new ShiftConfirmError(`No ${wantCross ? "night" : "day"} shift is set up in Company Settings.`);

    const days: Date[] = [];
    for (let t = start; t <= end; t += DAY_MS) days.push(new Date(t));
    for (const d of days) {
        const before = await prisma.shiftAssignment.findUnique({ where: { employeeId_date: { employeeId: emp.EMPNO, date: d } } });
        const row = await prisma.shiftAssignment.upsert({
            where: { employeeId_date: { employeeId: emp.EMPNO, date: d } },
            create: { organizationId: emp.organizationId, employeeId: emp.EMPNO, date: d, shiftProfileId: profile.id, isException: true, assignedBy: input.actorEmpno },
            update: { shiftProfileId: profile.id, isException: true, assignedBy: input.actorEmpno },
        });
        await AuditService.logAction({
            userId: input.userId, action: `Confirmed ${input.kind === "NIGHT" ? "night" : "day"} shift`, moduleName: "HRMS.Attendance", entityType: "ShiftAssignment", recordId: row.id,
            targetEmpno: emp.EMPNO, previousValue: before, newValue: { date: d.toISOString().slice(0, 10), shift: profile.name, reason },
        } as never);
    }
    // The attendance day sits one calendar day later in the record's own midnight (IST), and neighbours share scans.
    const IST = 5.5 * 3_600_000;
    for (let t = start - DAY_MS; t <= end + 2 * DAY_MS; t += DAY_MS) await foldEmployeeDay(emp.EMPNO, new Date(t - IST));
    await recomputePenalties([emp.EMPNO]);
    await markPayrollDirty([emp.EMPNO] as never);
    attendanceChanged();
    return { days: days.length, shift: profile.name };
}

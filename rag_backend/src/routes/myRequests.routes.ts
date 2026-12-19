import { Router, Response } from "express";
import prisma from "../prisma/client";
import { authMiddleware } from "../middleware/authMiddleware";
import { requireAuth, loadEmployeeContext, HrmsRequest } from "../middleware/rbac";
import { AuditService } from "../services/audit.service";
import { computeLeaveDays } from "../services/leaveApplication.service";

/**
 * Changing or withdrawing something you have sent: your own request, and only while nobody has acted on it. Whatever
 * was there before is kept in the audit record, so nothing is lost for a later question.
 */
class Refused extends Error {}
const TOO_LATE = "Someone has already acted on this, so it can no longer be changed.";

const text = (v: unknown, max = 1000): string | undefined => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const money = (v: unknown): number | undefined => { const n = Number(v); return Number.isFinite(n) && n > 0 && n <= 10_000_000 ? Math.round(n * 100) / 100 : undefined; };
const whole = (v: unknown): number | undefined => { const n = Number(v); return Number.isInteger(n) && n > 0 && n < 1000 ? n : undefined; };

interface Kind {
    entity: string;
    /** The record, only if it is this person's and untouched. */
    find: (id: string, me: string) => Promise<Record<string, any>>;
    /** Which answers may be changed, and how each is read from the request. */
    fields: Record<string, (v: unknown) => unknown>;
    update: (id: string, me: string, data: Record<string, unknown>) => Promise<unknown>;
    remove: (row: Record<string, any>, me: string) => Promise<unknown>;
}

function mine<T extends Record<string, any>>(row: T | null, owner: string | null | undefined, me: string, open: boolean): T {
    if (!row || owner !== me) throw new Refused("We couldn't find that request. It may have been moved or removed.");
    if (!open) throw new Refused(TOO_LATE);
    return row;
}

/** A department head's approval already counts: the claim they saw must not change under them. */
const passedByHead = async (claimId: string) =>
    !!(await prisma.auditLog.findFirst({ where: { entityId: claimId, action: "Department head approved reimbursement" }, select: { id: true } }));

const KINDS: Record<string, Kind> = {
    leave: {
        entity: "LeaveApplication",
        find: async (id, me) => {
            const r = await prisma.leaveApplication.findUnique({ where: { id } });
            return mine(r, r?.employeeId, me, r?.status === "PENDING");
        },
        fields: { reason: (v) => text(v) },
        update: (id, me, data) => prisma.leaveApplication.update({ where: { id, employeeId: me, status: "PENDING" }, data }),
        // Withdrawn leave is kept as Cancelled, and the days it held come back.
        remove: (row, me) =>
            prisma.$transaction(async (tx) => {
                await tx.leaveApplication.update({ where: { id: row.id, employeeId: me, status: "PENDING" }, data: { status: "CANCELLED", decidedAt: new Date() } });
                const days = computeLeaveDays(row.startDate, row.endDate, row.halfDay);
                await tx.leaveBalance.updateMany({ where: { employeeId: me, leaveType: row.leaveType, pending: { gte: days } }, data: { pending: { decrement: days } } });
                if (row.compOffCreditId) await tx.compOffCredit.updateMany({ where: { id: row.compOffCreditId, usedInApplicationId: row.id }, data: { status: "CREDITED", usedInApplicationId: null } });
                if (row.approvalRequestId) await tx.approvalRequest.updateMany({ where: { id: row.approvalRequestId, status: "PENDING" }, data: { status: "REJECTED" } });
            }),
    },
    claim: {
        entity: "Reimbursement",
        find: async (id, me) => {
            const r = await prisma.reimbursement.findUnique({ where: { id } });
            return mine(r, r?.employeeId, me, r?.status === "PENDING_APPROVAL" && !(await passedByHead(id)));
        },
        fields: { amount: money, description: (v) => text(v) },
        // A changed claim needs its claim sheet made again.
        update: (id, me, data) => prisma.reimbursement.update({ where: { id, employeeId: me, status: "PENDING_APPROVAL" }, data: { ...data, pdfUrl: null } }),
        remove: (row, me) => prisma.reimbursement.delete({ where: { id: row.id, employeeId: me, status: "PENDING_APPROVAL" } }),
    },
    issue: {
        entity: "Grievance",
        find: async (id, me) => {
            const r = await prisma.grievance.findUnique({ where: { id } });
            return mine(r, r?.employeeId, me, r?.status === "OPEN");
        },
        fields: { subject: (v) => text(v, 200), description: (v) => text(v, 4000) },
        update: (id, me, data) => prisma.grievance.update({ where: { id, employeeId: me, status: "OPEN" }, data }),
        remove: (row, me) => prisma.grievance.delete({ where: { id: row.id, employeeId: me, status: "OPEN" } }),
    },
    "late-stay": {
        entity: "LateStayGrace",
        find: async (id, me) => {
            const r = await prisma.lateStayGrace.findUnique({ where: { id } });
            return mine(r, r?.employeeId, me, r?.status === "PENDING");
        },
        fields: { reason: (v) => text(v, 500) },
        update: (id, me, data) => prisma.lateStayGrace.update({ where: { id, employeeId: me, status: "PENDING" }, data }),
        remove: (row, me) => prisma.lateStayGrace.delete({ where: { id: row.id, employeeId: me, status: "PENDING" } }),
    },
    regularisation: {
        entity: "AttendanceRegularisation",
        find: async (id, me) => {
            const r = await prisma.attendanceRegularisation.findUnique({ where: { id } });
            return mine(r, r?.employeeId, me, r?.status === "PENDING");
        },
        fields: { note: (v) => text(v, 500) },
        update: (id, me, data) => prisma.attendanceRegularisation.update({ where: { id, employeeId: me, status: "PENDING" }, data }),
        remove: (row, me) => prisma.attendanceRegularisation.delete({ where: { id: row.id, employeeId: me, status: "PENDING" } }),
    },
    requisition: {
        entity: "ManpowerRequisition",
        find: async (id, me) => {
            const r = await prisma.manpowerRequisition.findUnique({ where: { id } });
            return mine(r, r?.raisedBy, me, r?.status === "PENDING_HR");
        },
        fields: { designation: (v) => text(v, 200), vacancies: whole, reasonDetail: (v) => text(v), requiredBy: (v) => text(v, 20) },
        update: (id, me, data) => prisma.manpowerRequisition.update({ where: { id, raisedBy: me, status: "PENDING_HR" }, data }),
        remove: (row, me) => prisma.manpowerRequisition.delete({ where: { id: row.id, raisedBy: me, status: "PENDING_HR" } }),
    },
};

async function record(req: HrmsRequest, kind: Kind, id: string, me: string, action: string, before: unknown, after?: unknown) {
    await AuditService.logAction({
        userId: req.user?.id, action, moduleName: "Requests", recordId: id, targetEmpno: me,
        entityType: kind.entity, entityId: id, previousValue: before, newValue: after, ipAddress: req.ip, userAgent: req.headers["user-agent"],
    });
    // Whoever was asked to act on it no longer has anything to do.
    if (action.startsWith("Withdrew")) await prisma.notification.updateMany({ where: { relatedEntityId: id, requiresAction: true, actionTakenAt: null }, data: { actionTakenAt: new Date() } });
}

async function handle(req: HrmsRequest, res: Response, work: (kind: Kind, id: string, me: string) => Promise<void>) {
    const kind = KINDS[String(req.params.kind)];
    const me = req.employee?.EMPNO;
    if (!kind) return res.status(404).json({ success: false, message: "Not found." });
    if (!me) return res.status(400).json({ success: false, message: "No employee record is linked to this account." });
    try {
        await work(kind, String(req.params.id), me);
        return res.json({ success: true });
    } catch (e: any) {
        if (e instanceof Refused) return res.status(409).json({ success: false, message: e.message });
        // The record changed between the check and the write: someone acted on it just now.
        if (e?.code === "P2025") return res.status(409).json({ success: false, message: TOO_LATE });
        console.error("[my-requests]", e);
        return res.status(500).json({ success: false, message: "Could not change the request." });
    }
}

const router = Router();
router.use(authMiddleware, requireAuth, loadEmployeeContext);

router.patch("/:kind/:id", (req: HrmsRequest, res) =>
    handle(req, res, async (kind, id, me) => {
        const before = await kind.find(id, me);
        const data: Record<string, unknown> = {};
        for (const [name, read] of Object.entries(kind.fields)) {
            if (req.body?.[name] === undefined) continue;
            const value = read(req.body[name]);
            if (value === undefined) throw new Refused("Check what you entered and try again.");
            data[name] = value;
        }
        if (!Object.keys(data).length) throw new Refused("Nothing to change.");
        await kind.update(id, me, data);
        await record(req, kind, id, me, `Changed a sent ${kind.entity}`, Object.fromEntries(Object.keys(data).map((k) => [k, before[k]])), data);
    }),
);

router.delete("/:kind/:id", (req: HrmsRequest, res) =>
    handle(req, res, async (kind, id, me) => {
        const before = await kind.find(id, me);
        await kind.remove(before, me);
        await record(req, kind, id, me, `Withdrew a sent ${kind.entity}`, before);
    }),
);

export default router;

import { Response } from "express";
import { gunzipSync } from "zlib";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";
import { toCsv } from "../utils/csvExport";
import { AuditService } from "../services/audit.service";
import { areaLevelFor, subordinatesOf } from "../utils/areaAccess";

/** What the Area filter on the audit screen means, in terms of the module and entity each row was saved under. */
const AUDIT_AREAS: Record<string, Record<string, unknown>> = {
    corrections: { OR: [{ entityType: "AttendanceRegularisation" }, { action: { contains: "regularis", mode: "insensitive" } }, { action: { contains: "correction", mode: "insensitive" } }] },
    attendance: { moduleName: { in: ["HRMS.Attendance", "Attendance"] } },
    leave: { moduleName: "HRMS.Leave" },
    payroll: { moduleName: { in: ["HRMS.Payroll", "HRMS.SalaryStructure", "SalaryProposal", "HRMS.Reimbursement"] } },
    employees: { moduleName: { in: ["EmployeeMaster", "HRMS.Employee", "HRMS.Documents"] } },
    access: { moduleName: { in: ["AccessControl", "Access", "Auth.AccountAccess"] } },
    signin: { moduleName: "Authentication" },
    approvals: { moduleName: { in: ["Decisions", "HRMS.ApprovalWorkflow"] } },
    exports: { moduleName: "Exports" },
};

const MAX_PAGE_SIZE = 200;
const DEFAULT_PAGE_SIZE = 50;
const EXPORT_ROW_CAP = 50000;

/**
 * Builds the shared filter set for /audit. Visibility itself (who may see
 * which `targetEmpno` rows) is enforced by the `audit_logs_select` RLS
 * policy on the RLS-bound client (`req.db`, see rlsContext.ts) - this only
 * narrows within whatever the caller is already allowed to see.
 */
function buildWhereClause(query: AuthRequest["query"]) {
    const { actor, targetEmpno, department, module, entityType, field, action, startDate, endDate, q, area } = query;

    const whereClause: Record<string, unknown> = {};

    const areaRule = AUDIT_AREAS[String(area ?? "")];
    const and: Record<string, unknown>[] = [];
    if (areaRule) and.push(areaRule);
    if (actor) {
        whereClause.employeeName = { contains: String(actor), mode: "insensitive" };
    }
    if (targetEmpno) {
        whereClause.targetEmpno = String(targetEmpno);
    }
    if (department) {
        whereClause.department = { equals: String(department), mode: "insensitive" };
    }
    if (module) {
        whereClause.moduleName = { equals: String(module), mode: "insensitive" };
    }
    if (entityType) {
        whereClause.entityType = { equals: String(entityType), mode: "insensitive" };
    }
    if (field) {
        whereClause.fieldName = { equals: String(field), mode: "insensitive" };
    }
    if (action) {
        whereClause.action = { contains: String(action), mode: "insensitive" };
    }
    if (startDate || endDate) {
        const createdAt: Record<string, Date> = {};
        if (startDate) createdAt.gte = new Date(String(startDate));
        if (endDate) {
            const end = new Date(String(endDate));
            end.setHours(23, 59, 59, 999);
            createdAt.lte = end;
        }
        whereClause.createdAt = createdAt;
    }
    if (q) {
        // Free-text search across the row's own metadata fields. Does not
        // reach into previousValue/newValue - that needs a JSON-content
        // search, deferred (raw SQL against the RLS-wrapped client needs its
        // own verification pass; not worth the risk for a first cut).
        const term = String(q);
        whereClause.OR = [
            { action: { contains: term, mode: "insensitive" } },
            { moduleName: { contains: term, mode: "insensitive" } },
            { fieldName: { contains: term, mode: "insensitive" } },
            { entityId: { contains: term, mode: "insensitive" } },
            { recordId: { contains: term, mode: "insensitive" } },
            { employeeName: { contains: term, mode: "insensitive" } },
        ];
    }

    if (and.length) whereClause.AND = and;
    return whereClause;
}

/**
 * Who may read which rows. The database policy cannot be relied on (the app connects with a role that bypasses it), so the
 * rule is applied here: whoever holds the Audit Log module reads everything; everyone else reads only what they did and
 * what concerns them or the people below them.
 */
async function visibleTo(req: AuthRequest): Promise<Record<string, unknown> | null> {
    if (await areaLevelFor(req as never, "audit_log")) return null;
    const me = String(req.user?.employee_id ?? req.user?.empno ?? "");
    const mine = me ? [me, ...(await subordinatesOf(me))] : [];
    const or: Record<string, unknown>[] = [{ targetEmpno: { in: mine } }];
    if (req.user?.id) or.push({ userId: req.user.id });
    return { OR: or };
}
async function scopedWhere(req: AuthRequest): Promise<Record<string, unknown>> {
    const where = buildWhereClause(req.query);
    const vis = await visibleTo(req);
    return vis ? { AND: [where, vis] } : where;
}

export const getAuditLogs = async (req: AuthRequest, res: Response) => {
    const db = req.db ?? prisma;
    try {
        const whereClause = await scopedWhere(req);

        const limit = Math.min(Number(req.query.limit) || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE);
        const offset = Math.max(Number(req.query.offset) || 0, 0);

        const [logs, total] = await Promise.all([
            db.auditLog.findMany({
                where: whereClause,
                orderBy: { createdAt: "desc" },
                take: limit,
                skip: offset,
            }),
            db.auditLog.count({ where: whereClause }),
        ]);

        // Show the person's name beside the code: one lookup for the codes on this page.
        const codes = [...new Set(logs.map((l) => l.targetEmpno).filter(Boolean) as string[])];
        const people = codes.length ? await prisma.employee.findMany({ where: { EMPNO: { in: codes } }, select: { EMPNO: true, name: true } }) : [];
        const nameOf = new Map(people.map((p) => [p.EMPNO, p.name]));
        return res.status(200).json({ logs: logs.map((l) => ({ ...l, targetName: l.targetEmpno ? nameOf.get(l.targetEmpno) ?? null : null })), total, limit, offset });
    } catch (error) {
        console.error("Error fetching audit logs:", error);
        return res.status(500).json({ message: "Server error" });
    }
};

export const exportAuditLogsCsv = async (req: AuthRequest, res: Response) => {
    const db = req.db ?? prisma;
    try {
        const whereClause = await scopedWhere(req);

        const logs = await db.auditLog.findMany({
            where: whereClause,
            orderBy: { createdAt: "desc" },
            take: EXPORT_ROW_CAP,
        });

        const csv = toCsv(
            logs.map((l) => ({
                createdAt: l.createdAt.toISOString(),
                actor: l.employeeName ?? "",
                department: l.department ?? "",
                action: l.action,
                moduleName: l.moduleName,
                entityType: l.entityType ?? "",
                entityId: l.entityId ?? "",
                fieldName: l.fieldName ?? "",
                targetEmpno: l.targetEmpno ?? "",
                recordId: l.recordId ?? "",
                previousValue: l.previousValue ? JSON.stringify(l.previousValue) : "",
                newValue: l.newValue ? JSON.stringify(l.newValue) : "",
            })),
            [
                { key: "createdAt", header: "Date" },
                { key: "actor", header: "Actor" },
                { key: "department", header: "Department" },
                { key: "action", header: "Action" },
                { key: "moduleName", header: "Module" },
                { key: "entityType", header: "Entity Type" },
                { key: "entityId", header: "Entity Id" },
                { key: "fieldName", header: "Field" },
                { key: "targetEmpno", header: "Employee (EMPNO)" },
                { key: "recordId", header: "Record Id" },
                { key: "previousValue", header: "Previous Value" },
                { key: "newValue", header: "New Value" },
            ],
        );

        await AuditService.logAction({
            userId: req.user?.id,
            action: "Exported Audit Log CSV",
            moduleName: "Audit",
            recordId: `count:${logs.length}`,
            ipAddress: req.ip,
            userAgent: req.headers["user-agent"],
        });

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="audit_log_${new Date().toISOString().slice(0, 10)}.csv"`);
        return res.status(200).send(csv);
    } catch (error) {
        console.error("Error exporting audit logs:", error);
        return res.status(500).json({ message: "Server error" });
    }
};

export const getEmployeeTimeline = async (req: AuthRequest, res: Response) => {
    const db = req.db ?? prisma;
    try {
        const { empId } = req.params;

        const vis = await visibleTo(req);
        const about = { OR: [{ targetEmpno: String(empId) }, { recordId: String(empId) }] };
        const logs = await db.auditLog.findMany({
            where: vis ? { AND: [about, vis] } : about,
            orderBy: { createdAt: "desc" },
        });

        return res.status(200).json(logs);
    } catch (error) {
        console.error("Error fetching employee timeline:", error);
        return res.status(500).json({ message: "Server error" });
    }
};

/** The compressed months that have left the live table, newest first. */
export const listAuditArchive = async (req: AuthRequest, res: Response) => {
    if (!(await areaLevelFor(req as never, "audit_log"))) return res.status(403).json({ message: "Only people holding the Audit Log can open the archive." });
    const rows = await prisma.$queryRaw<{ month: string; row_count: number; bytes_before: number; size: number }[]>`SELECT "month", "row_count", "bytes_before", octet_length("data") AS size FROM "audit_log_archive" ORDER BY "month" DESC`;
    return res.json({ months: rows.map((r) => ({ month: r.month, rows: Number(r.row_count), sizeBefore: Number(r.bytes_before), sizeStored: Number(r.size) })) });
};

/** One archived month, unpacked, as a JSON file. */
export const downloadAuditArchive = async (req: AuthRequest, res: Response) => {
    if (!(await areaLevelFor(req as never, "audit_log"))) return res.status(403).json({ message: "Only people holding the Audit Log can open the archive." });
    const month = String(req.params.month);
    if (!/^\d{4}-\d{2}$/.test(month)) return res.status(400).json({ message: "Month needs to look like 2026-05." });
    const rows = await prisma.$queryRaw<{ data: Buffer }[]>`SELECT "data" FROM "audit_log_archive" WHERE "month" = ${month}`;
    if (!rows[0]) return res.status(404).json({ message: "That month is not archived." });
    await AuditService.logAction({ userId: req.user?.id, action: "Opened archived audit month", moduleName: "Audit", recordId: month, ipAddress: req.ip, userAgent: req.headers["user-agent"] });
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="audit_log_${month}.json"`);
    return res.send(gunzipSync(rows[0].data));
};

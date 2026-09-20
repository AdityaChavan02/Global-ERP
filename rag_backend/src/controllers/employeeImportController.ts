import { Response } from "express";
import { Role, EmployeeStatus } from "@prisma/client";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";
import { AuditService } from "../services/audit.service";
import { resolveDepartmentId } from "../utils/departments";
import { wouldCreateManagerCycle } from "./employeeController";
import { reconcile } from "../services/biometricAttendance.service";
import * as bcrypt from "bcrypt";
import crypto from "crypto";

/**
 * Bulk employee import - the mechanism for loading the real {{ORGANIZATION_NAME}} roster
 * (a DigiSME export) into the Employee master in one shot, and the basis
 * for biometric attendance: EMPNO is the key the eSSL device enrolls
 * against, so every imported EMPNO immediately resolves any punches that
 * were waiting on it.
 *
 * POST /api/employees/import   (HR only)
 *   body: {
 *     rows: [{ EMPNO, name, department?, designation?, dateOfJoining?,
 *              status?, grade?, email?, systemRole?, reportingManagerEmpno? }],
 *     createLogins?: boolean,   // make a User row for rows with email + systemRole
 *     dryRun?: boolean          // validate + report, write nothing
 *   }
 *
 * Two passes: upsert every row first (so forward manager references work),
 * then link reporting managers. Idempotent on EMPNO - re-running updates.
 */

interface ImportRow {
    EMPNO?: string;
    name?: string;
    department?: string;
    designation?: string;
    dateOfJoining?: string;
    status?: string;
    grade?: string;
    email?: string;
    systemRole?: string;
    reportingManagerEmpno?: string;
}

const VALID_STATUS = new Set<string>(Object.values(EmployeeStatus));
const VALID_ROLE = new Set<string>(Object.values(Role));

function parseDoj(v?: string): Date | null {
    if (!v) return null;
    const d = new Date(v.length <= 10 ? `${v}T00:00:00Z` : v);
    return isNaN(d.getTime()) ? null : d;
}

export const importEmployees = async (req: AuthRequest, res: Response) => {
    const body = req.body ?? {};
    const rows: ImportRow[] = Array.isArray(body.rows) ? body.rows : [];
    const createLogins = !!body.createLogins;
    const dryRun = !!body.dryRun;
    if (rows.length === 0) {
        return res.status(400).json({ message: "rows[] is required and must be non-empty." });
    }
    if (rows.length > 2000) {
        return res.status(400).json({ message: "Import is capped at 2000 rows per call." });
    }

    const skipped: { EMPNO: string; reason: string }[] = [];
    const created: string[] = [];
    const updated: string[] = [];
    const managersUnresolved: { EMPNO: string; manager: string }[] = [];
    const usersCreated: string[] = [];

    // Normalise + validate. EMPNO is trimmed/uppercased so it matches the
    // device enroll id contract.
    const clean: (Required<Pick<ImportRow, "EMPNO" | "name">> & ImportRow)[] = [];
    const seen = new Set<string>();
    for (const raw of rows) {
        const EMPNO = String(raw.EMPNO ?? "").replace(/\s+/g, "").toUpperCase();
        const name = String(raw.name ?? "").trim();
        if (!EMPNO || !name) {
            skipped.push({ EMPNO: EMPNO || "(blank)", reason: "EMPNO and name are required" });
            continue;
        }
        if (seen.has(EMPNO)) {
            skipped.push({ EMPNO, reason: "duplicate row in file" });
            continue;
        }
        if (raw.status && !VALID_STATUS.has(raw.status)) {
            skipped.push({ EMPNO, reason: `invalid status "${raw.status}"` });
            continue;
        }
        if (raw.systemRole && !VALID_ROLE.has(raw.systemRole)) {
            skipped.push({ EMPNO, reason: `invalid systemRole "${raw.systemRole}"` });
            continue;
        }
        seen.add(EMPNO);
        clean.push({ ...raw, EMPNO, name });
    }

    const existing = new Set(
        (await prisma.employee.findMany({ where: { EMPNO: { in: clean.map((r) => r.EMPNO) } }, select: { EMPNO: true } }))
            .map((e) => e.EMPNO),
    );

    if (dryRun) {
        return res.json({
            dryRun: true,
            willCreate: clean.filter((r) => !existing.has(r.EMPNO)).map((r) => r.EMPNO),
            willUpdate: clean.filter((r) => existing.has(r.EMPNO)).map((r) => r.EMPNO),
            skipped,
        });
    }

    // Pass 1: upsert the employee rows (no manager link yet).
    for (const r of clean) {
        const data = {
            name: r.name,
            ...(r.department !== undefined ? { department: r.department || null } : {}),
            ...(r.designation !== undefined ? { designation: r.designation || null } : {}),
            ...(r.grade !== undefined ? { grade: r.grade || null } : {}),
            ...(r.dateOfJoining !== undefined ? { dateOfJoining: parseDoj(r.dateOfJoining) } : {}),
            ...(r.status ? { status: r.status as EmployeeStatus } : {}),
        };
        try {
            await prisma.employee.upsert({
                where: { EMPNO: r.EMPNO },
                create: { EMPNO: r.EMPNO, ...data, createdBy: req.user?.email ?? "import" },
                update: { ...data, updatedBy: req.user?.email ?? "import" },
            });
            (existing.has(r.EMPNO) ? updated : created).push(r.EMPNO);
        } catch (e) {
            skipped.push({ EMPNO: r.EMPNO, reason: `write failed: ${(e as Error).message}` });
        }
    }

    const now = new Set(
        (await prisma.employee.findMany({ select: { EMPNO: true } })).map((e) => e.EMPNO),
    );

    // Pass 2: reporting-manager links.
    for (const r of clean) {
        if (!r.reportingManagerEmpno) continue;
        const mgr = String(r.reportingManagerEmpno).replace(/\s+/g, "").toUpperCase();
        if (!now.has(mgr)) {
            managersUnresolved.push({ EMPNO: r.EMPNO, manager: mgr });
            continue;
        }
        if (await wouldCreateManagerCycle(r.EMPNO, mgr)) {
            managersUnresolved.push({ EMPNO: r.EMPNO, manager: `${mgr} (would create a cycle)` });
            continue;
        }
        await prisma.employee.update({ where: { EMPNO: r.EMPNO }, data: { reportingManagerId: mgr } });
    }

    // Pass 3: optional logins.
    if (createLogins) {
        for (const r of clean) {
            if (!r.email || !r.systemRole) continue;
            const email = r.email.trim().toLowerCase();
            const clash = await prisma.user.findFirst({ where: { email } });
            if (clash) {
                skipped.push({ EMPNO: r.EMPNO, reason: `login skipped - email ${email} already used` });
                continue;
            }
            await prisma.user.create({
                data: {
                    employee_id: r.EMPNO,
                    department_id: resolveDepartmentId(r.department),
                    username: r.name,
                    email,
                    password_hash: await bcrypt.hash(crypto.randomBytes(12).toString("base64url"), 10),
                    role: r.systemRole as Role,
                },
            });
            usersCreated.push(r.EMPNO);
        }
    }

    // Any punches that were waiting on these EMPNOs now resolve + fold.
    const rec = await reconcile({}).catch((e) => {
        console.error("[employee.import] biometric reconcile failed:", e);
        return { reResolved: 0, foldedDays: 0 };
    });

    await AuditService.logAction({
        userId: req.user?.id,
        action: "Bulk employee import",
        moduleName: "EmployeeMaster",
        newValue: { created: created.length, updated: updated.length, skipped: skipped.length, usersCreated: usersCreated.length, ...rec },
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"],
    });

    return res.json({
        created, updated, skipped, managersUnresolved, usersCreated,
        biometricReconcile: rec,
    });
};

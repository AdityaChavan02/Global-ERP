import { Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";
import { AuditService } from "../services/audit.service";
import { inform } from "../services/seniorOnly.service";
import { resolveApproverCandidates } from "../services/approvalWorkflow.service";
import { NotificationService } from "../services/notification.service";
import { checkFields } from "../utils/employeeFields";
import { applyAddressParts } from "../utils/addressCompose";

/**
 * What a person may change in their own profile: every personal detail. Pay, job, department and reporting details stay
 * with HR. Each change is logged, and HR and the person's head are told (owner's decision, 2026-12-19).
 */
const LABELS: Record<string, string> = {
    presentAddressLine: "Present address", presentCity: "Present address", presentState: "Present address", presentPincode: "Present address",
    permanentAddressLine: "Permanent address", permanentCity: "Permanent address", permanentState: "Permanent address", permanentPincode: "Permanent address", permanentSameAsPresent: "Permanent address",
    presentTelephone: "Landline", emergencyContactPerson: "Emergency contact", emergencyContactRelation: "Emergency contact", emergencyMobile: "Emergency contact", emergencyAddress: "Emergency contact",
    maritalStatus: "Marital status", bloodGroup: "Blood group", weddingAnniversary: "Wedding anniversary", nationality: "Nationality",
    passportNo: "Passport", passportIssueDate: "Passport", passportExpiry: "Passport", passportIssuedAt: "Passport",
    licenseNo: "Driving licence", licenseIssueDate: "Driving licence", licenseExpiry: "Driving licence", licenseIssuedAt: "Driving licence",
    hobbies: "Hobbies", computerProficiency: "Computer skills", specialTraining: "Special training",
    name: "Name", presentMobile: "Mobile number", permanentMobile: "Permanent mobile", presentEmail: "Email", permanentEmail: "Permanent email",
    dateOfBirth: "Date of birth", gender: "Gender", panNo: "PAN", aadhaar: "Aadhaar", uanNumber: "UAN",
    bankName: "Bank account", bankAccountNumber: "Bank account", bankIfscCode: "Bank account", family: "Family", education: "Education",
};
export const SELF_EDITABLE = Object.keys(LABELS);
const LISTS: Record<string, string[]> = { family: ["name", "relation", "dateOfBirth"], education: ["qualification"] };

/** Keeps the known keys of each row, plus whatever the old row at that place held that the form does not show. */
function cleanList(value: unknown, keys: string[], old: unknown): Record<string, unknown>[] {
    const before = Array.isArray(old) ? (old as Record<string, unknown>[]) : [];
    return (Array.isArray(value) ? value : []).slice(0, 20)
        .map((r: any, i) => ({ ...(before[i] ?? {}), ...Object.fromEntries(keys.map((k) => [k, String(r?.[k] ?? "").trim().slice(0, 120)])) }))
        .filter((r) => keys.some((k) => r[k]));
}

export const updateMyDetails = async (req: AuthRequest, res: Response) => {
    try {
        const empNo = String(req.params.empNo);
        if (!req.user?.employee_id || req.user.employee_id !== empNo) return res.status(403).json({ success: false, message: "You can change only your own details." });
        const existing = await prisma.employee.findUnique({ where: { EMPNO: empNo } });
        if (!existing) return res.status(404).json({ success: false, message: "Employee not found." });

        const body: Record<string, any> = {};
        for (const k of SELF_EDITABLE) if (k in (req.body ?? {})) {
            const v = req.body[k];
            if (LISTS[k]) { body[k] = cleanList(v, LISTS[k], (existing as any)[k]); continue; }
            if (typeof v === "string" && /^X{2,}/i.test(v.trim())) continue; // a masked number sent back unchanged
            if ((k === "name" && !String(v ?? "").trim()) || (k === "gender" && !["MALE", "FEMALE", "OTHER"].includes(String(v)))) continue;
            body[k] = k === "permanentSameAsPresent" ? v === true : typeof v === "string" ? v.trim().slice(0, 300) || null : null;
        }
        const problem = checkFields(body, existing as unknown as Record<string, unknown>);
        if (problem) return res.status(400).json({ success: false, message: problem });
        applyAddressParts(body, existing as unknown as Record<string, unknown>);
        // The mobile and email are how a person signs in and gets reset codes: never let two people hold one.
        for (const k of ["presentMobile", "presentEmail"] as const) {
            if (!body[k] || body[k] === existing[k]) continue;
            const taken = await prisma.employee.findFirst({ where: { [k]: body[k], EMPNO: { not: empNo }, status: "ACTIVE", deletedAt: null }, select: { EMPNO: true } });
            if (taken) return res.status(400).json({ success: false, message: `That ${k === "presentMobile" ? "mobile number" : "email"} already belongs to someone else.` });
        }

        // Only what really changed is saved, noted and sent to HR.
        const was = existing as unknown as Record<string, unknown>, before: Record<string, unknown> = {}, after: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(body)) if (JSON.stringify(was[k] ?? "") !== JSON.stringify(v ?? "")) { before[k] = was[k] ?? null; after[k] = v ?? null; }
        const changed = Object.keys(after);
        if (!changed.length) return res.json({ success: true, changed: [] });

        await prisma.employee.update({ where: { EMPNO: empNo }, data: after as any });
        await AuditService.logAction({ userId: req.user.id, action: "Employee changed their own details", moduleName: "HRMS.Employee", targetEmpno: empNo, entityType: "Employee", entityId: empNo, previousValue: before, newValue: after });
        const labels = [...new Set(changed.map((k) => LABELS[k] ?? k).filter((l) => l !== "Permanent address" || changed.some((k) => k.startsWith("permanent")))) ];
        const note = { title: "An employee updated their details", body: `${existing.name?.trim() || empNo} (${empNo}) changed: ${labels.join(", ")}.`, entityType: "Employee", entityId: empNo };
        const key = `self-edit:${empNo}:${Date.now()}`;
        const heads = (await resolveApproverCandidates(empNo, "MANAGER").catch(() => [] as string[])).filter((h) => h !== empNo);
        await inform("employees", { ...note, key }, [empNo, ...heads]).catch(() => undefined);
        for (const head of heads) {
            await NotificationService.send({ recipientEmployeeId: head, type: "approval_update", severity: "info", requiresAction: false, title: note.title, body: note.body, relatedEntityType: "Employee", relatedEntityId: empNo, dedupeKey: `${key}:${head}` }).catch(() => undefined);
        }
        return res.json({ success: true, changed: labels });
    } catch (e) {
        console.error("self profile update error:", e);
        return res.status(500).json({ success: false, message: "We couldn't save that just now. Please try again." });
    }
};

import { Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";
import { AuditService } from "../services/audit.service";
import { inform } from "../services/seniorOnly.service";
import { checkFields } from "../utils/employeeFields";
import { applyAddressParts } from "../utils/addressCompose";

/**
 * What a person may change in their own profile. Left out on purpose: name, phone and email (the phone is the sign-in
 * number), bank, PAN, Aadhaar, UAN, pay, job and reporting details. Those stay with HR.
 */
const LABELS: Record<string, string> = {
    presentAddressLine: "Present address", presentCity: "Present address", presentState: "Present address", presentPincode: "Present address",
    permanentAddressLine: "Permanent address", permanentCity: "Permanent address", permanentState: "Permanent address", permanentPincode: "Permanent address", permanentSameAsPresent: "Permanent address",
    presentTelephone: "Landline", emergencyContactPerson: "Emergency contact", emergencyContactRelation: "Emergency contact", emergencyMobile: "Emergency contact", emergencyAddress: "Emergency contact",
    maritalStatus: "Marital status", bloodGroup: "Blood group", weddingAnniversary: "Wedding anniversary", nationality: "Nationality",
    passportNo: "Passport", passportIssueDate: "Passport", passportExpiry: "Passport", passportIssuedAt: "Passport",
    licenseNo: "Driving licence", licenseIssueDate: "Driving licence", licenseExpiry: "Driving licence", licenseIssuedAt: "Driving licence",
    hobbies: "Hobbies", computerProficiency: "Computer skills", specialTraining: "Special training",
};
export const SELF_EDITABLE = Object.keys(LABELS);

export const updateMyDetails = async (req: AuthRequest, res: Response) => {
    try {
        const empNo = String(req.params.empNo);
        if (!req.user?.employee_id || req.user.employee_id !== empNo) return res.status(403).json({ success: false, message: "You can change only your own details." });
        const existing = await prisma.employee.findUnique({ where: { EMPNO: empNo } });
        if (!existing) return res.status(404).json({ success: false, message: "Employee not found." });

        const body: Record<string, any> = {};
        for (const k of SELF_EDITABLE) if (k in (req.body ?? {})) {
            const v = req.body[k];
            body[k] = k === "permanentSameAsPresent" ? v === true : typeof v === "string" ? v.trim().slice(0, 300) || null : null;
        }
        const problem = checkFields(body, existing as unknown as Record<string, unknown>);
        if (problem) return res.status(400).json({ success: false, message: problem });
        applyAddressParts(body, existing as unknown as Record<string, unknown>);

        // Only what really changed is saved, noted and sent to HR.
        const was = existing as unknown as Record<string, unknown>, before: Record<string, unknown> = {}, after: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(body)) if (String(was[k] ?? "") !== String(v ?? "")) { before[k] = was[k] ?? null; after[k] = v ?? null; }
        const changed = Object.keys(after);
        if (!changed.length) return res.json({ success: true, changed: [] });

        await prisma.employee.update({ where: { EMPNO: empNo }, data: after as any });
        await AuditService.logAction({ userId: req.user.id, action: "Employee changed their own details", moduleName: "HRMS.Employee", targetEmpno: empNo, entityType: "Employee", entityId: empNo, previousValue: before, newValue: after });
        const labels = [...new Set(changed.map((k) => LABELS[k] ?? k).filter((l) => l !== "Permanent address" || changed.some((k) => k.startsWith("permanent")))) ];
        await inform("employees", {
            title: "An employee updated their details",
            body: `${existing.name?.trim() || empNo} (${empNo}) changed: ${labels.join(", ")}.`,
            entityType: "Employee", entityId: empNo, key: `self-edit:${empNo}:${Date.now()}`,
        }, [empNo]).catch(() => undefined);
        return res.json({ success: true, changed: labels });
    } catch (e) {
        console.error("self profile update error:", e);
        return res.status(500).json({ success: false, message: "We couldn't save that just now. Please try again." });
    }
};

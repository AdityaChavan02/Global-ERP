import { Request, Response, NextFunction } from "express";
import { fromCaps } from "../utils/employeeDepartments";

/**
 * Names and addresses typed in capitals ("RAJESH KUMAR") are saved as capitalised words ("Rajesh Kumar"), whichever
 * screen they came from. Only keys that hold a person's or place's name are touched: codes, numbers, emails, PAN,
 * IFSC and free-text notes are never changed. Text that is not wholly in capitals is left exactly as typed.
 */
const KEYS = new Set([
    "name", "fullName", "employeeName", "designation", "bankName", "nationality",
    "presentAddress", "permanentAddress", "presentAddressLine", "permanentAddressLine", "presentCity", "permanentCity", "presentState", "permanentState", "emergencyAddress", "emergencyContactPerson", "reportingManager",
    "fatherName", "motherName", "spouseName", "candidateName", "contactPerson",
]);

function walk(v: unknown, depth: number): void {
    if (depth > 6 || !v || typeof v !== "object") return;
    if (Array.isArray(v)) { for (const x of v) walk(x, depth + 1); return; }
    const o = v as Record<string, unknown>;
    for (const k of Object.keys(o)) {
        const x = o[k];
        if (typeof x === "string" && KEYS.has(k)) o[k] = fromCaps(x);
        else if (x && typeof x === "object") walk(x, depth + 1);
    }
}

export function capsToWords(req: Request, _res: Response, next: NextFunction) {
    if (["POST", "PUT", "PATCH"].includes(req.method) && req.body && typeof req.body === "object") walk(req.body, 0);
    next();
}

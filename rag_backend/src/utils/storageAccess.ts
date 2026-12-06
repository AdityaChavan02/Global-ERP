import { Role } from "@prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";
import { HrmsRequest, isAdminDepartmentUser, isHrDepartmentUser } from "../middleware/rbac";
import { areaLevelFor } from "./areaAccess";
import prisma from "../prisma/client";

/** HR, leadership, and anyone given the records, onboarding or recruitment work. */
async function handlesPeopleFiles(req: AuthRequest): Promise<boolean> {
    if (isHrDepartmentUser(req) || isAdminDepartmentUser(req)) return true;
    for (const area of ["records", "onboarding", "recruitment"]) {
        if (await areaLevelFor(req as HrmsRequest, area)) return true;
    }
    return false;
}

/**
 * Who may open a stored file, judged by the folder it lives in (path without the bucket). Identity documents and
 * statutory forms are for the people who process them; a person's own documents are theirs; the rest (job descriptions,
 * channel attachments, claim sheets) need a sign-in and the unguessable address.
 */
export async function mayReadStored(req: AuthRequest, relative: string): Promise<boolean> {
    // Asset invoices are opened only through the asset register, which checks who may see that asset.
    if (/^asset-files\//.test(relative)) return false;
    const own = /^hrms\/employee-documents\/([^/]+)\//.exec(relative);
    if (own) return own[1] === req.user?.employee_id || handlesPeopleFiles(req);
    // A joining file that is now part of someone's document record is theirs, and open to the Documents module.
    if (/^candidate-documents\//.test(relative)) {
        const kept = await prisma.employeeDocument.findFirst({ where: { storagePath: relative }, select: { employeeId: true } });
        if (kept && (kept.employeeId === req.user?.employee_id || (await areaLevelFor(req as HrmsRequest, "documents")))) return true;
    }
    if (/^(candidate-documents|onboarding-photos|pdfs)\//.test(relative)) return handlesPeopleFiles(req);
    if (/^recruitment-cv\//.test(relative)) {
        const role = String(req.user?.role ?? "");
        return (role !== Role.JUNIOR && role !== "EMPLOYEE") || handlesPeopleFiles(req);
    }
    return true;
}

/** The only folders someone without a sign-in (a candidate) may add files to, and how large each may be. */
export const PUBLIC_UPLOAD_FOLDER = /^(candidate-documents\/[A-Za-z0-9_-]+\/(cand_[0-9a-f]{32}|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})(\/[A-Za-z0-9_-]+)?|onboarding-photos|recruitment-cv|pdfs)$/;
export const PUBLIC_UPLOAD_MAX = 10 * 1024 * 1024;

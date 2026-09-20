import { Response } from "express";
import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { AuthRequest } from "../middleware/authMiddleware";
import { HiringPipeline } from "../services/hiringPipeline.service";

const db = (req: AuthRequest) => (req.db as typeof prisma | undefined) ?? prisma;

/** true for an HR-department user, the ADMIN role, or a flagged CEO. */
async function isHrAdminOrCeo(req: AuthRequest): Promise<boolean> {
    const u = req.user;
    if (!u) return false;
    if (u.role === "ADMIN") return true;
    if (u.role === "HR" && u.department_id === "dept-hr") return true;
    if (u.employee_id) {
        const row = await prisma.user.findUnique({ where: { organizationId_employee_id: { organizationId: DEFAULT_ORG_ID, employee_id: u.employee_id } }, select: { is_ceo: true } });
        if (row?.is_ceo) return true;
    }
    return false;
}

/** true for a flagged CEO or the ADMIN role. */
async function isCeoOrAdmin(req: AuthRequest): Promise<boolean> {
    const u = req.user;
    if (!u) return false;
    if (u.role === "ADMIN") return true;
    if (!u.employee_id) return false;
    const row = await prisma.user.findUnique({ where: { organizationId_employee_id: { organizationId: DEFAULT_ORG_ID, employee_id: u.employee_id } }, select: { is_ceo: true } });
    return !!row?.is_ceo;
}

/**
 * GET /api/ceo/overview - the CEO dashboard: agreements awaiting the CEO's
 * signature, company headcount, the project roster and open hiring. CEO or
 * ADMIN only; a company-wide aggregate, so it reads the unscoped client
 * (the role check above is the access control).
 */
export const ceoOverview = async (req: AuthRequest, res: Response) => {
    if (!(await isCeoOrAdmin(req))) {
        return res.status(403).json({ success: false, message: "CEO access only." });
    }
    try {
        const [
            pendingAgreements,
            recentlySigned,
            activeEmployees,
            byDepartmentRaw,
            byTypeRaw,
            joinedLast30,
            onLeaveCount,
            projects,
            openRoles,
        ] = await Promise.all([
            prisma.agreement.findMany({
                where: { status: "HrApproved" },
                orderBy: { hrApprovedAt: "asc" },
                select: { id: true, candidateName: true, designation: true, department: true, hrApprovedAt: true },
            }),
            prisma.agreement.count({ where: { status: { in: ["CeoSigned", "CandidateSigned", "Completed"] } } }),
            prisma.employee.count({ where: { deletedAt: null, status: { not: "EXITED" } } }),
            prisma.employee.groupBy({
                by: ["department"],
                where: { deletedAt: null, status: { not: "EXITED" } },
                _count: { _all: true },
            }),
            prisma.employee.groupBy({
                by: ["employmentType"],
                where: { deletedAt: null, status: { not: "EXITED" } },
                _count: { _all: true },
            }),
            prisma.employee.count({
                where: { deletedAt: null, status: { not: "EXITED" }, dateOfJoining: { gte: new Date(Date.now() - 30 * 864e5) } },
            }),
            prisma.employee.count({ where: { deletedAt: null, status: "ON_LEAVE" } }),
            prisma.pmgProject.findMany({
                orderBy: { srNo: "asc" },
                select: { projectId: true, projectName: true, totalDrawings: true, updated_at: true },
            }),
            prisma.recruitmentRole.count({ where: { status: "Open" } }),
        ]);

        return res.json({
            success: true,
            data: {
                agreements: {
                    pending: pendingAgreements.map((a) => ({
                        id: a.id,
                        candidateName: a.candidateName,
                        designation: a.designation,
                        department: a.department,
                        waitingSince: a.hrApprovedAt,
                    })),
                    signedToDate: recentlySigned,
                },
                headcount: {
                    active: activeEmployees,
                    onLeave: onLeaveCount,
                    joinedLast30Days: joinedLast30,
                    byDepartment: byDepartmentRaw
                        .map((r) => ({ department: r.department || "Unassigned", count: r._count._all }))
                        .sort((a, b) => b.count - a.count),
                    byEmploymentType: byTypeRaw.map((r) => ({ type: r.employmentType, count: r._count._all })),
                },
                projects: {
                    total: projects.length,
                    totalDrawings: projects.reduce((s, p) => s + (p.totalDrawings || 0), 0),
                    list: projects.map((p) => ({
                        projectId: p.projectId,
                        projectName: p.projectName,
                        totalDrawings: p.totalDrawings,
                        updatedAt: p.updated_at,
                    })),
                },
                recruitment: { openRoles },
            },
        });
    } catch (e: any) {
        console.error("[ceoOverview]", e);
        return res.status(500).json({ success: false, message: e.message });
    }
};

/** POST /api/hiring/candidates/:id/send-offer */
export const sendOffer = async (req: AuthRequest, res: Response) => {
    try {
        const b = req.body ?? {};
        if (!b.annualCtc || !b.joiningDate) {
            return res.status(400).json({ success: false, message: "annualCtc and joiningDate are required." });
        }
        const out = await HiringPipeline.sendOffer(req, String(req.params.id), b);
        return res.status(201).json({ success: true, ...out });
    } catch (e: any) {
        return res.status(400).json({ success: false, message: e.message });
    }
};

/** POST /api/hiring/onboarding/:id/start */
export const startOnboarding = async (req: AuthRequest, res: Response) => {
    try {
        const out = await HiringPipeline.startOnboarding(req, String(req.params.id));
        return res.json({ success: true, ...out });
    } catch (e: any) {
        return res.status(400).json({ success: false, message: e.message });
    }
};

/** GET /api/hiring/pipeline - onboarding rows tagged with their pipeline stage */
export const getPipeline = async (req: AuthRequest, res: Response) => {
    try {
        const subs = await prisma.onboardingSubmission.findMany({ orderBy: { submittedAt: "desc" }, take: 200 });
        const [agreements, offers] = await Promise.all([
            db(req).agreement.findMany({ where: { status: { not: "Cancelled" } } }),
            prisma.offerLetter.findMany({ where: { onboarding_id: { not: null } }, select: { onboarding_id: true, accepted_at: true } }),
        ]);
        const byOnb = new Map(agreements.map((a) => [a.onboardingId, a]));
        const acceptedOnb = new Set(offers.filter((o) => o.accepted_at).map((o) => o.onboarding_id));
        const rows = subs.map((s) => {
            const form = (s.formData as Record<string, unknown>) || {};
            const ag = byOnb.get(s.id);
            // a real onboarding form carries dozens of fields; the acceptance
            // marker alone is a handful. 8 is a safe "the candidate filled it".
            const filled = Object.keys(form).length >= 8;
            const accepted = acceptedOnb.has(s.id) || form.offerAccepted === true;
            let stage: string;
            if (s.status === "Approved") stage = "Registered";
            else if (ag) stage = ag.status; // HrApproved | CeoSigned | CandidateSigned | Completed
            else if (filled) stage = "Submitted";
            else if (accepted) stage = "OfferAccepted";
            else stage = "Draft";
            return {
                id: s.id, name: s.name, email: s.email, department: s.department,
                submittedAt: s.submittedAt, stage, agreementId: ag?.id ?? null, formFilled: filled,
                onboardingStarted: form.onboardingStartedAt != null,
            };
        });
        return res.json({ success: true, data: rows });
    } catch (e: any) {
        return res.status(500).json({ success: false, message: e.message });
    }
};

/** POST /api/hiring/agreements  { onboardingId, empNo, systemRole?, loginEmail?, ... } */
export const createAgreement = async (req: AuthRequest, res: Response) => {
    try {
        const b = req.body ?? {};
        if (!b.onboardingId || !b.empNo) {
            return res.status(400).json({ success: false, message: "onboardingId and empNo are required." });
        }
        const out = await HiringPipeline.createAgreement(req, b);
        return res.status(201).json({ success: true, ...out });
    } catch (e: any) {
        return res.status(400).json({ success: false, message: e.message });
    }
};

/** GET /api/hiring/agreements?status= */
export const listAgreements = async (req: AuthRequest, res: Response) => {
    if (!(await isHrAdminOrCeo(req))) return res.status(403).json({ success: false, message: "Not permitted." });
    const data = await HiringPipeline.listAgreements(db(req), req.query.status as string | undefined);
    return res.json({ success: true, data });
};

/** POST /api/hiring/agreements/:id/ceo-sign  { signatureName } - CEO only */
export const ceoSignAgreement = async (req: AuthRequest, res: Response) => {
    try {
        const name = String(req.body?.signatureName || "").trim();
        if (!name) return res.status(400).json({ success: false, message: "Type your full name to sign." });
        const out = await HiringPipeline.ceoSign(req, String(req.params.id), name);
        return res.json({ success: true, ...out });
    } catch (e: any) {
        return res.status(400).json({ success: false, message: e.message });
    }
};

/** POST /api/hiring/ceo  { empNo, isCeo } - ADMIN only */
export const setCeo = async (req: AuthRequest, res: Response) => {
    try {
        if (req.user?.role !== "ADMIN") return res.status(403).json({ success: false, message: "Admin only." });
        const { empNo, isCeo } = req.body ?? {};
        if (!empNo) return res.status(400).json({ success: false, message: "empNo is required." });
        const user = await prisma.user.findUnique({ where: { organizationId_employee_id: { organizationId: DEFAULT_ORG_ID, employee_id: String(empNo) } } });
        if (!user) return res.status(404).json({ success: false, message: "No login for that employee number." });
        if (isCeo && user.role !== "MANAGEMENT") {
            return res.status(400).json({ success: false, message: "The CEO must hold the MANAGEMENT system role." });
        }
        const updated = await prisma.user.update({ where: { organizationId_employee_id: { organizationId: DEFAULT_ORG_ID, employee_id: String(empNo) } }, data: { is_ceo: !!isCeo } });
        return res.json({ success: true, empNo, isCeo: updated.is_ceo });
    } catch (e: any) {
        return res.status(400).json({ success: false, message: e.message });
    }
};

import { Request, Response } from "express";
import prisma from "../prisma/client";

// Public, unauthenticated: a departing employee opens the exit-interview
// link and fills it. Bypass client - the token is the only credential.

const EMPLOYEE_ANSWERS = ["reasons", "reasonOther", "ratings", "enjoyedMost", "factorsInfluencing", "improvements", "additionalComments", "wouldRejoin", "wouldRecommend"];

/** GET /api/public/exit-interview/:token */
export const getExitInterviewByToken = async (req: Request, res: Response) => {
    const xcase = await prisma.exitCase.findUnique({ where: { interviewToken: String(req.params.token) } });
    if (!xcase) return res.status(404).json({ success: false, error: "This link is not valid." });
    if (xcase.interviewTokenExpiresAt && xcase.interviewTokenExpiresAt < new Date()) {
        return res.status(410).json({ success: false, error: "This link has expired." });
    }
    // Notes HR has typed do not count: the employee has answered only when they sent it themselves.
    const done = (xcase.exitInterview as { submittedBy?: string } | null)?.submittedBy === "employee";
    return res.json({
        success: true,
        form: {
            employeeName: xcase.employeeName,
            designation: xcase.designation,
            department: xcase.department,
            lastWorkingDay: xcase.lastWorkingDay,
            submitted: done,
        },
    });
};

/** POST /api/public/exit-interview/:token  { formData } */
export const submitExitInterviewByToken = async (req: Request, res: Response) => {
    const xcase = await prisma.exitCase.findUnique({ where: { interviewToken: String(req.params.token) } });
    if (!xcase) return res.status(404).json({ success: false, error: "This link is not valid." });
    if (xcase.interviewTokenExpiresAt && xcase.interviewTokenExpiresAt < new Date()) {
        return res.status(410).json({ success: false, error: "This link has expired." });
    }
    const formData = req.body?.formData;
    if (!formData || typeof formData !== "object") {
        return res.status(400).json({ success: false, error: "formData is required." });
    }
    const before = (xcase.exitInterview && typeof xcase.exitInterview === "object" ? xcase.exitInterview : {}) as Record<string, unknown>;
    if (before.submittedBy === "employee") return res.status(409).json({ success: false, error: "This interview has already been sent." });
    const answers = Object.fromEntries(EMPLOYEE_ANSWERS.filter((k) => k in formData).map((k) => [k, formData[k]]));
    await prisma.exitCase.update({
        where: { id: xcase.id },
        data: { exitInterview: { ...before, ...answers, submittedBy: "employee", submittedAt: new Date().toISOString() } },
    });
    return res.json({ success: true });
};

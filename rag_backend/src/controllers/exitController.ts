import crypto from "crypto";
import { Request, Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";
import { sendEmail } from "../services/mailService";

// ─────────────────────────────────────────────────────────────────
// EXIT CLEARANCE
// ─────────────────────────────────────────────────────────────────

export const submitExitClearance = async (req: AuthRequest, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
    try {
        const {
            empNo,
            employeeName,
            resignationDate,
            lastWorkingDay,
            reason,
            noticePeriodServed,
            idCardReturned,
            laptopReturned,
            emailRevoked,
            duesCleared,
            knowledgeTransfer,
            remarks,
        } = req.body;

        if (!empNo || !employeeName) {
            return res.status(400).json({ success: false, message: "empNo and employeeName are required" });
        }

        const clearance = await db.exitClearance.upsert({
            where: { empNo },
            update: {
                employeeName,
                resignationDate: resignationDate ? new Date(resignationDate) : null,
                lastWorkingDay: lastWorkingDay ? new Date(lastWorkingDay) : null,
                reason: reason ?? null,
                noticePeriodServed: noticePeriodServed ?? false,
                idCardReturned: idCardReturned ?? false,
                laptopReturned: laptopReturned ?? false,
                emailRevoked: emailRevoked ?? false,
                duesCleared: duesCleared ?? false,
                knowledgeTransfer: knowledgeTransfer ?? false,
                remarks: remarks ?? null,
                processedBy: req.user?.email ?? null,
            },
            create: {
                empNo,
                employeeName,
                resignationDate: resignationDate ? new Date(resignationDate) : null,
                lastWorkingDay: lastWorkingDay ? new Date(lastWorkingDay) : null,
                reason: reason ?? null,
                noticePeriodServed: noticePeriodServed ?? false,
                idCardReturned: idCardReturned ?? false,
                laptopReturned: laptopReturned ?? false,
                emailRevoked: emailRevoked ?? false,
                duesCleared: duesCleared ?? false,
                knowledgeTransfer: knowledgeTransfer ?? false,
                remarks: remarks ?? null,
                processedBy: req.user?.email ?? null,
            },
        });

        return res.status(200).json({ success: true, data: clearance });
    } catch (error) {
        console.error("Error submitting exit clearance:", error);
        return res.status(500).json({ success: false, message: "Failed to save exit clearance" });
    }
};

export const getExitClearance = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
    try {
        const { empNo } = req.params;
        const clearance = await db.exitClearance.findUnique({ where: { empNo: empNo as string } });
        if (!clearance) {
            return res.status(404).json({ success: false, message: "No exit clearance found" });
        }
        return res.status(200).json({ success: true, data: clearance });
    } catch (error) {
        console.error("Error fetching exit clearance:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch exit clearance" });
    }
};

export const getAllExitClearances = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
    try {
        const search = (req.query.search as string) ?? "";
        const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
        const offset = parseInt(req.query.offset as string) || 0;

        const where = search
            ? {
                  OR: [
                      { empNo: { contains: search, mode: "insensitive" as const } },
                      { employeeName: { contains: search, mode: "insensitive" as const } },
                  ],
              }
            : {};

        const [data, total] = await Promise.all([
            db.exitClearance.findMany({
                where,
                orderBy: { createdAt: "desc" },
                take: limit,
                skip: offset,
            }),
            db.exitClearance.count({ where }),
        ]);

        return res.status(200).json({ success: true, data, total });
    } catch (error) {
        console.error("Error fetching exit clearances:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch exit clearances" });
    }
};

// ─────────────────────────────────────────────────────────────────
// EXIT FEEDBACK
// ─────────────────────────────────────────────────────────────────

export const submitExitFeedback = async (req: AuthRequest, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
    try {
        const {
            empNo,
            employeeName,
            workEnvironmentRating,
            managementRating,
            growthRating,
            compensationRating,
            workLifeBalanceRating,
            reasonForLeaving,
            improvements,
            wouldRecommend,
            additionalComments,
        } = req.body;

        if (!empNo || !employeeName) {
            return res.status(400).json({ success: false, message: "empNo and employeeName are required" });
        }

        const feedback = await db.exitFeedback.upsert({
            where: { empNo },
            update: {
                employeeName,
                workEnvironmentRating: workEnvironmentRating ?? null,
                managementRating: managementRating ?? null,
                growthRating: growthRating ?? null,
                compensationRating: compensationRating ?? null,
                workLifeBalanceRating: workLifeBalanceRating ?? null,
                reasonForLeaving: reasonForLeaving ?? null,
                improvements: improvements ?? null,
                wouldRecommend: wouldRecommend ?? null,
                additionalComments: additionalComments ?? null,
                conductedBy: req.user?.email ?? null,
            },
            create: {
                empNo,
                employeeName,
                workEnvironmentRating: workEnvironmentRating ?? null,
                managementRating: managementRating ?? null,
                growthRating: growthRating ?? null,
                compensationRating: compensationRating ?? null,
                workLifeBalanceRating: workLifeBalanceRating ?? null,
                reasonForLeaving: reasonForLeaving ?? null,
                improvements: improvements ?? null,
                wouldRecommend: wouldRecommend ?? null,
                additionalComments: additionalComments ?? null,
                conductedBy: req.user?.email ?? null,
            },
        });

        return res.status(200).json({ success: true, data: feedback });
    } catch (error) {
        console.error("Error submitting exit feedback:", error);
        return res.status(500).json({ success: false, message: "Failed to save exit feedback" });
    }
};

export const getExitFeedback = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
    try {
        const { empNo } = req.params;
        const feedback = await db.exitFeedback.findUnique({ where: { empNo: empNo as string } });
        if (!feedback) {
            return res.status(404).json({ success: false, message: "No exit feedback found" });
        }
        return res.status(200).json({ success: true, data: feedback });
    } catch (error) {
        console.error("Error fetching exit feedback:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch exit feedback" });
    }
};

export const getAllExitFeedbacks = async (req: Request, res: Response) => {
  const db = (req as AuthRequest).db ?? prisma;
    try {
        const search = (req.query.search as string) ?? "";
        const limit = Math.min(parseInt(req.query.limit as string) || 50, 200);
        const offset = parseInt(req.query.offset as string) || 0;

        const where = search
            ? {
                  OR: [
                      { empNo: { contains: search, mode: "insensitive" as const } },
                      { employeeName: { contains: search, mode: "insensitive" as const } },
                  ],
              }
            : {};

        const [data, total] = await Promise.all([
            db.exitFeedback.findMany({
                where,
                orderBy: { createdAt: "desc" },
                take: limit,
                skip: offset,
            }),
            db.exitFeedback.count({ where }),
        ]);

        return res.status(200).json({ success: true, data, total });
    } catch (error) {
        console.error("Error fetching exit feedbacks:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch exit feedbacks" });
    }
};

// ─────────────────────────────────────────────────────────────────
// EXIT CASE  (umbrella: checklist / handover / no-dues / settlement / interview)
// ─────────────────────────────────────────────────────────────────

const EXIT_CASE_SLICES = ["checklist", "handover", "noDues", "settlement", "exitInterview"] as const;
const EXIT_CASE_SCALARS = ["employeeName", "designation", "department", "dateOfJoining", "lastWorkingDay", "reason", "status"] as const;

/** GET /api/exit/cases?search= */
export const getAllExitCases = async (req: AuthRequest, res: Response) => {
  const db = req.db ?? prisma;
  try {
    const { search } = req.query as { search?: string };
    const where = search
      ? { OR: [
          { employeeId: { contains: search, mode: "insensitive" as const } },
          { employeeName: { contains: search, mode: "insensitive" as const } },
        ] }
      : {};
    const data = await db.exitCase.findMany({ where, orderBy: { updatedAt: "desc" } });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    console.error("Error fetching exit cases:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch exit cases" });
  }
};

/** GET /api/exit/case/:empNo */
export const getExitCase = async (req: AuthRequest, res: Response) => {
  const db = req.db ?? prisma;
  try {
    const data = await db.exitCase.findUnique({ where: { employeeId: String(req.params.empNo) } });
    return data
      ? res.status(200).json({ success: true, data })
      : res.status(404).json({ success: false, message: "No exit case for this employee." });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Failed to fetch exit case" });
  }
};

/** PUT /api/exit/case/:empNo  - upsert; body may carry any subset of the slices/scalars. */
export const upsertExitCase = async (req: AuthRequest, res: Response) => {
  const db = req.db ?? prisma;
  try {
    const empNo = String(req.params.empNo);
    const b = req.body ?? {};
    if (!b.employeeName && !(await db.exitCase.findUnique({ where: { employeeId: empNo } }))) {
      return res.status(400).json({ success: false, message: "employeeName is required to open an exit case." });
    }
    const data: Record<string, unknown> = {};
    for (const k of EXIT_CASE_SCALARS) if (k in b) data[k] = b[k];
    for (const k of EXIT_CASE_SLICES) if (k in b) data[k] = b[k] ?? null;

    const record = await db.exitCase.upsert({
      where: { employeeId: empNo },
      update: data,
      create: {
        employeeId: empNo,
        employeeName: b.employeeName ?? empNo,
        designation: b.designation ?? null,
        department: b.department ?? null,
        dateOfJoining: b.dateOfJoining ?? null,
        lastWorkingDay: b.lastWorkingDay ?? null,
        reason: b.reason ?? null,
        status: b.status ?? "Open",
        checklist: b.checklist ?? undefined,
        handover: b.handover ?? undefined,
        noDues: b.noDues ?? undefined,
        settlement: b.settlement ?? undefined,
        exitInterview: b.exitInterview ?? undefined,
        createdBy: req.user?.email ?? null,
      },
    });
    return res.status(200).json({ success: true, data: record });
  } catch (error) {
    console.error("Error saving exit case:", error);
    return res.status(500).json({ success: false, message: "Failed to save exit case" });
  }
};

/**
 * POST /api/exit/case/:empNo/interview-token  { email? }
 * Mint a token for the public exit-interview page and email it to the
 * departing employee so they can fill it themselves.
 */
export const createExitInterviewToken = async (req: AuthRequest, res: Response) => {
  const db = req.db ?? prisma;
  try {
    const empNo = String(req.params.empNo);
    const xcase = await db.exitCase.findUnique({ where: { employeeId: empNo } });
    if (!xcase) return res.status(404).json({ success: false, message: "Open the exit case first." });

    const token = crypto.randomBytes(24).toString("hex");
    await db.exitCase.update({
      where: { employeeId: empNo },
      data: { interviewToken: token, interviewTokenExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) },
    });

    const base = req.get("origin") || process.env.CLIENT_URL || "http://localhost:5173";
    const url = `${base}/exit-interview/${token}`;
    const to = String(req.body?.email || "").trim();
    let emailed = false;
    if (to) {
      emailed = await sendEmail({
        to,
        subject: "COMPANY - Exit interview",
        html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#111827">
          <h2 style="color:#010073">[Company Name]</h2>
          <p>Dear ${xcase.employeeName}, please take a few minutes to complete your exit interview using the secure link below. Your feedback is confidential.</p>
          <p style="margin:22px 0"><a href="${url}" style="background:#010073;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none">Open the exit interview</a></p>
          <p style="font-size:12px;color:#6b7280">${url}</p></div>`,
        department: "HR",
      }).catch(() => false);
    }
    return res.status(201).json({ success: true, url, emailed });
  } catch (error) {
    console.error("Error creating exit interview token:", error);
    return res.status(500).json({ success: false, message: "Failed to create the token" });
  }
};

import { Request, Response } from "express";
import prisma from "../prisma/client";
import { AuthRequest } from "../middleware/authMiddleware";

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

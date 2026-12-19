import { Response } from "express";
import { AuthRequest } from "../middleware/authMiddleware";
import { AccountAccessError, sendLoginDetails, forceReset, listAccessEvents } from "../services/accountAccess.service";

const actor = (req: AuthRequest) => req.user?.employee_id ?? req.user?.empno ?? "";

/** POST /api/employee/:empNo/send-login-details - HR only. */
export const sendLoginDetailsHandler = async (req: AuthRequest, res: Response) => {
    try {
        const empno = String(req.params.empNo ?? req.params.empno);
        const result = await sendLoginDetails({ empno, initiatedByEmpno: actor(req) });
        return res.status(200).json({ success: true, ...result });
    } catch (error: any) {
        if (error instanceof AccountAccessError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("[AccountAccess] sendLoginDetails error:", error);
        return res.status(500).json({ success: false, message: "Something went wrong on our side. Please try again in a moment." });
    }
};

/** POST /api/account-access/force-reset/:empno - System Admin only. */
export const forceResetHandler = async (req: AuthRequest, res: Response) => {
    try {
        const result = await forceReset({ empno: String(req.params.empno), initiatedByEmpno: actor(req) });
        return res.status(200).json({ success: true, ...result });
    } catch (error: any) {
        if (error instanceof AccountAccessError) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("[AccountAccess] forceReset error:", error);
        return res.status(500).json({ success: false, message: "Something went wrong on our side. Please try again in a moment." });
    }
};

/** GET /api/account-access/log - HR + System Admin. Never a password or code. */
export const listAccessEventsHandler = async (_req: AuthRequest, res: Response) => {
    try {
        const data = await listAccessEvents();
        return res.status(200).json({ success: true, data });
    } catch (error) {
        console.error("[AccountAccess] listAccessEvents error:", error);
        return res.status(500).json({ success: false, message: "Something went wrong on our side. Please try again in a moment." });
    }
};

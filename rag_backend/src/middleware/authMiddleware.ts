import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { runWithActor } from "../utils/requestActor";
import { jwtSecret } from "../config/secrets";
import { liveAccount, MONEY_PATH } from "../auth/session";

export interface AuthRequest extends Request {
    user?: any;
}

export const authMiddleware = async (req: AuthRequest, res: Response, next: NextFunction) => {
    // Read from cookies first, fallback to Auth header just in case
    const token = req.cookies?.access_token || (req.headers.authorization?.split(" ")[1]);

    if (token) {
        try {
            const decoded = jwt.verify(token, jwtSecret(), { algorithms: ["HS256"] }) as Record<string, any>;
            // `empno` is the canonical employee-number claim (used by RLS and
            // RBAC). Tokens minted before it was added only carry
            // `employee_id`; backfill it so downstream code can rely on empno.
            if (decoded && decoded.empno == null && decoded.employee_id != null) {
                decoded.empno = decoded.employee_id;
            }
            // The token is only half the answer: the login must still be open, and its role is read as it is now.
            let live: Awaited<ReturnType<typeof liveAccount>>;
            try {
                live = await liveAccount(Number(decoded.id));
            } catch (error) {
                console.error("[AuthMiddleware] could not check the login:", error);
                return res.status(503).json({ success: false, message: "The system is busy for a moment. Please try again." });
            }
            if (live && !live.closed && Number(decoded.iat ?? 0) >= live.sessionsValidFrom) {
                req.user = { ...decoded, role: live.role, department_id: live.department_id };
                // A temporary or guessable password is replaced before anything else; the screen cannot be skipped.
                const path = req.originalUrl.split("?")[0];
                if (live.mustChangePassword && !/^\/api\/(set-new-password|logout|refresh)$/.test(path)) {
                    return res.status(403).json({ success: false, code: "PASSWORD_CHANGE_REQUIRED", message: "Set a new password to continue." });
                }
                if (live.contractWorker && MONEY_PATH.test(path)) {
                    return res.status(403).json({ success: false, message: "Pay and claims are handled by your contractor." });
                }
            }
        } catch (error) {
            console.warn("[AuthMiddleware] Invalid token provided, proceeding as guest user.");
        }
    }

    runWithActor(typeof req.user?.actor === "string" ? req.user.actor : undefined, () => next());
};

import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { runWithActor } from "../utils/requestActor";

const JWT_SECRET = process.env.JWT_SECRET || "your_very_secret_key_123";

export interface AuthRequest extends Request {
    user?: any;
}

export const authMiddleware = (req: AuthRequest, res: Response, next: NextFunction) => {
    // Read from cookies first, fallback to Auth header just in case
    const token = req.cookies?.access_token || (req.headers.authorization?.split(" ")[1]);

    if (token) {
        try {
            const decoded = jwt.verify(token, JWT_SECRET) as Record<string, any>;
            // `empno` is the canonical employee-number claim (used by RLS and
            // RBAC). Tokens minted before it was added only carry
            // `employee_id`; backfill it so downstream code can rely on empno.
            if (decoded && decoded.empno == null && decoded.employee_id != null) {
                decoded.empno = decoded.employee_id;
            }
            req.user = decoded;
        } catch (error) {
            console.warn("[AuthMiddleware] Invalid token provided, proceeding as guest user.");
        }
    }

    runWithActor(typeof req.user?.actor === "string" ? req.user.actor : undefined, () => next());
};

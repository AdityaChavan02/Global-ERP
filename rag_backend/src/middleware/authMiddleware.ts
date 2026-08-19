import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "your_very_secret_key_123";

export interface AuthRequest extends Request {
    user?: any;
}

export const authMiddleware = (req: AuthRequest, res: Response, next: NextFunction) => {
    // Read from cookies first, fallback to Auth header just in case
    const token = req.cookies?.access_token || (req.headers.authorization?.split(" ")[1]);

    if (token) {
        try {
            const decoded = jwt.verify(token, JWT_SECRET);
            req.user = decoded;
        } catch (error) {
            console.warn("[AuthMiddleware] Invalid token provided, proceeding as guest user.");
        }
    }

    next();
};

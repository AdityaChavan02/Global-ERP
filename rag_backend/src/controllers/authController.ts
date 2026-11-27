import { runWithActor } from "../utils/requestActor";
import { Request, Response } from "express";
import * as bcrypt from "bcrypt";
import crypto from "crypto";
import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { AuditService } from "../services/audit.service";
import { signAccessToken } from "../auth/rlsClaims";
import { AuthRequest } from "../middleware/authMiddleware";
import {
    AccountAccessError,
    requestPasswordReset as requestPasswordResetSvc,
    verifyResetCode as verifyResetCodeSvc,
    completePasswordReset as completePasswordResetSvc,
} from "../services/accountAccess.service";

/* One source of truth for the auth cookie attributes.
 *
 * sameSite: 'lax' (not 'strict'). The frontend is served from Cloudflare
 * Pages and reaches this API through a same-origin /api proxy, so every API
 * call is same-site and Lax sends the cookie fine. 'strict' additionally
 * dropped the cookie on any top-level navigation that did not originate on
 * the site itself - opening the app from an email link, a Slack message, a
 * bookmark in a fresh tab - which logged people out for no reason and is a
 * likely cause of the "everything 401s" reports. Lax still withholds the
 * cookie from cross-site POSTs, which is the CSRF case that matters for an
 * httpOnly session cookie.
 *
 * `path` is set explicitly so res.clearCookie() on logout matches and the
 * browser actually removes the cookie. */
const AUTH_COOKIE_BASE = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
};
const ACCESS_COOKIE = { ...AUTH_COOKIE_BASE, maxAge: 15 * 60 * 1000 };            // 15 min
const REFRESH_COOKIE = { ...AUTH_COOKIE_BASE, maxAge: 7 * 24 * 60 * 60 * 1000 };  // 7 days

export const loginUser = async (req: Request, res: Response) => {
    try {
        const { email, password } = req.body;
        const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : email;
        const trimmedPassword = typeof password === "string" ? password.trim() : password;
        const user = await prisma.user.findUnique({ where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email: normalizedEmail } } });

        if (!user || !trimmedPassword || !(await bcrypt.compare(trimmedPassword, user.password_hash))) {
            return res.status(401).json({ message: "Invalid email or password" });
        }

        // The employee photo, so the shell avatar can show it instead of initials.
        const employee = user.employee_id
            ? await prisma.employee.findUnique({
                  where: { EMPNO: user.employee_id },
                  select: { photoDataUrl: true },
              })
            : null;

        // One shared Director login: whoever signs in says who they are, and that name is recorded on every action.
        let actorName: string | null = null;
        if (user.role === "DIRECTOR") {
            const given = typeof req.body?.directorName === "string" ? req.body.directorName.trim().replace(/\s+/g, " ") : "";
            if (given.length < 2 || given.length > 80) {
                return res.status(400).json({ code: "DIRECTOR_NAME_REQUIRED", message: "Enter your name to sign in to the Director login." });
            }
            actorName = given;
        }

        const accessToken = signAccessToken(user, actorName);

        const refreshToken = crypto.randomBytes(40).toString('hex');
        const expiresAt = new Date();
        expiresAt.setDate(expiresAt.getDate() + 7); // 7 days

        await prisma.refreshToken.create({
            data: { token: refreshToken, user_id: user.id, expires_at: expiresAt, actorName }
        });

        res.cookie('access_token', accessToken, ACCESS_COOKIE);
        res.cookie('refresh_token', refreshToken, REFRESH_COOKIE);

        await runWithActor(actorName ?? undefined, () => AuditService.logAction({
            userId: user.id,
            action: actorName ? `Director signed in: ${actorName}` : "User Logged In",
            moduleName: "Authentication",
            recordId: user.email,
            targetEmpno: user.employee_id ?? undefined,
            entityType: "Session",
            ipAddress: req.ip,
            userAgent: req.headers["user-agent"],
        }));

        return res.status(200).json({
            message: "Login successful",
            // The HR product has one home page for everyone; what each person sees there follows their modules.
            redirect_to: "/dashboard",
            user: {
                id: user.id,
                employee_id: user.employee_id,
                department_id: user.department_id,
                role: user.role,
                is_ceo: user.is_ceo,
                email: user.email,
                name: user.username || user.email.split('@')[0],
                photo: employee?.photoDataUrl ?? null,
                must_change_password: user.mustChangePassword,
            }
        });
    } catch (error) {
        console.error("Login error:", error);
        return res.status(500).json({ message: "Server error" });
    }
};

/** Authenticated: the user just proved who they are by logging in with a
 *  temp password (or chose to change it voluntarily) and sets a real one. */
export const setNewPassword = async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user?.id) {
            return res.status(401).json({ message: "Authentication required" });
        }
        const { newPassword } = req.body ?? {};
        if (!newPassword || String(newPassword).length < 8) {
            return res.status(400).json({ message: "The new password must be at least 8 characters." });
        }
        const password_hash = await bcrypt.hash(String(newPassword).trim(), 10);
        await prisma.user.update({
            where: { id: req.user.id },
            data: { password_hash, mustChangePassword: false },
        });
        await AuditService.logAction({
            userId: req.user.id,
            action: "Set a new password",
            moduleName: "Auth.AccountAccess",
            targetEmpno: req.user.employee_id,
        });
        return res.status(200).json({ message: "Password updated." });
    } catch (error) {
        console.error("Set new password error:", error);
        return res.status(500).json({ message: "Server error" });
    }
};

/** Public: request a 6-digit reset code by email. Always 200 - the response
 *  can't be used to discover which emails have a login (see the service). */
export const forgotPassword = async (req: Request, res: Response) => {
    try {
        const { email } = req.body ?? {};
        if (!email) return res.status(400).json({ message: "Email is required." });
        await requestPasswordResetSvc(String(email));
        return res.status(200).json({ message: "If that email has a Global-ERP login, a code has been sent." });
    } catch (error) {
        console.error("Forgot password error:", error);
        return res.status(500).json({ message: "Server error" });
    }
};

export const verifyResetCode = async (req: Request, res: Response) => {
    try {
        const { email, code } = req.body ?? {};
        if (!email || !code) return res.status(400).json({ message: "Email and code are required." });
        const valid = await verifyResetCodeSvc(String(email), String(code));
        if (!valid) return res.status(400).json({ message: "That code is invalid or has expired." });
        return res.status(200).json({ message: "Code verified." });
    } catch (error) {
        console.error("Verify reset code error:", error);
        return res.status(500).json({ message: "Server error" });
    }
};

export const resetPassword = async (req: Request, res: Response) => {
    try {
        const { email, code, newPassword } = req.body ?? {};
        if (!email || !code || !newPassword) {
            return res.status(400).json({ message: "Email, code and new password are required." });
        }
        await completePasswordResetSvc({ email: String(email), code: String(code), newPassword: String(newPassword) });
        return res.status(200).json({ message: "Password reset. Sign in with your new password." });
    } catch (error) {
        if (error instanceof AccountAccessError) {
            return res.status(400).json({ message: error.message });
        }
        console.error("Reset password error:", error);
        return res.status(500).json({ message: "Server error" });
    }
};

export const logoutUser = async (req: Request, res: Response) => {
    const refreshToken = req.cookies.refresh_token;
    
    let user_id = undefined;

    if (refreshToken) {
        const tokenRecord = await prisma.refreshToken.findUnique({
            where: { token: refreshToken }
        });
        if (tokenRecord) {
            user_id = tokenRecord.user_id;
            await prisma.refreshToken.deleteMany({ where: { token: refreshToken } });
        }
    }
    res.clearCookie('access_token', AUTH_COOKIE_BASE);
    res.clearCookie('refresh_token', AUTH_COOKIE_BASE);

    if (user_id) {
        await AuditService.logAction({
            userId: user_id,
            action: "User Logged Out",
            moduleName: "Authentication",
            ipAddress: req.ip,
            userAgent: req.headers["user-agent"],
        });
    }

    return res.status(200).json({ message: "Logged out" });
};

export const refreshUserToken = async (req: Request, res: Response) => {
    const refreshToken = req.cookies.refresh_token;
    if (!refreshToken) {
        return res.status(401).json({ message: "No refresh token" });
    }

    const tokenRecord = await prisma.refreshToken.findUnique({
        where: { token: refreshToken },
        include: { user: true }
    });

    if (!tokenRecord || tokenRecord.expires_at < new Date()) {
        if (tokenRecord) {
            await prisma.refreshToken.delete({ where: { id: tokenRecord.id } });
        }
        res.clearCookie('access_token', AUTH_COOKIE_BASE);
        res.clearCookie('refresh_token', AUTH_COOKIE_BASE);
        return res.status(401).json({ message: "Invalid or expired refresh token" });
    }

    // 1. Retire the old refresh token. Keep it alive for a 20-second grace
    //    window instead of deleting outright: when the 15-min access token
    //    expires while the app is busy, several requests (or tabs) can hit
    //    /refresh within the same instant - without the grace the losers of
    //    that race send an already-deleted token, get 401, and the user is
    //    logged out mid-session. After 20s the row is expired and rejected
    //    like any stale token, so replay protection still holds.
    const grace = new Date(Date.now() + 20_000);
    await prisma.refreshToken.update({
        where: { id: tokenRecord.id },
        data: { expires_at: grace },
    });

    // 2. Generate a new access token
    const accessToken = signAccessToken(tokenRecord.user, tokenRecord.actorName);

    // 3. Generate a NEW refresh token and reset the 7-day clock
    const newRefreshToken = crypto.randomBytes(40).toString('hex');
    const newExpiresAt = new Date();
    newExpiresAt.setDate(newExpiresAt.getDate() + 7);

    await prisma.refreshToken.create({
        data: { token: newRefreshToken, user_id: tokenRecord.user.id, expires_at: newExpiresAt, actorName: tokenRecord.actorName }
    });

    // 4. Send both new tokens back to the browser
    res.cookie('access_token', accessToken, ACCESS_COOKIE);
    res.cookie('refresh_token', newRefreshToken, REFRESH_COOKIE);

    return res.status(200).json({ message: "Token refreshed and rotated" });
};
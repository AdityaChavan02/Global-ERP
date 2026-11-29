import * as mfa from "../services/mfa.service";
import { runWithActor } from "../utils/requestActor";
import { Request, Response } from "express";
import * as bcrypt from "bcrypt";
import { employmentClosed, hashToken, revokeSessions } from "../auth/session";
import { DUMMY_HASH, hashPassword, passwordProblem } from "../auth/passwords";
import crypto from "crypto";
import { siteOf, signInOptions } from "../services/passkey.service";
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
// Signed out when the website is closed or left idle (owner's decision, 2026-11-28). The cookies have no lifetime of
// their own, so the browser drops them on closing; the server ends a session not refreshed within IDLE_MS.
const IDLE_MS = 10 * 60 * 1000;
const ACCESS_COOKIE = { ...AUTH_COOKIE_BASE };
const REFRESH_COOKIE = { ...AUTH_COOKIE_BASE };

type SessionUser = {
    id: number; employee_id: string; department_id: string | null; role: any; is_ceo: boolean; email: string; username: string;
    mustChangePassword: boolean; organizationId?: string;
};

/** Signs the person in: tokens, cookies, the audit row, and the answer the app expects. Used after the password (and, where required, the second step). */
export async function finishLogin(req: Request, res: Response, user: SessionUser, actorName: string | null, extra: Record<string, unknown> = {}) {
    // The employee photo, so the shell avatar can show it instead of initials.
    const employee = user.employee_id
        ? await prisma.employee.findUnique({ where: { EMPNO: user.employee_id }, select: { photoDataUrl: true } })
        : null;

    const accessToken = signAccessToken(user, actorName);
    const refreshToken = crypto.randomBytes(40).toString("hex");
    const expiresAt = new Date(Date.now() + IDLE_MS);
    await prisma.refreshToken.create({ data: { token: hashToken(refreshToken), user_id: user.id, expires_at: expiresAt, actorName } });

    res.cookie("access_token", accessToken, ACCESS_COOKIE);
    res.cookie("refresh_token", refreshToken, REFRESH_COOKIE);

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
            name: user.username || user.email.split("@")[0],
            photo: employee?.photoDataUrl ?? null,
            must_change_password: user.mustChangePassword,
        },
        ...extra,
    });
}

export const loginUser = async (req: Request, res: Response) => {
    try {
        const { email, password } = req.body ?? {};
        const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : email;
        const trimmedPassword = typeof password === "string" ? password.trim() : password;
        const user = typeof normalizedEmail === "string"
            ? await prisma.user.findUnique({ where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email: normalizedEmail } } })
            : null;

        // The comparison runs even when there is no such login, so the timing does not reveal which emails exist.
        const matches = typeof trimmedPassword === "string" && (await bcrypt.compare(trimmedPassword, user?.password_hash ?? DUMMY_HASH));
        if (!user || !trimmedPassword || !matches) {
            if (user) {
                await AuditService.logAction({ userId: user.id, action: "Sign-in refused: wrong password", moduleName: "Authentication", recordId: user.email, ipAddress: req.ip, userAgent: req.headers["user-agent"] });
            }
            return res.status(401).json({ message: "Invalid email or password" });
        }
        if (await employmentClosed(user.employee_id)) {
            await AuditService.logAction({ userId: user.id, action: "Sign-in refused: login closed (employee has exited)", moduleName: "Authentication", recordId: user.email, ipAddress: req.ip, userAgent: req.headers["user-agent"] });
            return res.status(403).json({ message: "This login is closed. Please contact HR." });
        }

        // Online, a guessable password (for example a demonstration one) must be replaced before anything else.
        if (process.env.NODE_ENV === "production" && !user.mustChangePassword && passwordProblem(trimmedPassword as string, user)) {
            await prisma.user.update({ where: { id: user.id }, data: { mustChangePassword: true } });
            user.mustChangePassword = true;
        }

        return await afterSecretOk(req, res, user);
    } catch (error) {
        console.error("Login error:", error);
        return res.status(500).json({ message: "Server error" });
    }
};

/** Everything that follows a correct password or PIN: the director's name, the second step, then the session. */
export async function afterSecretOk(req: Request, res: Response, user: NonNullable<Awaited<ReturnType<typeof prisma.user.findUnique>>>) {
        // One shared Director login: whoever signs in says who they are, and that name is recorded on every action.
        let actorName: string | null = null;
        if (user.role === "DIRECTOR") {
            const given = typeof req.body?.directorName === "string" ? req.body.directorName.trim().replace(/\s+/g, " ") : "";
            if (given.length < 2 || given.length > 80) {
                return res.status(400).json({ code: "DIRECTOR_NAME_REQUIRED", message: "Enter your name to sign in to the Director login." });
            }
            actorName = given;
        }

        // Second step for people who can see salary, identity or access settings.
        const gate = await mfa.gate(user, req.body ?? {});
        if (gate.action === "code_required") {
            return res.status(401).json({ code: "MFA_REQUIRED", message: "Enter the 6-digit code from your authenticator app (or a recovery code)." });
        }
        if (gate.action === "bad_code") {
            await AuditService.logAction({ userId: user.id, action: "Sign-in refused: wrong second-step code", moduleName: "Authentication", recordId: user.email, ipAddress: req.ip, userAgent: req.headers["user-agent"] });
            return res.status(401).json({ code: "MFA_BAD_CODE", message: "That code is not right. Check the time on your phone and try again." });
        }
        if (gate.action === "setup") {
            return res.status(200).json({ code: "MFA_SETUP_REQUIRED", message: "Set up a passkey to continue.", setupToken: mfa.makeSetupToken(user.id, actorName) });
        }
        if (gate.action === "passkey") {
            const site = siteOf(req.get("origin"));
            if (!site) return res.status(400).json({ message: "Open the app at its own address to sign in." });
            return res.status(200).json({ code: "PASSKEY_REQUIRED", message: "Confirm with your passkey.", ticket: mfa.makeSetupToken(user.id, actorName), options: await signInOptions(user.id, site) });
        }
        return await finishLogin(req, res, user, actorName);
}

/** Authenticated: the user just proved who they are by logging in with a
 *  temp password (or chose to change it voluntarily) and sets a real one. */
export const setNewPassword = async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user?.id) {
            return res.status(401).json({ message: "Authentication required" });
        }
        const { newPassword, currentPassword } = req.body ?? {};
        const user = await prisma.user.findUnique({ where: { id: req.user.id } });
        if (!user) return res.status(401).json({ message: "Authentication required" });
        // Except on the very first sign-in, someone at an unlocked screen must still know the current password.
        if (!user.mustChangePassword && !(typeof currentPassword === "string" && (await bcrypt.compare(currentPassword.trim(), user.password_hash)))) {
            return res.status(400).json({ message: "Enter your current password correctly." });
        }
        const wanted = String(newPassword ?? "").trim();
        const problem = passwordProblem(wanted, user);
        if (problem) return res.status(400).json({ message: problem });
        const password_hash = await hashPassword(wanted);
        await prisma.user.update({
            where: { id: req.user.id },
            data: { password_hash, mustChangePassword: false },
        });
        // Every other session ends; this one carries on with a fresh token.
        await revokeSessions(req.user.id);
        const refreshToken = crypto.randomBytes(40).toString("hex");
        const actorName = typeof req.user.actor === "string" ? req.user.actor : null;
        await prisma.refreshToken.create({ data: { token: hashToken(refreshToken), user_id: user.id, expires_at: new Date(Date.now() + IDLE_MS), actorName } });
        res.cookie("access_token", signAccessToken(user, actorName), ACCESS_COOKIE);
        res.cookie("refresh_token", refreshToken, REFRESH_COOKIE);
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
        // Not awaited: an unknown email and a real one are answered equally fast.
        void requestPasswordResetSvc(String(email)).catch((e) => console.error("Password reset request failed:", e));
        return res.status(200).json({ message: "If that email has a login, a code is on its way: by email, or ask HR for it." });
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
            where: { token: hashToken(refreshToken) }
        });
        if (tokenRecord) {
            user_id = tokenRecord.user_id;
            await prisma.refreshToken.deleteMany({ where: { id: tokenRecord.id } });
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

/** Signs this login out everywhere except here. */
export const endOtherSessions = async (req: AuthRequest, res: Response) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) return res.status(401).json({ message: "Sign in again." });
    await revokeSessions(user.id);
    const actorName = typeof req.user?.actor === "string" ? req.user.actor : null;
    const refreshToken = crypto.randomBytes(40).toString("hex");
    await prisma.refreshToken.create({ data: { token: hashToken(refreshToken), user_id: user.id, expires_at: new Date(Date.now() + IDLE_MS), actorName } });
    res.cookie("access_token", signAccessToken(user, actorName), ACCESS_COOKIE);
    res.cookie("refresh_token", refreshToken, REFRESH_COOKIE);
    await AuditService.logAction({ userId: user.id, action: "Signed out other devices", moduleName: "Authentication", ipAddress: req.ip });
    return res.json({ success: true, message: "Every other device has been signed out." });
};

export const refreshUserToken = async (req: Request, res: Response) => {
    const refreshToken = req.cookies.refresh_token;
    if (!refreshToken) {
        return res.status(401).json({ message: "No refresh token" });
    }

    const tokenRecord = await prisma.refreshToken.findUnique({
        where: { token: hashToken(refreshToken) },
        include: { user: true }
    });

    const expired = !!tokenRecord && tokenRecord.expires_at < new Date();
    const closed = !!tokenRecord && (await employmentClosed(tokenRecord.user.employee_id));
    if (!tokenRecord || expired || closed) {
        if (tokenRecord) {
            // Cut short well before its seven days means it had already been exchanged: someone is using an old copy.
            const reused = expired && tokenRecord.expires_at.getTime() - tokenRecord.created_at.getTime() < IDLE_MS - 60_000;
            if ((reused && tokenRecord.user.role !== "DIRECTOR") || closed) {
                await revokeSessions(tokenRecord.user_id);
                await AuditService.logAction({ userId: tokenRecord.user_id, action: closed ? "Sessions ended: login closed" : "Sessions ended: an old sign-in token was used again", moduleName: "Authentication", ipAddress: req.ip, userAgent: req.headers["user-agent"] });
            } else {
                await prisma.refreshToken.deleteMany({ where: { id: tokenRecord.id } });
            }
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
    const newExpiresAt = new Date(Date.now() + IDLE_MS);

    await prisma.refreshToken.create({
        data: { token: hashToken(newRefreshToken), user_id: tokenRecord.user.id, expires_at: newExpiresAt, actorName: tokenRecord.actorName }
    });

    // 4. Send both new tokens back to the browser
    res.cookie('access_token', accessToken, ACCESS_COOKIE);
    res.cookie('refresh_token', newRefreshToken, REFRESH_COOKIE);

    return res.status(200).json({ message: "Token refreshed and rotated" });
};
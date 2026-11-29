import crypto from "crypto";
import { authenticator } from "otplib";
import QRCode from "qrcode";
import prisma from "../prisma/client";
import { hasPasskey, removeAll } from "./passkey.service";

/**
 * The second sign-in step (an authenticator app code) for everyone who can see salary, identity data or access settings
 * (compliance register C1). It is required when MFA_REQUIRED=true (set in production), and always for anyone who has switched it on.
 * Secrets are encrypted at rest. A code can be used once. Recovery codes are stored hashed and each works once.
 */
authenticator.options = { window: 1, step: 30, digits: 6 };

const key = () => crypto.createHash("sha256").update("mfa|" + (process.env.MFA_KEY || process.env.JWT_SECRET || "")).digest();
const seal = (s: string) => { const iv = crypto.randomBytes(12); const c = crypto.createCipheriv("aes-256-gcm", key(), iv); const e = Buffer.concat([c.update(s, "utf8"), c.final()]); return Buffer.concat([iv, c.getAuthTag(), e]).toString("base64"); };
const open = (b: string) => { const r = Buffer.from(b, "base64"); const d = crypto.createDecipheriv("aes-256-gcm", key(), r.subarray(0, 12)); d.setAuthTag(r.subarray(12, 28)); return Buffer.concat([d.update(r.subarray(28)), d.final()]).toString("utf8"); };
const hash = (s: string) => crypto.createHash("sha256").update("rc|" + s.replace(/[\s-]/g, "").toLowerCase()).digest("hex");

type U = { id: number; role: string; department_id: string | null; accessPacks?: string[] | null; employee_id?: string };
const PRIVILEGED_ROLES = new Set(["ADMIN", "SYSTEM_ADMIN", "DIRECTOR", "MANAGEMENT", "SENIOR_MANAGER", "HR"]);

/** Who must use the second step: leadership, HR, finance and admin people (anyone holding a pack). */
export function needsMfa(u: U): boolean {
    return PRIVILEGED_ROLES.has(String(u.role)) || (u.accessPacks?.length ?? 0) > 0 || u.department_id === "dept-hr";
}
const enforced = () => process.env.MFA_REQUIRED === "true";

type Row = { totp_enabled: boolean; totp_secret_enc: string | null; totp_last_step: string | null; totp_recovery: string[] };
const rowOf = async (id: number): Promise<Row> => (await prisma.$queryRaw<Row[]>`select totp_enabled, totp_secret_enc, totp_last_step::text, totp_recovery from "User" where id = ${id}`)[0];

export type Gate = { action: "pass" } | { action: "code_required" } | { action: "bad_code" } | { action: "setup" } | { action: "passkey" };

const wrong = new Map<number, { count: number; since: number }>();

export async function gate(user: U, body: { totpCode?: unknown; recoveryCode?: unknown }): Promise<Gate> {
    const r = await rowOf(user.id);
    const keyed = await hasPasskey(user.id);
    if (!r.totp_enabled && !keyed) {
        return enforced() && needsMfa(user) ? { action: "setup" } : { action: "pass" };
    }
    const code = typeof body.totpCode === "string" ? body.totpCode.replace(/\s/g, "") : "";
    const rec = typeof body.recoveryCode === "string" ? body.recoveryCode : "";
    if (!code && !rec) return keyed ? { action: "passkey" } : { action: "code_required" };
    // Five wrong codes pause this account's second step for 15 minutes, wherever the tries come from.
    const recent = wrong.get(user.id);
    const inWindow = !!recent && Date.now() - recent.since < 15 * 60_000;
    if (inWindow && recent!.count >= 5) return { action: "bad_code" };
    const miss = (): Gate => {
        wrong.set(user.id, inWindow ? { count: recent!.count + 1, since: recent!.since } : { count: 1, since: Date.now() });
        return { action: "bad_code" };
    };
    if (rec) {
        const h = hash(rec);
        if (!r.totp_recovery.includes(h)) return miss();
        await prisma.$executeRaw`update "User" set totp_recovery = array_remove(totp_recovery, ${h}) where id = ${user.id}`;
        return { action: "pass" };
    }
    if (!/^\d{6}$/.test(code) || !r.totp_secret_enc) return miss();
    if (!authenticator.check(code, open(r.totp_secret_enc))) return miss();
    // A code is good for one use: remember the time step it belonged to.
    const step = Math.floor(Date.now() / 30000);
    const done = await prisma.$executeRaw`update "User" set totp_last_step = ${step} where id = ${user.id} and (totp_last_step is null or totp_last_step < ${step})`;
    return done ? { action: "pass" } : { action: "bad_code" };
}

// A short-lived proof that the password was right, used only to set the second step up.
const sign = (s: string) => crypto.createHmac("sha256", key()).update(s).digest("hex").slice(0, 40);
export function makeSetupToken(userId: number, actor: string | null): string {
    const body = `${userId}|${Date.now() + 10 * 60_000}|${Buffer.from(actor ?? "").toString("base64url")}`;
    return `${body}|${sign(body)}`;
}
export function readSetupToken(t: unknown): { userId: number; actor: string | null } | null {
    if (typeof t !== "string") return null;
    const p = t.split("|");
    if (p.length !== 4) return null;
    const body = `${p[0]}|${p[1]}|${p[2]}`;
    const exp = sign(body);
    if (p[3].length !== exp.length || !crypto.timingSafeEqual(Buffer.from(p[3]), Buffer.from(exp)) || Number(p[1]) < Date.now()) return null;
    const actor = Buffer.from(p[2], "base64url").toString() || null;
    return { userId: Number(p[0]), actor };
}

export async function startSetup(userId: number, email: string) {
    const secret = authenticator.generateSecret();
    await prisma.$executeRaw`update "User" set totp_secret_enc = ${seal(secret)}, totp_enabled = false, totp_last_step = null where id = ${userId}`;
    const otpauth = authenticator.keyuri(email, process.env.MFA_ISSUER || "ClusterHR", secret);
    return { secret, otpauth, qr: await QRCode.toDataURL(otpauth, { margin: 1, width: 220 }) };
}

export async function confirmSetup(userId: number, code: unknown): Promise<string[] | null> {
    const r = await rowOf(userId);
    if (!r.totp_secret_enc || typeof code !== "string" || !/^\d{6}$/.test(code.replace(/\s/g, ""))) return null;
    if (!authenticator.check(code.replace(/\s/g, ""), open(r.totp_secret_enc))) return null;
    const codes = Array.from({ length: 8 }, () => crypto.randomBytes(5).toString("hex"));
    const step = Math.floor(Date.now() / 30000);
    await prisma.$executeRaw`update "User" set totp_enabled = true, totp_last_step = ${step}, totp_recovery = ${codes.map(hash)} where id = ${userId}`;
    return codes.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`);
}

export async function resetFor(userId: number) {
    await prisma.$executeRaw`update "User" set totp_enabled = false, totp_secret_enc = null, totp_last_step = null, totp_recovery = ARRAY[]::TEXT[] where id = ${userId}`;
    await removeAll(userId);
}

/** One-time codes for the day the device is lost. Shown once; stored hashed. */
export async function newRecoveryCodes(userId: number): Promise<string[]> {
    const codes = Array.from({ length: 8 }, () => crypto.randomBytes(5).toString("hex"));
    await prisma.$executeRaw`update "User" set totp_recovery = ${codes.map(hash)} where id = ${userId}`;
    return codes.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`);
}
export const isEnabled = async (userId: number) => (await rowOf(userId)).totp_enabled;

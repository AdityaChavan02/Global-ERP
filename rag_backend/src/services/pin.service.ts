/**
 * Sign-in with email or mobile number and a 6-digit PIN, no password.
 * Six digits alone are easy to guess, so the PIN works only on a device that was set up for it (a long random token
 * kept by that browser), is stored with a server-side secret mixed in, and stops working after five wrong tries.
 */
import crypto from "crypto";
import * as bcrypt from "bcrypt";
import prisma from "../prisma/client";
import { DEFAULT_ORG_ID } from "../config/defaultOrg";
import { DUMMY_HASH } from "../auth/passwords";

export const PIN_TRIES = 5;
const peppered = (pin: string) => crypto.createHmac("sha256", process.env.PIN_PEPPER || process.env.JWT_SECRET || "").update(`pin|${pin}`).digest("base64");
const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

export function pinProblem(pin: unknown): string | null {
    if (typeof pin !== "string" || !/^[0-9]{6}$/.test(pin)) return "The PIN must be 6 digits.";
    const repeats = new Set(pin).size === 1 || pin === pin.slice(0, 2).repeat(3) || pin === pin.slice(0, 3).repeat(2);
    if (repeats || "01234567890".includes(pin) || "09876543210".includes(pin)) return "That PIN is too easy to guess. Choose another.";
    return null;
}

/** The one login behind an email address or a mobile number. A number shared by two logins matches neither. */
export async function loginFor(identifier: unknown) {
    const given = typeof identifier === "string" ? identifier.trim().toLowerCase() : "";
    if (given.includes("@")) return prisma.user.findUnique({ where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email: given } } });
    const onlyDigits = (v: string | null) => (v ?? "").replace(/[^0-9]/g, "").slice(-10);
    const digits = onlyDigits(given);
    if (digits.length !== 10) return null;
    const end = digits.slice(-4);
    const near = await prisma.employee.findMany({ where: { OR: [{ presentMobile: { contains: end } }, { permanentMobile: { contains: end } }] }, select: { EMPNO: true, presentMobile: true, permanentMobile: true } });
    const empnos = near.filter((e) => onlyDigits(e.presentMobile) === digits || onlyDigits(e.permanentMobile) === digits).map((e) => e.EMPNO);
    if (!empnos.length) return null;
    const users = await prisma.user.findMany({ where: { employee_id: { in: empnos } }, take: 2 });
    return users.length === 1 ? users[0] : null;
}

export async function hasPin(userId: number): Promise<boolean> {
    const rows = await prisma.$queryRaw<{ failed: number }[]>`select failed from user_pins where user_id = ${userId}`;
    return !!rows[0] && rows[0].failed < PIN_TRIES;
}

async function trustDevice(userId: number): Promise<string> {
    const token = crypto.randomBytes(32).toString("base64url");
    await prisma.$executeRaw`insert into user_pin_devices (token_hash, user_id) values (${sha(token)}, ${userId})`;
    // At most five devices; the longest unused one goes first.
    await prisma.$executeRaw`delete from user_pin_devices where user_id = ${userId} and token_hash not in (select token_hash from user_pin_devices where user_id = ${userId} order by coalesce(last_used_at, created_at) desc limit 5)`;
    return token;
}

/** Saves the PIN and makes this browser one it works on. Returns the token the browser keeps. */
export async function setPin(userId: number, pin: string): Promise<string> {
    const hash = await bcrypt.hash(peppered(pin), 12);
    await prisma.$executeRaw`insert into user_pins (user_id, pin_hash, failed, set_at) values (${userId}, ${hash}, 0, now()) on conflict (user_id) do update set pin_hash = ${hash}, failed = 0, set_at = now()`;
    return trustDevice(userId);
}

/** After a full sign-in on a new device: let the existing PIN work here too. */
export async function addDevice(userId: number): Promise<string | null> {
    return (await hasPin(userId)) ? trustDevice(userId) : null;
}

export async function clearPin(userId: number): Promise<void> {
    await prisma.$executeRaw`delete from user_pins where user_id = ${userId}`;
    await prisma.$executeRaw`delete from user_pin_devices where user_id = ${userId}`;
}

export type PinCheck = "ok" | "wrong" | "locked" | "new_device";
export async function checkPin(userId: number | null, pin: unknown, device: unknown): Promise<PinCheck> {
    // A shared computer may hold tokens for several people; any one of this person's will do.
    const tokens = (Array.isArray(device) ? device : [device]).filter((t): t is string => typeof t === "string" && t.length > 20 && t.length < 200).slice(0, 5).map(sha);
    const known = userId && tokens.length
        ? await prisma.$queryRaw<{ pin_hash: string; token_hash: string }[]>`select p.pin_hash, d.token_hash from user_pins p join user_pin_devices d on d.user_id = p.user_id where p.user_id = ${userId} and d.token_hash = any(${tokens})`
        : [];
    if (!known[0]) { await bcrypt.compare(peppered(String(pin)), DUMMY_HASH); return "new_device"; }
    // The try is counted before the comparison, so parallel guesses cannot slip past the limit.
    const counted = await prisma.$executeRaw`update user_pins set failed = failed + 1 where user_id = ${userId} and failed < ${PIN_TRIES}`;
    if (!counted) return "locked";
    if (typeof pin !== "string" || !(await bcrypt.compare(peppered(pin), known[0].pin_hash))) return "wrong";
    await prisma.$executeRaw`update user_pins set failed = 0 where user_id = ${userId}`;
    await prisma.$executeRaw`update user_pin_devices set last_used_at = now() where token_hash = ${known[0].token_hash}`;
    return "ok";
}

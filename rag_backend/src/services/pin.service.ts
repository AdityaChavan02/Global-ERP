/**
 * Sign-in with mobile number and a 6-digit PIN (owner's decision, 2026-11-30: no email or password online).
 *
 * A login that has no PIN yet takes the company's starting PIN, which only lets the person choose their own. Logins
 * that can see other people's money or identity (and administrators) do NOT take it: each gets its own starting PIN.
 * Five wrong tries pause the account for 15 minutes; fifteen in a row stop it until an administrator resets it.
 */
import crypto from "crypto";
import * as bcrypt from "bcrypt";
import prisma from "../prisma/client";
import { needsMfa } from "./mfa.service";

const START = () => process.env.PIN_START || "112026";
const HARD_LIMIT = 15;
const secret = () => process.env.PIN_PEPPER || process.env.JWT_SECRET || "";
const peppered = (pin: string) => crypto.createHmac("sha256", secret()).update(`pin|${pin}`).digest("base64");
const sign = (s: string) => crypto.createHmac("sha256", secret()).update(`pin-new|${s}`).digest("hex");

export const tenDigits = (v: unknown) => (typeof v === "string" ? v.replace(/[^0-9]/g, "").slice(-10) : "");

type U = NonNullable<Awaited<ReturnType<typeof prisma.user.findUnique>>>;
export const sensitive = (u: U) => needsMfa(u as never) || u.role === "DIRECTOR" || Object.keys((u.areaAccess as object | null) ?? {}).length > 0;

export function pinProblem(pin: unknown): string | null {
    if (typeof pin !== "string" || !/^[0-9]{6}$/.test(pin)) return "The PIN must be 6 digits.";
    if (pin === START()) return "Choose a PIN of your own, not the starting one.";
    const repeats = new Set(pin).size === 1 || pin === pin.slice(0, 2).repeat(3) || pin === pin.slice(0, 3).repeat(2);
    if (repeats || "01234567890".includes(pin) || "09876543210".includes(pin)) return "That PIN is too easy to guess. Choose another.";
    return null;
}

export async function userByMobile(mobile: unknown): Promise<U | null> {
    const digits = tenDigits(mobile);
    if (digits.length !== 10) return null;
    const rows = await prisma.$queryRaw<{ user_id: number }[]>`select user_id from login_mobiles where mobile = ${digits}`;
    return rows[0] ? prisma.user.findUnique({ where: { id: rows[0].user_id } }) : null;
}

type Row = { pin_hash: string; failed: number; must_change: boolean; locked_until: Date | null };
const rowOf = async (userId: number) => (await prisma.$queryRaw<Row[]>`select pin_hash, failed, must_change, locked_until from user_pins where user_id = ${userId}`)[0];

export type PinCheck = "ok" | "new" | "wrong" | "locked";
export async function checkPin(user: U, pin: unknown): Promise<PinCheck> {
    const given = typeof pin === "string" ? pin : "";
    const row = await rowOf(user.id);
    if (!row) return !sensitive(user) && given === START() ? "new" : "wrong";
    // The try is counted before the comparison, so parallel guesses cannot slip past the limit.
    const counted = await prisma.$executeRaw`update user_pins set failed = failed + 1 where user_id = ${user.id} and failed < ${HARD_LIMIT} and (locked_until is null or locked_until < (now() at time zone 'utc'))`;
    if (!counted) return "locked";
    if (!(await bcrypt.compare(peppered(given), row.pin_hash))) {
        await prisma.$executeRaw`update user_pins set locked_until = (now() at time zone 'utc') + interval '15 minutes' where user_id = ${user.id} and failed % 5 = 0`;
        return "wrong";
    }
    await prisma.$executeRaw`update user_pins set failed = 0, locked_until = null where user_id = ${user.id}`;
    return row.must_change ? "new" : "ok";
}

/** True while the person still has to choose a PIN of their own. */
export async function needsNewPin(userId: number): Promise<boolean> {
    const row = await rowOf(userId);
    return !row || row.must_change;
}

async function save(userId: number, pin: string, mustChange: boolean): Promise<void> {
    const hash = await bcrypt.hash(peppered(pin), 12);
    await prisma.$executeRaw`insert into user_pins (user_id, pin_hash, failed, set_at, must_change, locked_until) values (${userId}, ${hash}, 0, now(), ${mustChange}, null)
        on conflict (user_id) do update set pin_hash = ${hash}, failed = 0, set_at = now(), must_change = ${mustChange}, locked_until = null`;
}
export const setPin = (userId: number, pin: string) => save(userId, pin, false);

/** A starting PIN for one sensitive login. Returned once, to be handed to that person. */
export async function giveStartingPin(userId: number): Promise<string> {
    let pin = "";
    do { pin = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0"); } while (pinProblem(pin));
    await save(userId, pin, true);
    return pin;
}

export async function clearPin(userId: number): Promise<void> {
    await prisma.$executeRaw`delete from user_pins where user_id = ${userId}`;
}

/** Proof that the starting PIN was just entered. Good for ten minutes and only for choosing the new PIN. */
export function newPinTicket(userId: number): string {
    const body = `${userId}|${Date.now() + 10 * 60_000}`;
    return `${body}|${sign(body)}`;
}
export function readNewPinTicket(t: unknown): number | null {
    const p = typeof t === "string" ? t.split("|") : [];
    if (p.length !== 3) return null;
    const expected = sign(`${p[0]}|${p[1]}`);
    if (p[2].length !== expected.length || !crypto.timingSafeEqual(Buffer.from(p[2]), Buffer.from(expected))) return null;
    return Number(p[1]) > Date.now() ? Number(p[0]) : null;
}

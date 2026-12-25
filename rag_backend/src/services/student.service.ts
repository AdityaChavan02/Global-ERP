/**
 * Outside students of the training centre. Their records and sign-in are kept apart from staff: a student session is
 * signed with its own key and lives in its own cookie, so no staff route can recognise it.
 */
import crypto from "crypto";
import * as bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { Request, Response, NextFunction } from "express";
import type { Student } from "@prisma/client";
import prisma from "../prisma/client";
import { jwtSecret } from "../config/secrets";
import { pinProblem, tenDigits } from "./pin.service";

export const STUDENT_COOKIE = "student_token";
const key = () => crypto.createHmac("sha256", jwtSecret()).update("student-session").digest("hex");
const peppered = (pin: string) => crypto.createHmac("sha256", process.env.PIN_PEPPER || jwtSecret()).update(`student-pin|${pin}`).digest("base64");
const HARD_LIMIT = 15;

export function ageOn(dob: string, now = new Date()): number {
    const d = new Date(`${dob}T00:00:00`);
    const before = now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate());
    return now.getFullYear() - d.getFullYear() - (before ? 1 : 0);
}

/** Why this student may not be given a sign-in yet. Under 18 needs a parent's or guardian's recorded consent. */
export function loginBlock(s: Pick<Student, "dateOfBirth" | "guardianName" | "guardianMobile" | "consentAt">): string | null {
    if (ageOn(s.dateOfBirth) >= 18) return null;
    if (!s.guardianName || !s.guardianMobile) return "This student is under 18. Add the parent or guardian's name and mobile first.";
    if (!s.consentAt) return "This student is under 18. Record the parent or guardian's consent first.";
    return null;
}

/** A new starting PIN, returned once to be handed to the student, who must then choose their own. */
export async function giveStartingPin(id: string): Promise<string> {
    let pin = "";
    do { pin = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0"); } while (pinProblem(pin));
    await prisma.student.update({ where: { id }, data: { pinHash: await bcrypt.hash(peppered(pin), 12), pinMustChange: true, pinFailed: 0, lockedUntil: null, loginEnabled: true, sessionsValidFrom: new Date() } });
    return pin;
}

export async function setOwnPin(id: string, pin: string): Promise<void> {
    await prisma.student.update({ where: { id }, data: { pinHash: await bcrypt.hash(peppered(pin), 12), pinMustChange: false, pinFailed: 0, lockedUntil: null, sessionsValidFrom: new Date(Math.floor(Date.now() / 1000) * 1000) } });
}

/** By student number, or by mobile when only one student has it (brothers and sisters often share a parent's phone). */
export async function findForSignIn(login: unknown): Promise<Student | null> {
    const text = typeof login === "string" ? login.trim() : "";
    const digits = tenDigits(text);
    if (/^[0-9+\s-]{10,}$/.test(text) && digits.length === 10) {
        const rows = await prisma.student.findMany({ where: { mobile: digits, loginEnabled: true }, take: 2 });
        return rows.length === 1 ? rows[0] : null;
    }
    return text ? prisma.student.findUnique({ where: { studentNo: text.toUpperCase() } }) : null;
}

export async function checkStudentPin(s: Student, pin: unknown): Promise<"ok" | "new" | "wrong" | "locked"> {
    if (!s.loginEnabled || !s.pinHash) return "wrong";
    // Counted before comparing, so parallel guesses cannot slip past the limit.
    const counted = await prisma.student.updateMany({ where: { id: s.id, pinFailed: { lt: HARD_LIMIT }, OR: [{ lockedUntil: null }, { lockedUntil: { lt: new Date() } }] }, data: { pinFailed: { increment: 1 } } });
    if (!counted.count) return "locked";
    if (!(await bcrypt.compare(peppered(typeof pin === "string" ? pin : ""), s.pinHash))) {
        const failed = (await prisma.student.findUnique({ where: { id: s.id }, select: { pinFailed: true } }))!.pinFailed;
        if (failed % 5 === 0) await prisma.student.update({ where: { id: s.id }, data: { lockedUntil: new Date(Date.now() + 15 * 60_000) } });
        return "wrong";
    }
    await prisma.student.update({ where: { id: s.id }, data: { pinFailed: 0, lockedUntil: null } });
    return s.pinMustChange ? "new" : "ok";
}

// Tied to the PIN that earned it, so a ticket dies as soon as the office gives a new starting PIN.
const pinMark = (s: Pick<Student, "pinHash">) => crypto.createHash("sha256").update(s.pinHash ?? "").digest("hex").slice(0, 16);
export const newPinTicket = (s: Student) => jwt.sign({ sid: s.id, use: "new-pin", v: pinMark(s) }, key(), { expiresIn: "10m" });

/** The student this ticket is for, if it is still good. */
export async function studentForTicket(t: unknown): Promise<Student | null> {
    let d: { sid?: string; use?: string; v?: string };
    try { d = jwt.verify(String(t), key(), { algorithms: ["HS256"] }) as typeof d; } catch { return null; }
    const s = d.use === "new-pin" && d.sid ? await prisma.student.findUnique({ where: { id: d.sid } }) : null;
    return s && s.loginEnabled && s.pinMustChange && d.v === pinMark(s) ? s : null;
}

const cookieOptions = () => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" });
export const startSession = (res: Response, id: string) =>
    res.cookie(STUDENT_COOKIE, jwt.sign({ sid: id, use: "session" }, key(), { expiresIn: "12h" }), cookieOptions());
export const endSession = (res: Response) => res.clearCookie(STUDENT_COOKIE, cookieOptions());

export type StudentRequest = Request & { student?: Student };
export function requireStudent(req: StudentRequest, res: Response, next: NextFunction) {
    (async () => {
        let d: { sid?: string; use?: string; iat?: number };
        try { d = jwt.verify(req.cookies?.[STUDENT_COOKIE] ?? "", key(), { algorithms: ["HS256"] }) as typeof d; }
        catch { return res.status(401).json({ message: "Please sign in." }); }
        const s = d.use === "session" && d.sid ? await prisma.student.findUnique({ where: { id: d.sid } }) : null;
        const from = s?.sessionsValidFrom ? Math.floor(s.sessionsValidFrom.getTime() / 1000) : 0;
        if (!s || !s.loginEnabled || s.pinMustChange || Number(d.iat ?? 0) < from) return res.status(401).json({ message: "Please sign in." });
        req.student = s;
        next();
    })().catch(next);
}

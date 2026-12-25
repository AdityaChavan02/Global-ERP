/** What a student can do: sign in and read their own record. Nothing else. */
import { Router, Request, Response } from "express";
import prisma from "../prisma/client";
import * as S from "../services/student.service";
import { pinProblem } from "../services/pin.service";
import { createRateLimiter } from "../middleware/rateLimit";
import { renderCertificate } from "../services/certificatePdf.service";
import { attendanceSummary } from "../services/studentRegister.service";

const router = Router();
const run = (work: (req: any, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
    work(req, res).catch((e) => { console.error("[student] failed:", e); res.status(500).json({ message: "Server error" }); });
};
const limit = createRateLimiter({ windowMs: 15 * 60_000, max: 15, keyFn: (req) => `student:${req.ip}:${String(req.body?.login ?? "")}`, message: "Too many tries. Please wait a few minutes." });
// Student numbers run in order, so tries are also counted per address (a classroom shares one, hence the room).
const perAddress = createRateLimiter({ windowMs: 15 * 60_000, max: 100, keyFn: (req) => `student-ip:${req.ip}`, message: "Too many tries. Please wait a few minutes." });
// One answer for a wrong PIN and a locked account, so neither shows which numbers exist.
const NOT_RIGHT = "Student number or PIN is not right. After several tries, wait 15 minutes or ask the training office for a new PIN.";

router.post("/sign-in", perAddress, limit, run(async (req, res) => {
    const s = await S.findForSignIn(req.body?.login);
    const result = s ? await S.checkStudentPin(s, req.body?.pin) : "wrong";
    if (!s || result === "wrong" || result === "locked") return res.status(401).json({ message: NOT_RIGHT });
    const blocked = S.loginBlock(s);
    if (blocked) return res.status(403).json({ message: "Your sign-in is not ready. Please ask the training office." });
    if (result === "new") return res.json({ newPin: true, ticket: S.newPinTicket(s) });
    S.startSession(res, s.id);
    return res.json({ success: true });
}));

router.post("/new-pin", limit, run(async (req, res) => {
    const s = await S.studentForTicket(req.body?.ticket);
    if (!s) return res.status(410).json({ message: "That took too long. Please sign in again with your starting PIN." });
    const problem = pinProblem(req.body?.pin);
    if (problem) return res.status(400).json({ message: problem });
    await S.setOwnPin(s.id, req.body.pin);
    S.startSession(res, s.id);
    return res.json({ success: true });
}));

router.post("/sign-out", (_req, res) => { S.endSession(res); res.json({ success: true }); });

const tail = (v: string | null) => (v ? `XXXX${v.slice(-4)}` : null);
router.get("/me", S.requireStudent, run(async (req: S.StudentRequest, res) => {
    const s = req.student!;
    const rows = await prisma.enrolment.findMany({ where: { studentId: s.id }, include: { batch: { include: { course: true } } } });
    const attendance = await attendanceSummary({ studentId: s.id });
    res.set("Cache-Control", "no-store");
    return res.json({
        profile: {
            studentNo: s.studentNo, name: s.name, dateOfBirth: s.dateOfBirth, gender: s.gender, bloodGroup: s.bloodGroup, mobile: s.mobile, email: s.email,
            presentAddress: s.presentAddress, permanentAddress: s.permanentAddress, fatherName: s.fatherName, motherName: s.motherName,
            guardianName: s.guardianName, guardianMobile: s.guardianMobile, education: s.education, aadhaar: tail(s.aadhaar), panNo: tail(s.panNo), bankAccountNumber: tail(s.bankAccountNumber),
        },
        courses: rows.map((e) => ({
            id: e.id, course: e.batch.course.name, batch: e.batch.name, startDate: e.batch.startDate, endDate: e.batch.endDate, timing: e.batch.timing, venue: e.batch.venue, trainer: e.batch.trainer,
            status: e.status, marks: e.marks, maxMarks: e.maxMarks, result: e.result, certificateNo: e.status === "COMPLETED" ? e.certificateNo : null, placedAt: e.placedAt, placementRole: e.placementRole,
            attendance: attendance.get(`${e.batchId}|${s.id}`) ?? { present: 0, total: 0 },
        })),
    });
}));

router.get("/certificate/:id", S.requireStudent, run(async (req: S.StudentRequest, res) => {
    const e = await prisma.enrolment.findFirst({ where: { id: String(req.params.id), studentId: req.student!.id, status: "COMPLETED", certificateNo: { not: null } }, include: { batch: { include: { course: true } } } });
    if (!e) return res.status(404).json({ message: "No certificate yet." });
    const pdf = await renderCertificate({ name: req.student!.name, training: e.batch.course.name, certificateNo: e.certificateNo!, date: e.certificateOn!, hours: e.batch.course.durationHours, trainer: e.batch.trainer });
    res.type("application/pdf").attachment(`${e.certificateNo}.pdf`).send(pdf);
}));

export default router;

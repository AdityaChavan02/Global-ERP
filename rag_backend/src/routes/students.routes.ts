/** The training centre's register, for whoever holds the Training module. */
import { Router, Response } from "express";
import prisma from "../prisma/client";
import { authMiddleware, AuthRequest } from "../middleware/authMiddleware";
import { requireAuth } from "../middleware/rbac";
import { requireArea } from "../utils/areaAccess";
import { AuditService } from "../services/audit.service";
import * as S from "../services/student.service";
import { tenDigits } from "../services/pin.service";
import { attendanceSummary } from "../services/studentRegister.service";

const router = Router();
router.use(authMiddleware, requireAuth, requireArea("training", { needAll: true }));
router.use(requireArea("hr_preview"));

const run = (work: (req: AuthRequest, res: Response) => Promise<unknown>) => (req: AuthRequest, res: Response) => {
    work(req, res).catch((e) => {
        if (e?.code === "P2002") return res.status(409).json({ message: "That is already on record." });
        if (e?.code === "P2025" || e?.code === "P2003") return res.status(404).json({ message: "Not found." });
        console.error("[students] failed:", e);
        res.status(500).json({ message: "Server error" });
    });
};
const log = (req: AuthRequest, action: string, recordId: string) => AuditService.logAction({ userId: req.user!.id, action, recordId, moduleName: "Training", ipAddress: req.ip, userAgent: req.headers["user-agent"] });

const TEXT = ["name", "dateOfBirth", "gender", "bloodGroup", "nationality", "maritalStatus", "mobile", "email", "presentAddress", "permanentAddress", "fatherName", "motherName",
    "guardianName", "guardianRelation", "guardianMobile", "emergencyName", "emergencyMobile", "education", "aadhaar", "panNo", "bankName", "bankAccountNumber", "bankIfscCode", "status", "admissionDate"] as const;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const todayInIndia = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
/** Only the listed fields, trimmed. Returns a message when something is wrong. */
function studentData(body: Record<string, unknown>, creating: boolean): Record<string, any> | string {
    const data: Record<string, any> = {};
    for (const k of TEXT) if (typeof body[k] === "string") data[k] = (body[k] as string).trim().slice(0, 500) || null;
    for (const k of ["mobile", "guardianMobile", "emergencyMobile"]) if (data[k]) { data[k] = tenDigits(data[k]); if (data[k].length !== 10) return "Mobile numbers must have 10 digits."; }
    if ((creating || "name" in data) && !data.name) return "Enter the student's name.";
    if (creating || "dateOfBirth" in data) {
        const d = data.dateOfBirth;
        if (!d || !ISO.test(d) || Number.isNaN(Date.parse(d)) || S.ageOn(d) < 5 || S.ageOn(d) > 100) return "Enter a correct date of birth.";
    }
    if (data.status === null) delete data.status;
    if (data.status && !["ACTIVE", "COMPLETED", "DROPPED"].includes(data.status)) return "Unknown status.";
    return data;
}

// The list carries no identity or bank numbers.
router.get("/students", run(async (_req, res) => {
    const rows = await prisma.student.findMany({ orderBy: { studentNo: "desc" }, include: { enrolments: { include: { batch: { include: { course: true } } } } } });
    res.json({ students: rows.map((s) => ({ id: s.id, studentNo: s.studentNo, name: s.name, mobile: s.mobile, age: S.ageOn(s.dateOfBirth), status: s.status, loginEnabled: s.loginEnabled, courses: s.enrolments.map((e) => `${e.batch.course.name} (${e.batch.name})`) })) });
}));

router.get("/students/:id", run(async (req, res) => {
    const s = await prisma.student.findUnique({ where: { id: String(req.params.id) }, include: { enrolments: { include: { batch: { include: { course: true } } } } } });
    if (!s) return res.status(404).json({ message: "Student not found." });
    const { pinHash, pinFailed, lockedUntil, sessionsValidFrom, ...safe } = s;
    const attendance = await attendanceSummary({ studentId: s.id });
    await log(req, "Opened a student record", s.id);
    res.set("Cache-Control", "no-store");
    res.json({ student: { ...safe, age: S.ageOn(s.dateOfBirth), enrolments: s.enrolments.map((e) => ({ ...e, attendance: attendance.get(`${e.batchId}|${s.id}`) ?? { present: 0, total: 0 } })) } });
}));

router.post("/students", run(async (req, res) => {
    const data = studentData(req.body ?? {}, true);
    if (typeof data === "string") return res.status(400).json({ message: data });
    // Numbered from the highest so far; a clash with a second person saving at the same moment is retried.
    for (let attempt = 0; ; attempt++) {
        const last = await prisma.student.findFirst({ where: { studentNo: { startsWith: "STU-0" } }, orderBy: { studentNo: "desc" }, select: { studentNo: true } });
        const studentNo = `STU-${String((Number(last?.studentNo.slice(4)) || 0) + 1 + attempt).padStart(5, "0")}`;
        try {
            const s = await prisma.student.create({ data: { ...(data as { name: string; dateOfBirth: string }), studentNo, admissionDate: data.admissionDate ?? todayInIndia(), createdBy: req.user!.employee_id } });
            await log(req, "Added a student", s.id);
            return res.status(201).json({ id: s.id, studentNo });
        } catch (e: any) { if (e?.code !== "P2002" || attempt > 3) throw e; }
    }
}));

router.patch("/students/:id", run(async (req, res) => {
    const data = studentData(req.body ?? {}, false);
    if (typeof data === "string") return res.status(400).json({ message: data });
    const s = await prisma.student.update({ where: { id: String(req.params.id) }, data });
    // Leaving the course, or losing what an under-18 needs, closes the sign-in.
    if (s.loginEnabled && (s.status === "DROPPED" || S.loginBlock(s))) await prisma.student.update({ where: { id: s.id }, data: { loginEnabled: false } });
    await log(req, "Changed a student record", s.id);
    res.json({ success: true });
}));

router.post("/students/:id/consent", run(async (req, res) => {
    const by = String(req.body?.by ?? "").trim().slice(0, 120);
    const method = String(req.body?.method ?? "").trim().slice(0, 120);
    if (!by || !method) return res.status(400).json({ message: "Say who gave consent and how." });
    await prisma.student.update({ where: { id: String(req.params.id) }, data: { consentBy: by, consentMethod: method, consentAt: new Date(), consentRecordedBy: req.user!.employee_id } });
    await log(req, "Recorded a guardian's consent", String(req.params.id));
    res.json({ success: true });
}));

router.post("/students/:id/login", run(async (req, res) => {
    const s = await prisma.student.findUnique({ where: { id: String(req.params.id) } });
    if (!s) return res.status(404).json({ message: "Student not found." });
    const blocked = S.loginBlock(s) ?? (s.status === "DROPPED" ? "This student has left." : null);
    if (blocked) return res.status(400).json({ message: blocked });
    const startingPin = await S.giveStartingPin(s.id);
    await log(req, "Gave a student a starting PIN", s.id);
    res.json({ studentNo: s.studentNo, startingPin });
}));

router.delete("/students/:id/login", run(async (req, res) => {
    await prisma.student.update({ where: { id: String(req.params.id) }, data: { loginEnabled: false, sessionsValidFrom: new Date() } });
    await log(req, "Closed a student sign-in", String(req.params.id));
    res.json({ success: true });
}));

router.get("/courses", run(async (_req, res) => {
    res.json({ courses: await prisma.course.findMany({ orderBy: { name: "asc" }, include: { batches: { orderBy: { startDate: "desc" }, include: { _count: { select: { enrolments: true } } } } } }) });
}));
router.post("/courses", run(async (req, res) => {
    const name = String(req.body?.name ?? "").trim().slice(0, 200);
    if (!name) return res.status(400).json({ message: "Enter the course name." });
    const hours = Number(req.body?.durationHours);
    res.status(201).json(await prisma.course.create({ data: { name, description: String(req.body?.description ?? "").trim() || null, durationHours: hours > 0 ? hours : null } }));
}));
router.post("/batches", run(async (req, res) => {
    const b = req.body ?? {};
    const opt = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : null);
    if (!opt(b.name) || !opt(b.courseId)) return res.status(400).json({ message: "Choose the course and name the batch." });
    res.status(201).json(await prisma.courseBatch.create({ data: { courseId: b.courseId, name: opt(b.name)!, startDate: opt(b.startDate), endDate: opt(b.endDate), trainer: opt(b.trainer), venue: opt(b.venue), timing: opt(b.timing) } }));
}));
router.patch("/batches/:id", run(async (req, res) => {
    const status = String(req.body?.status ?? "");
    if (!["PLANNED", "ONGOING", "COMPLETED", "CANCELLED"].includes(status)) return res.status(400).json({ message: "Unknown status." });
    await prisma.courseBatch.update({ where: { id: String(req.params.id) }, data: { status } });
    res.json({ success: true });
}));

// One batch: who is in it, and the marks for one day.
router.get("/batches/:id", run(async (req, res) => {
    const date = ISO.test(String(req.query.date)) ? String(req.query.date) : todayInIndia();
    const batch = await prisma.courseBatch.findUnique({ where: { id: String(req.params.id) }, include: { course: true, enrolments: { include: { student: { select: { id: true, name: true, studentNo: true } } }, orderBy: { student: { name: "asc" } } } } });
    if (!batch) return res.status(404).json({ message: "Batch not found." });
    const day = new Map((await prisma.studentAttendance.findMany({ where: { batchId: batch.id, date } })).map((a) => [a.studentId, a.status]));
    const total = await attendanceSummary({ batchId: batch.id });
    res.json({ batch: { ...batch, enrolments: batch.enrolments.map((e) => ({ ...e, today: day.get(e.studentId) ?? null, attendance: total.get(`${batch.id}|${e.studentId}`) ?? { present: 0, total: 0 } })) }, date });
}));

router.post("/batches/:id/enrol", run(async (req, res) => {
    const ids = Array.isArray(req.body?.studentIds) ? (req.body.studentIds as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 500) : [];
    if (!ids.length) return res.status(400).json({ message: "Choose at least one student." });
    const made = await prisma.enrolment.createMany({ data: ids.map((studentId) => ({ batchId: String(req.params.id), studentId })), skipDuplicates: true });
    res.json({ added: made.count });
}));

router.put("/batches/:id/attendance", run(async (req, res) => {
    const date = String(req.body?.date ?? "");
    if (!ISO.test(date) || date > new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)) return res.status(400).json({ message: "Choose today or an earlier date." });
    const enrolled = new Set((await prisma.enrolment.findMany({ where: { batchId: String(req.params.id) }, select: { studentId: true } })).map((e) => e.studentId));
    const marks = (Array.isArray(req.body?.marks) ? req.body.marks : []).filter((m: any) => enrolled.has(m?.studentId) && ["PRESENT", "ABSENT", "LEAVE"].includes(m?.status));
    await prisma.$transaction(marks.map((m: { studentId: string; status: string }) => prisma.studentAttendance.upsert({
        where: { batchId_studentId_date: { batchId: String(req.params.id), studentId: m.studentId, date } },
        create: { batchId: String(req.params.id), studentId: m.studentId, date, status: m.status, markedBy: req.user!.employee_id },
        update: { status: m.status, markedBy: req.user!.employee_id },
    })));
    res.json({ saved: marks.length });
}));

router.patch("/enrolments/:id", run(async (req, res) => {
    const b = req.body ?? {};
    const data: Record<string, any> = {};
    for (const k of ["result", "placedAt", "placementRole", "placedOn"]) if (typeof b[k] === "string") data[k] = b[k].trim().slice(0, 200) || null;
    for (const k of ["marks", "maxMarks"]) if (b[k] !== undefined) data[k] = b[k] === "" || b[k] === null ? null : Number(b[k]);
    if (Object.values(data).some((v) => typeof v === "number" && (!Number.isFinite(v) || v < 0))) return res.status(400).json({ message: "Marks must be a number." });
    if (b.status !== undefined) {
        if (!["ENROLLED", "COMPLETED", "DROPPED"].includes(b.status)) return res.status(400).json({ message: "Unknown status." });
        data.status = b.status;
    }
    if (data.marks !== undefined || data.maxMarks !== undefined) {
        const was = await prisma.enrolment.findUnique({ where: { id: String(req.params.id) }, select: { marks: true, maxMarks: true } });
        const marks = data.marks !== undefined ? data.marks : was?.marks;
        const max = data.maxMarks !== undefined ? data.maxMarks : was?.maxMarks;
        if (marks != null && max != null && marks > max) return res.status(400).json({ message: "Marks cannot be more than the maximum." });
    }
    await prisma.enrolment.update({ where: { id: String(req.params.id) }, data });
    await log(req, "Changed a course record", String(req.params.id));
    res.json({ success: true });
}));

router.post("/enrolments/:id/certificate", run(async (req, res) => {
    const e = await prisma.enrolment.findUnique({ where: { id: String(req.params.id) } });
    if (!e || e.status !== "COMPLETED") return res.status(400).json({ message: "Mark the course completed first." });
    const certificateNo = e.certificateNo ?? `ECP-TR-${new Date().getFullYear()}-${e.id.slice(0, 8).toUpperCase()}`;
    await prisma.enrolment.update({ where: { id: e.id }, data: { certificateNo, certificateOn: e.certificateOn ?? new Date() } });
    await log(req, "Issued a student certificate", e.id);
    res.json({ certificateNo });
}));

export default router;

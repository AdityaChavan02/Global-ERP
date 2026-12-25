import { describe, it, expect, beforeAll, afterAll } from "vitest";
import jwt from "jsonwebtoken";
import type { AddressInfo } from "net";
import type { Server } from "http";
import { testPrisma as db } from "../helpers/testDb";

// The app's own client must point at the same throwaway database.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_SECRET = "test-only-secret-that-is-long-enough-for-the-app";
process.env.FIELD_KEY = "test-only-field-key-that-is-long-enough-123";

let server: Server, url = "";
const ids: Record<string, string> = {};
const tag = `T${Date.now() % 100000}`;

async function call(path: string, opts: { method?: string; body?: object; cookie?: string; bearer?: string } = {}) {
    const res = await fetch(url + path, {
        method: opts.method ?? (opts.body ? "POST" : "GET"),
        headers: { "Content-Type": "application/json", ...(opts.cookie ? { Cookie: opts.cookie } : {}), ...(opts.bearer ? { Authorization: `Bearer ${opts.bearer}` } : {}) },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    return { status: res.status, body: await res.json().catch(() => ({})), cookie: res.headers.get("set-cookie")?.split(";")[0] ?? "" };
}

beforeAll(async () => {
    const app = (await import("../../src/app")).default;
    server = app.listen(0);
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const S = await import("../../src/services/student.service");
    const course = await db.course.create({ data: { name: `Course ${tag}` } });
    const batch = await db.courseBatch.create({ data: { courseId: course.id, name: "B1" } });
    for (const [k, dob] of [["a", "2000-01-01"], ["b", "2001-01-01"]]) {
        const s = await db.student.create({ data: { studentNo: `STU-${tag}${k}`.toUpperCase(), name: `Student ${k}`, dateOfBirth: dob, aadhaar: "123412341234" } });
        ids[k] = s.id;
        ids[`${k}No`] = s.studentNo;
        ids[`${k}Enrol`] = (await db.enrolment.create({ data: { batchId: batch.id, studentId: s.id, status: "COMPLETED", certificateNo: `C-${tag}-${k}`, certificateOn: new Date() } })).id;
        ids[`${k}Pin`] = await S.giveStartingPin(s.id);
    }
}, 180_000);
afterAll(async () => { server?.close(); await db.$disconnect(); });

async function signIn(k: "a" | "b") {
    const first = await call("/api/student/sign-in", { body: { login: ids[`${k}No`], pin: ids[`${k}Pin`] } });
    expect(first.body.newPin).toBe(true);
    expect(first.cookie).toBe(""); // the starting PIN alone gives no session
    const done = await call("/api/student/new-pin", { body: { ticket: first.body.ticket, pin: "582047" } });
    expect(done.status).toBe(200);
    return done.cookie;
}

describe("student sign-in", () => {
    it("shows a student only their own record, with identity numbers hidden", async () => {
        const cookie = await signIn("a");
        const me = await call("/api/student/me", { cookie });
        expect(me.status).toBe(200);
        expect(me.body.profile.name).toBe("Student a");
        expect(me.body.profile.aadhaar).toBe("XXXX1234");
        expect(me.body.courses).toHaveLength(1);
        expect((await call(`/api/student/certificate/${ids.bEnrol}`, { cookie })).status).toBe(404);
    });

    it("cannot open any staff address", async () => {
        const cookie = await signIn("b");
        const token = cookie.split("=")[1];
        for (const path of ["/api/training-centre/students", "/api/training/trainings", "/api/notifications", "/api/holidays", "/api/me"]) {
            expect([path, (await call(path, { cookie })).status]).not.toEqual([path, 200]);
            // Nor by presenting the student session as if it were a staff sign-in.
            expect([path, (await call(path, { bearer: token })).status]).not.toEqual([path, 200]);
            expect([path, (await call(path, { cookie: `access_token=${token}` })).status]).not.toEqual([path, 200]);
        }
    });

    it("refuses a made-up token and a wrong PIN", async () => {
        const fake = jwt.sign({ sid: ids.a, use: "session" }, process.env.JWT_SECRET!);
        expect((await call("/api/student/me", { cookie: `student_token=${fake}` })).status).toBe(401);
        expect((await call("/api/student/sign-in", { body: { login: ids.aNo, pin: "000111" } })).status).toBe(401);
    });

    it("drops a ticket once a new starting PIN is given", async () => {
        const S = await import("../../src/services/student.service");
        const old = await S.giveStartingPin(ids.a);
        const first = await call("/api/student/sign-in", { body: { login: ids.aNo, pin: old } });
        await S.giveStartingPin(ids.a);
        expect((await call("/api/student/new-pin", { body: { ticket: first.body.ticket, pin: "736915" } })).status).toBe(410);
    });

    it("keeps an under-18 sign-in shut until consent is recorded", async () => {
        const S = await import("../../src/services/student.service");
        const young = { dateOfBirth: `${new Date().getFullYear() - 15}-01-01`, guardianName: "G", guardianMobile: "9999999999" };
        expect(S.loginBlock({ ...young, consentAt: null })).toMatch(/consent/);
        expect(S.loginBlock({ ...young, consentAt: new Date() })).toBeNull();
        expect(S.loginBlock({ ...young, guardianName: null, consentAt: new Date() })).toMatch(/guardian/);
    });
});

describe("the training office", () => {
    const staff: Record<string, string> = {};
    beforeAll(async () => {
        await db.organization.upsert({ where: { id: "default-org" }, update: {}, create: { id: "default-org", name: "Test", slug: "test" } as never });
        for (const [k, dept] of [["trainer", "Training & HR"], ["other", "Laser"]]) {
            const empno = `${tag}-${k}`;
            await db.employee.create({ data: { EMPNO: empno, name: k, department: dept } as never });
            const u = await db.user.create({ data: { employee_id: empno, username: empno, email: `${empno}@test.invalid`, password_hash: "x", role: "JUNIOR" } });
            staff[k] = jwt.sign({ id: u.id, employee_id: empno, empno, role: "JUNIOR" }, process.env.JWT_SECRET!);
        }
    }, 120_000);

    it("is open to the training department and closed to others", async () => {
        expect((await call("/api/training-centre/students", { bearer: staff.other })).status).toBe(403);
        const list = await call("/api/training-centre/students", { bearer: staff.trainer });
        expect(list.status).toBe(200);
        expect(JSON.stringify(list.body)).not.toContain("123412341234");
    });

    it("admits an under-18, holds the sign-in until consent, then records attendance", async () => {
        const bearer = staff.trainer;
        const year = new Date().getFullYear() - 16;
        const made = await call("/api/training-centre/students", { bearer, body: { name: "Young One", dateOfBirth: `${year}-01-01`, mobile: "9000000001" } });
        expect(made.status).toBe(201);
        const at = `/api/training-centre/students/${made.body.id}`;
        expect((await call(`${at}/login`, { bearer, body: {} })).status).toBe(400);
        expect((await call(at, { bearer, method: "PATCH", body: { guardianName: "Parent", guardianMobile: "9000000002" } })).status).toBe(200);
        expect((await call(`${at}/consent`, { bearer, body: { by: "Parent", method: "Signed form" } })).status).toBe(200);
        expect((await call(`${at}/login`, { bearer, body: {} })).body.startingPin).toMatch(/^\d{6}$/);

        const course = (await call("/api/training-centre/courses", { bearer, body: { name: `CNC ${tag}` } })).body;
        const batch = (await call("/api/training-centre/batches", { bearer, body: { courseId: course.id, name: "Morning" } })).body;
        expect((await call(`/api/training-centre/batches/${batch.id}/enrol`, { bearer, body: { studentIds: [made.body.id] } })).body.added).toBe(1);
        const date = new Date().toISOString().slice(0, 10);
        expect((await call(`/api/training-centre/batches/${batch.id}/attendance`, { bearer, method: "PUT", body: { date, marks: [{ studentId: made.body.id, status: "PRESENT" }, { studentId: ids.a, status: "PRESENT" }] } })).body.saved).toBe(1);
        const seen = await call(`/api/training-centre/batches/${batch.id}?date=${date}`, { bearer });
        expect(seen.body.batch.enrolments[0].attendance).toEqual({ present: 1, total: 1 });

        // Identity numbers are unreadable in the database and readable to the office.
        await call(at, { bearer, method: "PATCH", body: { aadhaar: "999988887777" } });
        expect((await db.student.findUnique({ where: { id: made.body.id } }))!.aadhaar).toMatch(/^enc:v1:/);
        expect((await call(at, { bearer })).body.student.aadhaar).toBe("999988887777");

        const enrolment = seen.body.batch.enrolments[0].id;
        expect((await call(`/api/training-centre/enrolments/${enrolment}`, { bearer, method: "PATCH", body: { marks: "90", maxMarks: "50" } })).status).toBe(400);
    });
});

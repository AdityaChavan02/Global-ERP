import { describe, it, expect, beforeAll, afterAll } from "vitest";
import jwt from "jsonwebtoken";
import type { AddressInfo } from "net";
import type { Server } from "http";
import { testPrisma as db } from "../helpers/testDb";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_SECRET = "test-only-secret-that-is-long-enough-for-the-app";

let server: Server, url = "";
const tag = `F${Date.now() % 100000}`;
const staff: Record<string, string> = {};
const id = (k: string) => `${tag}-${k}`;
const call = async (who: string, path: string, method = "GET", body?: object) => {
    const res = await fetch(url + path, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${staff[who]}` }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json().catch(() => ({})) as any };
};
const start = async (who: string, kind: string, subject?: string) => call(who, "/api/hr-forms", "POST", { kind, subjectId: subject && id(subject) });
const act = (who: string, form: string, action: string, data: object = {}) => call(who, `/api/hr-forms/${form}`, "PATCH", { action, data });

beforeAll(async () => {
    // The flows below are how it works once released to everyone; the last test covers the admin-and-HR limit.
    (await import("../../src/utils/preview")).preview.hrOnly = false;
    const app = (await import("../../src/app")).default;
    server = app.listen(0);
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await db.organization.upsert({ where: { id: "default-org" }, update: {}, create: { id: "default-org", name: "Test", slug: "test" } as never });
    const people = [["hr", "HR & Administration", "HR", null], ["boss", "Laser", "TEAM_LEADER", null], ["emp", "Laser", "JUNIOR", "boss"], ["mate", "Laser", "JUNIOR", "boss"], ["other", "Machine Shop", "JUNIOR", null]] as const;
    for (const [k, dept, role, mgr] of people) {
        await db.employee.create({ data: { EMPNO: id(k), name: k, department: dept, designation: `${tag} operator`, reportingManagerId: mgr ? id(mgr) : null } as never });
        const u = await db.user.create({ data: { employee_id: id(k), username: id(k), email: `${id(k)}@test.invalid`, password_hash: "x", role: role as never } });
        staff[k] = jwt.sign({ id: u.id, employee_id: id(k), empno: id(k), role }, process.env.JWT_SECRET!);
    }
}, 180_000);
afterAll(async () => { server?.close(); await db.$disconnect(); });

describe("HR forms", () => {
    it("runs an appraisal from the KRA master without the employee seeing the manager's part early", async () => {
        const lib = (await start("hr", "kra_library")).body.id;
        const row = { kra: "Quality", kpi: "Rejections", weightage: 60, target: "<1%" };
        expect((await act("hr", lib, "submit", { designation: `${tag} operator`, effectiveFrom: "2026-01-01", kras: [row] })).status).toBe(400);
        expect((await act("hr", lib, "submit", { designation: `${tag} operator`, effectiveFrom: "2026-01-01", kras: [row, { ...row, kra: "Output", weightage: 40 }] })).status).toBe(200);
        expect((await act("hr", lib, "submit")).status).toBe(200);

        const made = await start("boss", "appraisal", "emp");
        expect(made.status).toBe(201);
        const f = made.body.id;
        expect((await call("boss", `/api/hr-forms/${f}`)).body.form.data.kras).toHaveLength(2);
        expect((await act("boss", f, "submit", { cycle: "Quarterly", period: "Q3" })).status).toBe(200);
        // The manager cannot fill the self review, and the employee cannot reword the KRAs.
        expect((await act("boss", f, "save", { selfComments: "x" })).status).toBe(403);
        expect((await act("emp", f, "submit", { kras: [{ selfRating: 4, kra: "Easy" }, { selfRating: 5 }] })).status).toBe(200);
        expect((await act("emp", f, "save", { managerComments: "great" })).status).toBe(403);
        expect((await act("boss", f, "submit", { managerComments: "Good", kras: [{ managerRating: 3 }, { managerRating: 4 }] })).status).toBe(200);
        const early = (await call("emp", `/api/hr-forms/${f}`)).body.form.data;
        expect(early.managerComments).toBeUndefined();
        expect(early.kras[0]).toMatchObject({ kra: "Quality", selfRating: 4 });
        expect(early.kras[0].managerRating).toBeUndefined();
        expect((await act("hr", f, "submit", { outcome: "Meets expectations" })).status).toBe(200);
        const done = (await call("emp", `/api/hr-forms/${f}`)).body.form;
        expect([done.status, done.data.kras[1].managerRating]).toEqual(["DONE", 4]);
    });

    it("takes a handover through the receiver, the head and HR, and keeps others out", async () => {
        const f = (await start("emp", "handover", "emp")).body.id;
        expect((await act("emp", f, "submit", { handoverTo: id("emp"), pendingTasks: "x" })).status).toBe(400);
        expect((await act("emp", f, "submit", { handoverTo: id("mate"), pendingTasks: "Stock count" })).status).toBe(200);
        expect((await call("other", `/api/hr-forms/${f}`)).status).toBe(404);
        expect((await act("emp", f, "submit")).status).toBe(403);
        expect((await act("mate", f, "submit", { receiverRemarks: "Received" })).status).toBe(200);
        expect((await act("boss", f, "submit")).status).toBe(200);
        const all = { workHandover: "Completed", documents: "Completed", assetsReturned: "Completed", itAccess: "Completed", deptClearance: "Completed", hrClearance: "Completed" };
        expect((await act("hr", f, "submit", all)).status).toBe(200);
    });

    it("keeps exit notes with HR and stops people starting forms for others", async () => {
        const f = (await start("hr", "exit_review", "emp")).body.id;
        expect((await call("emp", `/api/hr-forms/${f}`)).status).toBe(404);
        expect((await call("boss", `/api/hr-forms/${f}`)).status).toBe(404);
        expect((await start("other", "training_need", "emp")).status).toBe(403);
        expect((await start("emp", "appraisal", "emp")).status).toBe(403);
        expect((await start("other", "student_fee", "emp")).status).toBe(403);
        expect((await call("other", "/api/hr-overview/reports")).status).toBe(403);
        expect((await call("other", "/api/hr-overview/org")).status).toBe(403);
        const reports = await call("hr", "/api/hr-overview/reports");
        expect(reports.status).toBe(200);
        expect(reports.body.tables.length).toBeGreaterThan(8);
        expect((await call("hr", "/api/hr-overview/org")).body.people.length).toBeGreaterThan(4);
    });

    it("is open to admin and HR only until released, with HR filling the employee's steps", async () => {
        const { preview } = await import("../../src/utils/preview");
        const { clearAccessCache } = await import("../../src/utils/areaAccess");
        preview.hrOnly = true; clearAccessCache();
        try {
            for (const path of ["/api/hr-forms", "/api/hr-forms/kinds", "/api/hr-overview/org", "/api/training-centre/students"]) {
                expect((await call("emp", path)).status, path).toBe(403);
                expect((await call("boss", path)).status, path).toBe(403);
            }
            // The one exception the owner asked for: a department head rates their own people's skills.
            expect((await call("emp", "/api/training/matrix")).status).toBe(403);
            expect((await call("boss", "/api/training/matrix")).body.teamOnly).toBe(true);
            const f = (await start("hr", "training_need", "emp")).body.id;
            const need = { trainingArea: "Safety & 5S", training: "5S", reason: "Skill Improvement", priority: "High" };
            expect((await act("hr", f, "submit", need)).status).toBe(200);
            expect((await act("hr", f, "submit")).status).toBe(200);
            const reports = await call("hr", "/api/hr-overview/reports");
            expect(reports.body.tables.map((t: any) => t.title)).toContain("Vacancy summary");
        } finally { preview.hrOnly = false; clearAccessCache(); }
    });

    it("numbers a form and applies a probation decision and a handover to the records", async () => {
        const prisma = (await import("../../src/prisma/client")).default;
        await prisma.employee.updateMany({ where: { EMPNO: id("emp") }, data: { employmentType: "PROBATION" } });
        const f = (await start("hr", "probation", "emp")).body.id;
        expect((await call("hr", `/api/hr-forms/${f}`)).body.form.data.formNo).toMatch(/^ECP\/HR\/PRB\//);
        await act("boss", f, "submit", { dueDate: "2027-01-31", performance: "Good", conduct: "Good", recommendation: "Confirm" });
        expect((await act("hr", f, "submit", { outcome: "Extended", reason: "x" })).status).toBe(400);
        expect((await act("hr", f, "submit", { outcome: "Confirmed", reason: "Meets the bar" })).status).toBe(200);
        expect((await prisma.employee.findFirst({ where: { EMPNO: id("emp") } }))?.employmentType).toBe("PERMANENT");

        const { applyFinishedForm } = await import("../../src/services/hrFormSync.service");
        await prisma.exitCase.create({ data: { employeeId: id("emp"), employeeName: "E" } });
        const done = { id: "x", kind: "handover", subjectId: id("emp"), data: {}, organizationId: "default-org", createdBy: id("hr") };
        await applyFinishedForm(done); await applyFinishedForm(done);
        const checklist = (await prisma.exitCase.findUnique({ where: { employeeId: id("emp") } }))!.checklist as any[];
        expect(checklist.filter((x) => x.done)).toHaveLength(1);
    });

    it("keeps a requisition draft private until it is sent, with the head's remarks", async () => {
        const need = { designation: "Welder", vacancies: 2, reason: "EXPANSION", headRemarks: "Second shift" };
        const made = await call("boss", "/api/requisitions", "POST", { ...need, draft: true });
        expect([made.status, made.body.requisition?.status]).toEqual([201, "DRAFT"]);
        const id = made.body.requisition.id;
        expect((await call("hr", "/api/requisitions")).body.data.map((r: any) => r.id)).not.toContain(id);
        expect((await call("hr", `/api/requisitions/${id}`, "DELETE")).status).toBe(404);
        const sent = await call("boss", "/api/requisitions", "POST", { ...need, draftId: id });
        expect([sent.body.requisition.id, sent.body.requisition.status, sent.body.requisition.headRemarks]).toEqual([id, "PENDING_HR", "Second shift"]);
        expect((await call("hr", "/api/requisitions")).body.data.map((r: any) => r.id)).toContain(id);
        expect((await call("boss", `/api/requisitions/${id}`, "DELETE")).status).toBe(404);
    });

    it("lets an employee raise a training need but not approve it", async () => {
        const f = (await start("emp", "training_need", "emp")).body.id;
        expect((await act("emp", f, "submit", { trainingArea: "Safety & 5S", training: "5S", reason: "Skill Improvement", priority: "High" })).status).toBe(200);
        expect((await act("emp", f, "submit")).status).toBe(403);
        expect((await call("boss", "/api/hr-forms?kind=training_need")).body.forms.find((x: any) => x.id === f).waitingForMe).toBe(true);
        expect((await act("boss", f, "reject")).status).toBe(200);
        expect((await call("emp", `/api/hr-forms/${f}`)).body.form.status).toBe("REJECTED");
    });
});

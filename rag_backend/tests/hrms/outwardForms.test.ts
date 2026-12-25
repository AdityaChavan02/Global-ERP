/** Everything that goes outside the company (emailed links) and comes back, plus the forms not covered in hrForms.test. */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import jwt from "jsonwebtoken";
import os from "os";
import path from "path";
import type { AddressInfo } from "net";
import type { Server } from "http";
import { testPrisma as db } from "../helpers/testDb";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.JWT_SECRET = "test-only-secret-that-is-long-enough-for-the-app";
process.env.LOCAL_STORAGE_ROOT = path.join(os.tmpdir(), `cl-e2e-${Date.now()}`);
delete process.env.RESEND_API_KEY; // nothing is really mailed

let server: Server, url = "";
const tag = `O${Date.now() % 100000}`;
const id = (k: string) => `${tag}-${k}`;
const staff: Record<string, string> = {};
/** who = null is a person outside the company: no sign-in at all. */
const call = async (who: string | null, p: string, method = "GET", body?: object | FormData) => {
    const res = await fetch(url + p, {
        method, headers: { ...(who ? { Authorization: `Bearer ${staff[who]}` } : {}), ...(body && !(body instanceof FormData) ? { "Content-Type": "application/json" } : {}) },
        body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json().catch(() => ({})) as any };
};
const tokenIn = (link: string) => new URL(link, "http://x").searchParams.get("token")!;
const upload = (name: string, type: string, text: string) => {
    const f = new FormData();
    f.append("folder", "recruitment-cv");
    f.append("file", new Blob([text], { type }), name);
    return call(null, "/api/storage-only/upload", "POST", f);
};

beforeAll(async () => {
    const app = (await import("../../src/app")).default;
    server = app.listen(0);
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    await db.organization.upsert({ where: { id: "default-org" }, update: {}, create: { id: "default-org", name: "Test", slug: "test" } as never });
    const people = [["hr", "HR & Administration", "HR", null], ["head", "Laser", "JUNIOR", null], ["emp", "Laser", "JUNIOR", "head"], ["other", "Machine Shop", "JUNIOR", null]] as const;
    for (const [k, dept, role, mgr] of people) {
        await db.employee.create({ data: { EMPNO: id(k), name: k, department: dept, reportingManagerId: mgr ? id(mgr) : null } as never });
        const u = await db.user.create({ data: { employee_id: id(k), username: id(k), email: `${id(k)}@test.invalid`, password_hash: "x", role: role as never } });
        staff[k] = jwt.sign({ id: u.id, employee_id: id(k), empno: id(k), role }, process.env.JWT_SECRET!);
    }
}, 180_000);
afterAll(async () => { server?.close(); await db.$disconnect(); });

describe("hiring links sent to a candidate", () => {
    it("goes from the role to interview feedback, and everything is stored", async () => {
        const role = await call("hr", "/api/recruitment/roles", "POST", { title: `${tag} Welder`, department: "Laser" });
        expect(role.status, JSON.stringify(role.body)).toBe(201);
        const roleId = role.body.role.id;
        await db.recruitmentRole.update({ where: { id: roleId }, data: { ctcMin: 200000, ctcMax: 300000, workMode: "On site" } as never });
        const made = await call("hr", "/api/recruitment/candidates", "POST", { roleId, name: "Test <b>Person</b>", email: `${tag}@example.invalid` });
        expect(made.status, JSON.stringify(made.body)).toBe(201);
        const cid = made.body.candidate.id;

        // No application form until the candidate accepts the role details.
        expect((await call("hr", "/api/recruitment/candidates/application-form", "POST", { candidateId: cid })).status).toBe(409);
        const brief = await call("hr", `/api/recruitment/candidates/${cid}/role-brief`, "POST");
        expect([brief.status, brief.body.emailed]).toEqual([200, false]); // no mail key in tests: HR is told it was not sent
        const bt = tokenIn(brief.body.url);
        expect((await call(null, `/api/public/role-brief/${bt}`)).status).toBe(200);
        expect((await call(null, `/api/public/role-brief/${bt}`, "POST", { decision: "accept" })).status).toBe(200);

        const sent = await call("hr", "/api/recruitment/candidates/application-form", "POST", { candidateId: cid });
        expect(sent.status, JSON.stringify(sent.body)).toBe(201);
        const t = tokenIn(sent.body.url);
        expect(t).toHaveLength(48);
        expect((await call(null, `/api/public/recruitment-form/${t}x`)).status).toBe(404);
        expect((await call(null, `/api/public/recruitment-form/${t}`)).status).toBe(200);

        expect((await upload("cv.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "PK")).status).toBe(400);
        const cv = await upload("cv.pdf", "application/pdf", "%PDF-1.4\n%%EOF");
        expect(cv.status, JSON.stringify(cv.body)).toBe(200);

        const formData = { fullName: "Test Person", email: "a@b.invalid", mobile: "9000000000", cvUrl: cv.body.downloadURL, cvFileName: "cv.pdf", guardianName: "Parent", gender: "Female", declaration: "Yes", signature: "Test Person" };
        const submit = (d: object) => call(null, `/api/public/recruitment-form/${t}`, "POST", { formData: d });
        expect((await submit({ ...formData, declaration: "" })).status).toBe(400);
        expect((await submit({ ...formData, cvUrl: "https://bad.example/cv.pdf" })).status).toBe(400);
        expect((await submit(formData)).status).toBe(200);
        expect((await submit(formData)).status).toBe(409);

        const seen = (await call("hr", `/api/recruitment/candidates/${cid}`)).body.candidate;
        expect(seen.cvUrl).toBe(cv.body.downloadURL);
        expect(seen.submissions[0].formData).toMatchObject({ guardianName: "Parent", signature: "Test Person" });
        expect((await fetch(url + cv.body.downloadURL)).status).toBe(401);
        expect((await fetch(url + cv.body.downloadURL, { headers: { Authorization: `Bearer ${staff.hr}` } })).status).toBe(200);

        const sched = await call("hr", `/api/recruitment/candidates/${cid}/rounds/1/schedule`, "POST", { interviewerEmpno: id("head"), interviewerName: "Head", interviewerEmail: "h@test.invalid", scheduledAt: "2027-01-05T10:00:00Z", mode: "In person" });
        expect(sched.status, JSON.stringify(sched.body)).toBe(200);
        const fb = await call("hr", `/api/recruitment/candidates/${cid}/rounds/1/feedback-form`, "POST", {});
        expect(fb.status, JSON.stringify(fb.body)).toBe(201);
        const ft = tokenIn(fb.body.url);
        expect((await call(null, `/api/public/recruitment-form/${ft}`, "POST", { formData: { recommendation: "Select" } })).status).toBe(200);
        expect((await call("hr", `/api/recruitment/submissions/${fb.body.submission.id}`)).status).toBe(200);

        // The HR-only review form about the same candidate.
        const review = (await call("hr", "/api/hr-forms", "POST", { kind: "candidate_review", subjectId: cid })).body.id;
        for (const data of [{ position: "Welder" }, { interviewStatus: "Selected" }, { offerStatus: "Accepted" }]) {
            expect((await call("hr", `/api/hr-forms/${review}`, "PATCH", { action: "submit", data })).status).toBe(200);
        }
        // Onboarding: the pack of links, filled by the candidate with no sign-in.
        const start = await call("hr", `/api/recruitment/candidates/${cid}/start-onboarding`, "POST", { annualCtc: 240000, joiningDate: "2027-02-01", designation: "Welder" });
        expect(start.status, JSON.stringify(start.body)).toBe(200);
        const oid = new URL(start.body.candidatePortalUrl, "http://x").searchParams.get("candidateId")!;
        const person = { candidateId: oid, name: "Test Person", email: "a@b.invalid", formData: { a: "1" } };
        for (const kind of ["onboarding", "esi", "epf", "nomination"]) {
            const r = await call(null, `/api/forms/${kind}/submit`, "POST", person);
            expect(r.status, `${kind}: ${r.body.message}`).toBeLessThan(300);
            expect((await call(null, `/api/forms/${kind}/${oid}`)).status, kind).toBe(200);
        }
        const doc = new FormData();
        doc.append("folder", `candidate-documents/Laser/${oid}`);
        doc.append("file", new Blob(["%PDF-1.4\n%%EOF"], { type: "application/pdf" }), "aadhaar.pdf");
        const up = await call(null, "/api/storage-only/upload", "POST", doc);
        expect(up.status, JSON.stringify(up.body)).toBe(200);
        const open = (w: string) => fetch(url + up.body.downloadURL, { headers: { Authorization: `Bearer ${staff[w]}` } }).then((r) => r.status);
        expect([await open("other"), await open("hr")]).toEqual([404, 200]);

        // Offer letter: refused until finance confirms the salary; the public link then works.
        expect((await call("hr", `/api/hiring/candidates/${cid}/send-offer`, "POST", { designation: "Welder", annualCtc: 240000, joiningDate: "2027-02-01" })).status).toBe(400);
        const ot = `${tag}${"a".repeat(40)}`;
        await db.offerLetter.create({ data: { candidate_name: "Test Person", candidate_email: "a@b.invalid", designation: "Welder", department: "Laser", joining_date: "2027-02-01", annual_ctc: "240000", acceptance_token: ot } as never });
        expect((await call(null, `/api/public/offer/${ot}`)).status).toBe(200);
        expect((await call(null, `/api/public/offer/${ot}/accept`, "POST", {})).status).toBe(400);
        const ok = await call(null, `/api/public/offer/${ot}/accept`, "POST", { name: "Test Person" });
        expect(ok.status, JSON.stringify(ok.body)).toBe(200);
    }, 180_000);

    it("takes an exit interview through its emailed link", async () => {
        await db.exitCase.create({ data: { employeeId: id("emp"), employeeName: "emp" } });
        const made = await call("hr", `/api/exit/case/${id("emp")}/interview-token`, "POST");
        expect(made.status, JSON.stringify(made.body)).toBeLessThan(300);
        const t = (await db.exitCase.findUnique({ where: { employeeId: id("emp") } }))!.interviewToken!;
        expect((await call(null, `/api/public/exit-interview/${t}`)).status).toBe(200);
        expect((await call(null, `/api/public/exit-interview/${t}`, "POST", { formData: { wouldRejoin: "Yes" } })).status).toBe(200);
        expect((await call(null, `/api/public/exit-interview/${t}`, "POST", { formData: { wouldRejoin: "No" } })).status).toBe(409);
        const kept = (await db.exitCase.findUnique({ where: { employeeId: id("emp") } }))!.exitInterview as any;
        expect([kept.wouldRejoin, kept.submittedBy]).toEqual(["Yes", "employee"]);
    });
});

describe("the remaining HR forms", () => {
    const run = async (kind: string, subjectId: string | undefined, steps: object[]) => {
        const f = (await call("hr", "/api/hr-forms", "POST", { kind, subjectId })).body.id;
        for (const data of steps) {
            const r = await call("hr", `/api/hr-forms/${f}`, "PATCH", { action: "submit", data });
            expect(r.status, `${kind}: ${r.body.message}`).toBe(200);
        }
        expect((await call("hr", `/api/hr-forms/${f}`)).body.form.status).toBe("DONE");
    };
    it("finishes an attendance sheet, a student fee and exit notes", async () => {
        await run("training_attendance", undefined, [{ topic: "5S", trainer: "T", date: "2027-01-05", participants: [{ person: id("emp"), attendance: "Present" }] }, {}]);
        const s = await db.student.create({ data: { studentNo: `${tag}-S`, name: "Student", dateOfBirth: "2000-01-01" } as never });
        await run("student_fee", s.id, [{ course: "CNC", totalFee: 5000, payments: [{ date: "2027-01-05", amount: 1000, mode: "Cash" }] }]);
        await run("exit_review", id("emp"), [{ interviewDate: "2027-01-05", reason: "Better Job Opportunity" }]);
    });
});

describe("skill ratings by the department head", () => {
    it("lets the head rate their own people only", async () => {
        const skill = await db.hrSkill.create({ data: { name: `${tag} welding`, category: "Test" } as never });
        const rate = (who: string, empNo: string) => call(who, "/api/training/employee-skills", "PUT", { employeeId: id(empNo), skillId: skill.id, requiredLevel: 3, currentLevel: 2 });
        expect((await rate("head", "emp")).status).toBe(200);
        expect((await rate("head", "other")).status).toBe(403);
        expect((await rate("head", "head")).status).toBe(403);
        expect((await rate("emp", "emp")).status).toBe(403);
        expect((await rate("other", "emp")).status).toBe(403);
        const m = await call("head", "/api/training/matrix?group=Test");
        expect([m.status, m.body.teamOnly, m.body.people.map((p: any) => p.id), m.body.employees.length]).toEqual([200, true, [id("emp")], 1]);
        expect((await call("head", `/api/training/skill-history/${id("other")}/${skill.id}`)).status).toBe(403);
        expect((await call("head", "/api/training/skills/standard", "POST")).status).toBe(403);
    });
});

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import app from "../../src/app";
import { testPrisma } from "../helpers/testDb";
import { disconnectRlsClient } from "../../src/prisma/rlsClient";
import { setupProjectClusterRls, resetPmgRls } from "../helpers/rlsFixture";

/**
 * HTTP-level test for the Phase 4 pilot routes: /api/pmg/billing-collection
 * and /api/pmg/access now go through the RLS-bound req.db client. Verifies
 * the project-centric filtering end to end (Express -> attachRlsDb ->
 * erp_app -> RLS policies).
 */
const JWT_SECRET = process.env.JWT_SECRET || "your_very_secret_key_123";

const PA = "PMGRLS-A";
const PB = "PMGRLS-B";
const cookie = (o: Record<string, unknown>) => [`access_token=${jwt.sign({ id: 1, ...o }, JWT_SECRET, { expiresIn: "15m" })}`];

describe("Phase 4 pilot: /api/pmg/billing-collection + /access via req.db", () => {
  beforeAll(async () => {
    if (!process.env.RLS_DATABASE_URL) throw new Error("RLS_DATABASE_URL required");
    for (const p of [PA, PB]) {
      await testPrisma.pmgBillingCollectionEntry.deleteMany({ where: { projectId: p } });
      await testPrisma.pmgProjectAccess.deleteMany({ where: { projectId: p } });
      await testPrisma.pmgProject.deleteMany({ where: { projectId: p } });
    }
    await testPrisma.employee.deleteMany({ where: { EMPNO: { startsWith: "PMGRLS-" } } });
    await testPrisma.employee.create({ data: { EMPNO: "PMGRLS-ENG", name: "Eng" } });
    for (const p of [PA, PB]) {
      await testPrisma.pmgProject.create({ data: { id: `pmgrls-${p}`, srNo: 1, projectId: p, projectName: p } });
      await testPrisma.pmgBillingCollectionEntry.create({ data: { projectId: p, projectName: p, portfolio: "Design" } });
    }
    // Engineer: Financials grant on PA only
    await testPrisma.pmgProjectAccess.create({ data: { projectId: PA, employeeId: "PMGRLS-ENG", visibilityLevel: "Financials", canEdit: true, isActive: true, grantedBy: "test" } });
    await setupProjectClusterRls();
  });

  afterAll(async () => {
    await testPrisma.pmgProjectAccess.deleteMany({ where: { employeeId: { startsWith: "PMGRLS-" } } });
    for (const pn of ["PMGRLS New"]) {
      const p = await testPrisma.pmgProject.findFirst({ where: { projectName: pn } });
      if (p) {
        await testPrisma.pmgBillingCollectionEntry.deleteMany({ where: { projectId: p.projectId } });
        await testPrisma.pmgProject.delete({ where: { id: p.id } }).catch(() => {});
      }
    }
    await testPrisma.pmgBillingCollectionMonth.deleteMany({ where: { entry: { projectId: { startsWith: "PMGRLS-" } } } });
    await testPrisma.pmgScrumTask.deleteMany({ where: { projectId: { startsWith: "PMGRLS-" } } });
    await testPrisma.pmgBillingCollectionEntry.deleteMany({ where: { projectId: { startsWith: "PMGRLS-" } } });
    await testPrisma.pmgProjectAccess.deleteMany({ where: { projectId: { startsWith: "PMGRLS-" } } });
    await testPrisma.pmgProject.deleteMany({ where: { projectId: { startsWith: "PMGRLS-" } } });
    await testPrisma.employee.deleteMany({ where: { EMPNO: { startsWith: "PMGRLS-" } } });
    await resetPmgRls();
    await disconnectRlsClient();
    await testPrisma.$disconnect();
  });

  it("401 without a token", async () => {
    const res = await request(app).get("/api/pmg/billing-collection");
    expect(res.status).toBe(401);
  });

  it("an engineer with a per-person Financials grant sees no billing (lockdown: PMG/Finance/CEO/senior mgmt only)", async () => {
    // Migration 20260907160000_lock_project_financials: a per-person
    // pmg_project_access grant of visibility_level='Financials' no longer
    // inherits financial visibility.
    const res = await request(app).get("/api/pmg/billing-collection")
      .set("Cookie", cookie({ empno: "PMGRLS-ENG", employee_id: "PMGRLS-ENG", role: "EMPLOYEE", department_id: "dept-structural" }));
    expect(res.status).toBe(200);
    const ours = res.body.entries.filter((e: any) => String(e.projectId).startsWith("PMGRLS-"));
    expect(ours).toHaveLength(0);
  });

  it("Finance department sees every project's billing", async () => {
    const res = await request(app).get("/api/pmg/billing-collection")
      .set("Cookie", cookie({ empno: "FINX", employee_id: "FINX", role: "EMPLOYEE", department_id: "dept-fin" }));
    expect(res.status).toBe(200);
    const ours = res.body.entries.filter((e: any) => String(e.projectId).startsWith("PMGRLS-"));
    expect(ours.map((e: any) => e.projectId).sort()).toEqual([PA, PB]);
  });

  it("a stranger sees no PMGRLS billing at all", async () => {
    const res = await request(app).get("/api/pmg/billing-collection")
      .set("Cookie", cookie({ empno: "NOBODY", employee_id: "NOBODY", role: "EMPLOYEE", department_id: "dept-sales" }));
    expect(res.status).toBe(200);
    expect(res.body.entries.filter((e: any) => String(e.projectId).startsWith("PMGRLS-"))).toHaveLength(0);
  });

  it("engineer without can_edit on a project cannot post a month there", async () => {
    // move ENG's grant to read-only
    await testPrisma.pmgProjectAccess.update({ where: { projectId_employeeId: { projectId: PA, employeeId: "PMGRLS-ENG" } }, data: { canEdit: false } });
    const entry = await testPrisma.pmgBillingCollectionEntry.findFirst({ where: { projectId: PA } });
    const res = await request(app).post(`/api/pmg/billing-collection/${entry!.id}/months`)
      .set("Cookie", cookie({ empno: "PMGRLS-ENG", employee_id: "PMGRLS-ENG", role: "EMPLOYEE", department_id: "dept-structural" }))
      .send({ metric: "Billing", month: "JAN-26", amount: 10, isActual: true });
    expect(res.status).toBe(500); // RLS rejects the write
    await testPrisma.pmgProjectAccess.update({ where: { projectId_employeeId: { projectId: PA, employeeId: "PMGRLS-ENG" } }, data: { canEdit: true } });
  });

  it("only PMG can create an access grant", async () => {
    const denied = await request(app).post("/api/pmg/access")
      .set("Cookie", cookie({ empno: "X", employee_id: "X", role: "EMPLOYEE", department_id: "dept-structural" }))
      .send({ projectId: PA, employeeId: "PMGRLS-ENG", visibilityLevel: "Basic", canEdit: false });
    expect(denied.status).toBe(403);
  });

  it("GET /scrum-tasks returns only the caller's project tasks", async () => {
    await testPrisma.pmgScrumTask.deleteMany({ where: { projectId: { startsWith: "PMGRLS-" } } });
    for (const p of [PA, PB]) {
      await testPrisma.pmgScrumTask.create({ data: { projectId: p, projectName: p, task: `t-${p}`, department: "Architecture", assignedTo: "x" } });
    }
    const res = await request(app).get("/api/pmg/scrum-tasks")
      .set("Cookie", cookie({ empno: "PMGRLS-ENG", employee_id: "PMGRLS-ENG", role: "EMPLOYEE", department_id: "dept-structural" }));
    expect(res.status).toBe(200);
    const ours = res.body.tasks.filter((t: any) => String(t.projectId).startsWith("PMGRLS-"));
    expect(ours.map((t: any) => t.projectId)).toEqual([PA]);
  });

  it("POST /projects is blocked for non-PMG and works for PMG", async () => {
    const denied = await request(app).post("/api/pmg/projects")
      .set("Cookie", cookie({ empno: "E", employee_id: "E", role: "EMPLOYEE", department_id: "dept-structural" }))
      .send({ projectName: "Nope Project" });
    expect(denied.status).toBe(500); // RLS rejects the pmg_projects insert

    const ok = await request(app).post("/api/pmg/projects")
      .set("Cookie", cookie({ empno: "P", employee_id: "P", role: "EMPLOYEE", department_id: "dept-pmg" }))
      .send({ projectName: "PMGRLS New" });
    expect(ok.status).toBe(201);
    await testPrisma.pmgBillingCollectionEntry.deleteMany({ where: { projectId: ok.body.project.projectId } });
    await testPrisma.pmgProject.delete({ where: { projectId: ok.body.project.projectId } });
  });
});

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { testPrisma } from "../helpers/testDb";
import { createRlsClient, disconnectRlsClient } from "../../src/prisma/rlsClient";
import { setupProjectClusterRls, resetPmgRls } from "../helpers/rlsFixture";
import type { RlsClaims } from "../../src/auth/rlsClaims";

/**
 * Applies the generated Cluster 1 (project) RLS policies to the test DB and
 * verifies the project-centric visibility rules end to end through the RLS
 * Prisma client. Requires RLS_DATABASE_URL (erp_app on the test DB).
 */

const claims = (o: Partial<RlsClaims>): RlsClaims => ({ empno: "", role: "EMPLOYEE", department_id: "", email: "", ...o });

const PA = "RLSPOL-A";
const PB = "RLSPOL-B";
const EMP = "RLSPOL-EMP";
const MGR = "RLSPOL-MGR";

describe("Cluster 1 project RLS policies", () => {
  beforeAll(async () => {
    // clean
    await testPrisma.pmgBillingCollectionMonth.deleteMany({ where: { entry: { projectId: { startsWith: "RLSPOL-" } } } });
    await testPrisma.pmgBillingCollectionEntry.deleteMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    await testPrisma.pmgHodWeeklyUpdate.deleteMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    await testPrisma.pmgProjectDepartmentScope.deleteMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    await testPrisma.pmgScrumTask.deleteMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    await testPrisma.pmgProjectAccess.deleteMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    await testPrisma.pmgProject.deleteMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    await testPrisma.employee.deleteMany({ where: { EMPNO: { startsWith: "RLSPOL-" } } });

    await testPrisma.employee.create({ data: { EMPNO: MGR, name: "Pol Mgr" } });
    await testPrisma.employee.create({ data: { EMPNO: EMP, name: "Pol Emp", reportingManagerId: MGR } });
    for (const p of [PA, PB]) {
      await testPrisma.pmgProject.create({ data: { id: `rlspol-${p}`, srNo: 1, projectId: p, projectName: p } });
      await testPrisma.pmgScrumTask.create({ data: { projectId: p, projectName: p, task: `task ${p}`, department: "Architecture", assignedTo: EMP } });
      const e = await testPrisma.pmgBillingCollectionEntry.create({ data: { projectId: p, projectName: p, portfolio: "Design" } });
      await testPrisma.pmgBillingCollectionMonth.create({ data: { entryId: e.id, metric: "Billing", month: "JAN-26", amount: 100 } });
    }
    // EMP: active Basic grant on PA only
    await testPrisma.pmgProjectAccess.create({ data: { projectId: PA, employeeId: EMP, visibilityLevel: "Basic", canEdit: false, isActive: true, grantedBy: "test" } });

    await setupProjectClusterRls();
  });

  afterAll(async () => {
    await resetPmgRls();
    await testPrisma.pmgBillingCollectionMonth.deleteMany({ where: { entry: { projectId: { startsWith: "RLSPOL-" } } } });
    await testPrisma.pmgBillingCollectionEntry.deleteMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    await testPrisma.pmgHodWeeklyUpdate.deleteMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    await testPrisma.pmgProjectDepartmentScope.deleteMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    await testPrisma.pmgScrumTask.deleteMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    await testPrisma.pmgProjectAccess.deleteMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    await testPrisma.pmgProject.deleteMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    await testPrisma.employee.deleteMany({ where: { EMPNO: { startsWith: "RLSPOL-" } } });
    await disconnectRlsClient();
    await testPrisma.$disconnect();
  });

  it("employee with a Basic grant sees that project's scrum tasks and no others", async () => {
    const db = createRlsClient(claims({ role: "EMPLOYEE", empno: EMP }));
    const tasks = await db.pmgScrumTask.findMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    expect(tasks.map((t) => t.projectId)).toEqual([PA]);
  });

  it("Basic grant does NOT expose financial rows", async () => {
    const db = createRlsClient(claims({ role: "EMPLOYEE", empno: EMP }));
    const entries = await db.pmgBillingCollectionEntry.findMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    expect(entries).toHaveLength(0);
    const months = await db.pmgBillingCollectionMonth.findMany({ where: { entry: { projectId: { startsWith: "RLSPOL-" } } } });
    expect(months).toHaveLength(0);
  });

  it("a per-person Financials grant no longer exposes billing (locked to PMG/Finance/CEO/senior mgmt)", async () => {
    // Migration 20260907160000_lock_project_financials narrowed
    // rls.project_visible(_, 'Financials') to the PMG and Finance
    // departments, the CEO, and SENIOR_MANAGER / MANAGEMENT roles. A
    // per-person pmg_project_access grant of visibility_level='Financials'
    // (and ADMIN) no longer inherits financial visibility.
    await testPrisma.pmgProjectAccess.update({ where: { projectId_employeeId: { projectId: PA, employeeId: EMP } }, data: { visibilityLevel: "Financials" } });
    const db = createRlsClient(claims({ role: "EMPLOYEE", empno: EMP }));
    const entries = await db.pmgBillingCollectionEntry.findMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    expect(entries).toHaveLength(0);
    const months = await db.pmgBillingCollectionMonth.findMany({ where: { entry: { projectId: { startsWith: "RLSPOL-" } } } });
    expect(months).toHaveLength(0);
    await testPrisma.pmgProjectAccess.update({ where: { projectId_employeeId: { projectId: PA, employeeId: EMP } }, data: { visibilityLevel: "Basic" } });
  });

  it("no can_edit -> write blocked; granting can_edit -> write allowed", async () => {
    const db = createRlsClient(claims({ role: "EMPLOYEE", empno: EMP }));
    await expect(
      db.pmgScrumTask.create({ data: { projectId: PA, projectName: PA, task: "nope", department: "Architecture", assignedTo: EMP } })
    ).rejects.toThrow();

    await testPrisma.pmgProjectAccess.update({ where: { projectId_employeeId: { projectId: PA, employeeId: EMP } }, data: { canEdit: true } });
    const ok = await db.pmgScrumTask.create({ data: { projectId: PA, projectName: PA, task: "yes", department: "Architecture", assignedTo: EMP } });
    expect(ok.id).toBeTruthy();
    await testPrisma.pmgScrumTask.delete({ where: { id: ok.id } });
    await testPrisma.pmgProjectAccess.update({ where: { projectId_employeeId: { projectId: PA, employeeId: EMP } }, data: { canEdit: false } });
  });

  it("PMG department sees every project's content and billing; ADMIN sees content but not billing", async () => {
    const pmg = createRlsClient(claims({ role: "EMPLOYEE", department_id: "dept-pmg", empno: "SOMEONE" }));
    const admin = createRlsClient(claims({ role: "ADMIN", empno: "SOMEONE" }));
    expect((await pmg.pmgScrumTask.findMany({ where: { projectId: { startsWith: "RLSPOL-" } } })).length).toBe(2);
    expect((await admin.pmgScrumTask.findMany({ where: { projectId: { startsWith: "RLSPOL-" } } })).length).toBe(2);
    // PMG keeps financial visibility; ADMIN lost it in the financials lockdown.
    expect((await pmg.pmgBillingCollectionEntry.findMany({ where: { projectId: { startsWith: "RLSPOL-" } } })).length).toBe(2);
    expect((await admin.pmgBillingCollectionEntry.findMany({ where: { projectId: { startsWith: "RLSPOL-" } } })).length).toBe(0);
  });

  it("Finance department sees all billing and can edit it, but not project content", async () => {
    const fin = createRlsClient(claims({ role: "EMPLOYEE", department_id: "dept-fin", empno: "FIN-1" }));
    const entries = await fin.pmgBillingCollectionEntry.findMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    expect(entries.length).toBe(2);
    // can edit billing
    const e = entries[0];
    await expect(fin.pmgBillingCollectionEntry.update({ where: { id: e.id }, data: { status: "Reviewed" } })).resolves.toBeTruthy();
    // cannot create project content
    await expect(
      fin.pmgScrumTask.create({ data: { projectId: PA, projectName: PA, task: "x", department: "Architecture", assignedTo: "FIN-1" } })
    ).rejects.toThrow();
  });

  it("Delivery Head sees all projects and owns delivery-head remarks", async () => {
    const dh = createRlsClient(claims({ role: "EMPLOYEE", department_id: "dept-delivery", empno: "DH-1" }));
    expect((await dh.pmgScrumTask.findMany({ where: { projectId: { startsWith: "RLSPOL-" } } })).length).toBe(2);
    const r = await dh.pmgDeliveryHeadRemark.create({ data: { projectId: PA, weekIdentifier: "2026-W40", remark: "on track" } });
    expect(r.id).toBeTruthy();
    await testPrisma.pmgDeliveryHeadRemark.delete({ where: { id: r.id } });
  });

  it("a design HOD writes scrum tasks + weekly updates for their in-scope department, with no grant", async () => {
    // PA is put in scope for Structural; PB is not.
    await testPrisma.pmgProjectDepartmentScope.deleteMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    await testPrisma.pmgProjectDepartmentScope.create({ data: { projectId: PA, department: "Structural", subDisciplines: [] } });

    const hod = createRlsClient(claims({ role: "EMPLOYEE", department_id: "dept-structural", empno: "RLSPOL-SHOD" }));

    // create a Structural scrum task on the in-scope project
    const task = await hod.pmgScrumTask.create({
      data: { projectId: PA, projectName: PA, task: "structural GA review", department: "Structural", assignedTo: "RLSPOL-SHOD" },
    });
    expect(task.id).toBeTruthy();

    // upsert a weekly update on the in-scope project
    const wk = await hod.pmgHodWeeklyUpdate.upsert({
      where: { projectId_department_weekIdentifier: { projectId: PA, department: "Structural", weekIdentifier: "2026-W40" } },
      update: { currentStatus: "GFC in progress" },
      create: { projectId: PA, department: "Structural", weekIdentifier: "2026-W40", currentStatus: "GFC in progress", upcomingPlan: "" },
    });
    expect(wk.currentStatus).toBe("GFC in progress");

    // the same HOD cannot write to a project their department is not in scope for
    await expect(
      hod.pmgScrumTask.create({ data: { projectId: PB, projectName: PB, task: "nope", department: "Structural", assignedTo: "RLSPOL-SHOD" } })
    ).rejects.toThrow();

    // nor to a different department on the in-scope project
    await expect(
      hod.pmgHodWeeklyUpdate.create({ data: { projectId: PA, department: "Electrical", weekIdentifier: "2026-W40", currentStatus: "x", upcomingPlan: "" } })
    ).rejects.toThrow();

    await testPrisma.pmgHodWeeklyUpdate.deleteMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
    await testPrisma.pmgScrumTask.delete({ where: { id: task.id } });
    await testPrisma.pmgProjectDepartmentScope.deleteMany({ where: { projectId: { startsWith: "RLSPOL-" } } });
  });

  it("an inactive grant is ignored", async () => {
    await testPrisma.pmgProjectAccess.update({ where: { projectId_employeeId: { projectId: PA, employeeId: EMP } }, data: { isActive: false } });
    const db = createRlsClient(claims({ role: "EMPLOYEE", empno: EMP }));
    expect(await db.pmgScrumTask.findMany({ where: { projectId: { startsWith: "RLSPOL-" } } })).toHaveLength(0);
    await testPrisma.pmgProjectAccess.update({ where: { projectId_employeeId: { projectId: PA, employeeId: EMP } }, data: { isActive: true } });
  });
});
